import sharp from 'sharp';
import type { Level } from '../../shared/levels.ts';

/**
 * Quantification (libimagequant) par niveau avec perte. Le paramètre qui différencie vraiment
 * les niveaux est le tramage : il masque les bandes sur les dégradés, mais c'est un bruit coûteux
 * à compresser. Sans tramage, le fichier pèse environ 2 à 2,5 fois moins, avec des bandes visibles
 * sur les dégradés lisses.
 */
const PALETTE: Record<Exclude<Level, 'lossless'>, { quality: number; colours: number; dither: number }> = {
  balanced: { quality: 90, colours: 256, dither: 1 },
  max: { quality: 60, colours: 128, dither: 0 },
};

export async function compressPng(input: Buffer, level: Level): Promise<Buffer> {
  const lossless = await compressLossless(input);
  if (level === 'lossless') return lossless;

  // Le tramage de la palette peut alourdir une image très régulière (aplats, dégradés) :
  // on garde la plus petite des deux versions, la sans-perte gagnant à taille égale.
  const palette = await sharp(input)
    .keepIccProfile()
    .png({ compressionLevel: 9, effort: 10, palette: true, ...PALETTE[level] })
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
