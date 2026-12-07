import sharp from 'sharp';
import type { Level } from '../../shared/levels.ts';

/** Qualité de quantification (libimagequant) par niveau avec perte. */
const PALETTE_QUALITY: Record<Exclude<Level, 'lossless'>, number> = {
  balanced: 90,
  max: 70,
};

export async function compressPng(input: Buffer, level: Level): Promise<Buffer> {
  const lossless = await compressLossless(input);
  if (level === 'lossless') return lossless;

  // Le tramage de la palette peut alourdir une image très régulière (aplats, dégradés) :
  // on garde la plus petite des deux versions, la sans-perte gagnant à taille égale.
  const palette = await sharp(input)
    .keepIccProfile()
    .png({ compressionLevel: 9, effort: 10, palette: true, quality: PALETTE_QUALITY[level], dither: 1 })
    .toBuffer();
  return palette.length < lossless.length ? palette : lossless;
}

async function compressLossless(input: Buffer): Promise<Buffer> {
  // sharp encode en 8 bits : un PNG 16 bits perdrait de l'information → on le laisse tel quel.
  const { depth } = await sharp(input).metadata();
  if (depth !== 'uchar') return input;
  return sharp(input)
    .keepIccProfile()
    .png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10, palette: false })
    .toBuffer();
}
