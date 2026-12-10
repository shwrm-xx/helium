import type { FileKind, Level } from '../../shared/levels.ts';
import { compressImage } from './image.ts';
import { compressPdf } from './pdf.ts';
import { compressPng } from './png.ts';

export class UnsupportedFileError extends Error {
  constructor() {
    super('Format non pris en charge : seuls les fichiers PNG, JPEG, GIF, WebP et PDF sont acceptés.');
  }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

/** Détecte le type par signature (jamais par l'extension, qui peut mentir). */
export function detectKind(input: Buffer): FileKind | null {
  const ascii = (start: number, end: number) => input.toString('latin1', start, end);
  if (input.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (input.subarray(0, 3).equals(JPEG_SIGNATURE)) return 'jpeg';
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (input.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  return null;
}

export interface CompressResult {
  kind: FileKind;
  output: Buffer;
  originalSize: number;
  outputSize: number;
  /** true si la version compressée n'était pas plus petite : on rend l'original. */
  keptOriginal: boolean;
}

export async function compress(input: Buffer, level: Level): Promise<CompressResult> {
  const kind = detectKind(input);
  if (!kind) throw new UnsupportedFileError();

  const candidate =
    kind === 'png'
      ? await compressPng(input, level)
      : kind === 'pdf'
        ? await compressPdf(input, level)
        : await compressImage(input, kind, level);
  const keptOriginal = candidate.length >= input.length;
  const output = keptOriginal ? input : candidate;

  return { kind, output, originalSize: input.length, outputSize: output.length, keptOriginal };
}
