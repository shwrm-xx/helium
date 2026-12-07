import type { IncomingMessage, ServerResponse } from 'node:http';
import { HEADERS, isLevel, MAX_UPLOAD_BYTES } from '../shared/levels.ts';
import { compress, UnsupportedFileError } from './compress/index.ts';
import { GhostscriptMissingError } from './compress/pdf.ts';

const MIME = { png: 'image/png', pdf: 'application/pdf' } as const;

class PayloadTooLargeError extends Error {}

/** POST /api/compress?level=… — corps = octets bruts du fichier, réponse = fichier compressé. */
export async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method !== 'POST' || url.pathname !== '/api/compress') {
    return sendError(res, 404, 'Route inconnue.');
  }

  const level = url.searchParams.get('level');
  if (!isLevel(level)) return sendError(res, 400, `Niveau invalide : ${level ?? '(absent)'}.`);

  try {
    const input = await readBody(req);
    if (input.length === 0) return sendError(res, 400, 'Fichier vide.');

    const result = await compress(input, level);
    res.writeHead(200, {
      'content-type': MIME[result.kind],
      'content-length': result.output.length,
      [HEADERS.originalSize]: result.originalSize,
      [HEADERS.outputSize]: result.outputSize,
      [HEADERS.keptOriginal]: String(result.keptOriginal),
      [HEADERS.kind]: result.kind,
    });
    res.end(result.output);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return sendError(res, 413, error.message);
    if (error instanceof UnsupportedFileError) return sendError(res, 415, error.message);
    if (error instanceof GhostscriptMissingError) return sendError(res, 500, error.message);
    console.error(error);
    sendError(res, 500, error instanceof Error ? error.message : 'Erreur inconnue.');
  }
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeError(`Fichier trop lourd (max ${MAX_UPLOAD_BYTES / 1024 / 1024} Mo).`);
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function sendError(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message }));
}
