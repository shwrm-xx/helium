import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import {
  HEADERS,
  isLevel,
  isVideoKind,
  MAX_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
  MIME,
  type FileKind,
  type Level,
  type VideoKind,
} from '../shared/levels.ts';
import { compress, compressVideoFile, detectKind, UnsupportedFileError } from './compress/index.ts';
import { GhostscriptMissingError } from './compress/pdf.ts';
import { FfmpegMissingError } from './compress/video.ts';

class PayloadTooLargeError extends Error {
  constructor(max: number) {
    super(`Fichier trop lourd (max ${Math.round(max / 1024 / 1024)} Mo).`);
  }
}

/** Octets nécessaires à la détection du type (le PDF tolère un préambule). */
const SNIFF_BYTES = 1024;

/**
 * POST /api/compress?level=… — corps = octets bruts du fichier, réponse = fichier compressé.
 * `maxVideoBytes` n'est surchargé que par les tests.
 */
export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  { maxVideoBytes = MAX_VIDEO_UPLOAD_BYTES } = {},
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method !== 'POST' || url.pathname !== '/api/compress') {
    return sendError(res, 404, 'Route inconnue.');
  }

  const level = url.searchParams.get('level');
  if (!isLevel(level)) return sendError(res, 400, `Niveau invalide : ${level ?? '(absent)'}.`);

  try {
    const body: AsyncIterator<Buffer> = req[Symbol.asyncIterator]();
    const head = await readHead(body);
    if (head.length === 0) return sendError(res, 400, 'Fichier vide.');

    const kind = detectKind(head);
    if (isVideoKind(kind)) return await handleVideo(res, chunks(head, body), kind, level, maxVideoBytes);

    const result = await compress(await readBody(chunks(head, body)), level);
    sendHeaders(res, result);
    res.end(result.output);
  } catch (error) {
    // Réponse déjà partie (client déconnecté pendant l'envoi) : plus rien à répondre.
    if (res.headersSent) return void res.destroy();
    if (error instanceof PayloadTooLargeError) return sendError(res, 413, error.message);
    if (error instanceof UnsupportedFileError) return sendError(res, 415, error.message);
    if (error instanceof GhostscriptMissingError || error instanceof FfmpegMissingError) {
      return sendError(res, 500, error.message);
    }
    console.error(error);
    sendError(res, 500, error instanceof Error ? error.message : 'Erreur inconnue.');
  }
}

/** Vidéo : corps écrit en flux sur disque, réponse relue en flux, temporaires supprimés. */
async function handleVideo(
  res: ServerResponse,
  body: AsyncIterable<Buffer>,
  kind: VideoKind,
  level: Level,
  maxBytes: number,
): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'compressall-'));
  try {
    const src = join(dir, `in.${kind}`);
    await pipeline(limit(body, maxBytes), createWriteStream(src));
    const result = await compressVideoFile(src, dir, kind, level);
    sendHeaders(res, result);
    await pipeline(createReadStream(result.path), res);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Lit assez de blocs pour détecter le type, sans consommer le reste du corps. */
async function readHead(body: AsyncIterator<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  while (size < SNIFF_BYTES) {
    const next = await body.next();
    if (next.done) break;
    parts.push(next.value);
    size += next.value.length;
  }
  return Buffer.concat(parts);
}

/** Recolle le début déjà lu et le reste du corps. */
async function* chunks(head: Buffer, rest: AsyncIterator<Buffer>): AsyncGenerator<Buffer> {
  yield head;
  for (let next = await rest.next(); !next.done; next = await rest.next()) yield next.value;
}

/**
 * Coupe à `max` octets. Le surplus est lu puis jeté avant d'échouer : répondre au milieu de l'envoi
 * ferait perdre le message au navigateur.
 */
async function* limit(body: AsyncIterable<Buffer>, max: number): AsyncGenerator<Buffer> {
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size <= max) yield chunk;
  }
  if (size > max) throw new PayloadTooLargeError(max);
}

async function readBody(body: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const chunk of limit(body, MAX_UPLOAD_BYTES)) parts.push(chunk);
  return Buffer.concat(parts);
}

function sendHeaders(
  res: ServerResponse,
  result: { kind: FileKind; originalSize: number; outputSize: number; keptOriginal: boolean },
): void {
  res.writeHead(200, {
    'content-type': MIME[result.kind],
    'content-length': result.outputSize,
    [HEADERS.originalSize]: result.originalSize,
    [HEADERS.outputSize]: result.outputSize,
    [HEADERS.keptOriginal]: String(result.keptOriginal),
    [HEADERS.kind]: result.kind,
  });
}

function sendError(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message }));
}
