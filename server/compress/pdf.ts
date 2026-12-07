import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Level } from '../../shared/levels.ts';

/** Réglages Ghostscript (pdfwrite) par niveau. */
const PRESETS: Record<Level, string[]> = {
  // Images ni rééchantillonnées ni recompressées en JPEG : seuls la structure,
  // les polices et les flux sont optimisés.
  lossless: [
    '-dPDFSETTINGS=/default',
    '-dDownsampleColorImages=false',
    '-dDownsampleGrayImages=false',
    '-dDownsampleMonoImages=false',
    '-dPassThroughJPEGImages=true',
    '-dPassThroughJPXImages=true',
    '-dAutoFilterColorImages=false',
    '-dAutoFilterGrayImages=false',
    '-dColorImageFilter=/FlateEncode',
    '-dGrayImageFilter=/FlateEncode',
  ],
  // 300 dpi, JPEG haute qualité.
  balanced: ['-dPDFSETTINGS=/printer'],
  // 150 dpi, JPEG qualité moyenne.
  max: ['-dPDFSETTINGS=/ebook'],
};

const GS_TIMEOUT_MS = 180_000;

export class GhostscriptMissingError extends Error {
  constructor() {
    super('Ghostscript est introuvable. Installe-le avec : brew install ghostscript');
  }
}

export async function compressPdf(input: Buffer, level: Level): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'compressall-'));
  const src = join(dir, 'in.pdf');
  const out = join(dir, 'out.pdf');
  try {
    await writeFile(src, input);
    await runGs([
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.7',
      '-dNOPAUSE',
      '-dBATCH',
      '-dSAFER',
      '-dQUIET',
      ...PRESETS[level],
      '-dDetectDuplicateImages=true',
      '-dCompressFonts=true',
      '-dSubsetFonts=true',
      `-sOutputFile=${out}`,
      src,
    ]);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function runGs(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('gs', args, { timeout: GS_TIMEOUT_MS }, (error, _stdout, stderr) => {
      if (!error) return resolve();
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reject(new GhostscriptMissingError());
      reject(new Error(`Échec Ghostscript : ${stderr.trim() || error.message}`));
    });
  });
}
