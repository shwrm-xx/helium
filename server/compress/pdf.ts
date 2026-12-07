import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Level } from '../../shared/levels.ts';
import { STANDARD_FONTS, unembedStandardFonts } from './fonts.ts';

/**
 * Réglages Ghostscript (pdfwrite) explicites pour les niveaux avec perte : les préréglages
 * /printer et /ebook recopient les JPEG tels quels (PassThroughJPEGImages) et ne rééchantillonnent
 * qu'au-delà de 1,5× la résolution cible, si bien que la plupart des PDF sortaient identiques
 * d'un niveau à l'autre.
 */
function lossyPreset(dpi: number, monoDpi: number, qFactor: number): string[] {
  const dict = `<< /QFactor ${qFactor} /Blend 1 /HSamples [2 1 1 2] /VSamples [2 1 1 2] >>`;
  // Sans NeverEmbed, Ghostscript réembarquerait ses propres équivalents des polices standard.
  const neverEmbed = STANDARD_FONTS.map((name) => `/${name}`).join(' ');
  return [
    '-dPassThroughJPEGImages=false',
    '-dPassThroughJPXImages=false',
    '-dDownsampleColorImages=true',
    '-dDownsampleGrayImages=true',
    '-dDownsampleMonoImages=true',
    '-dColorImageDownsampleType=/Bicubic',
    '-dGrayImageDownsampleType=/Bicubic',
    `-dColorImageResolution=${dpi}`,
    `-dGrayImageResolution=${dpi}`,
    `-dMonoImageResolution=${monoDpi}`,
    '-dColorImageDownsampleThreshold=1.0',
    '-dGrayImageDownsampleThreshold=1.0',
    '-dMonoImageDownsampleThreshold=1.0',
    // Qualité JPEG (QFactor : 0.15 ≈ maximale, 0.4 haute, 0.76 moyenne, 1.3 basse).
    '-c',
    `<< /ColorACSImageDict ${dict} /GrayACSImageDict ${dict} /ColorImageDict ${dict} /GrayImageDict ${dict} /NeverEmbed [${neverEmbed}] >> setdistillerparams`,
    '-f',
  ];
}

/** Réglages Ghostscript (pdfwrite) par niveau. `-c … -f` doit rester en dernier, juste avant le fichier. */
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
  // 200 dpi, JPEG haute qualité : invisible à l'écran comme à l'impression bureautique.
  balanced: lossyPreset(200, 300, 0.4),
  // 100 dpi, JPEG qualité basse : lisible à l'écran, poids minimal.
  max: lossyPreset(100, 200, 1.0),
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
    // Niveaux avec perte : les polices standard ne sont plus embarquées (voir fonts.ts).
    await writeFile(src, level === 'lossless' ? input : await unembedStandardFonts(input));
    await runGs([
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.7',
      '-dNOPAUSE',
      '-dBATCH',
      '-dSAFER',
      '-dQUIET',
      '-dDetectDuplicateImages=true',
      '-dCompressFonts=true',
      '-dSubsetFonts=true',
      `-sOutputFile=${out}`,
      ...PRESETS[level],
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
