import sharp, { type Sharp } from 'sharp';
import type { FileKind, Level } from '../../shared/levels.ts';

/** JPEG, GIF et WebP : le format de sortie est celui d'entrée. Le PNG a son module (`png.ts`). */
export type ImageKind = Extract<FileKind, 'jpeg' | 'gif' | 'webp'>;

type LossyLevel = Exclude<Level, 'lossless'>;

const QUALITY: Record<LossyLevel, number> = { balanced: 80, max: 60 };

/** `bitdepth` : taille de palette en bits (7 = 128 couleurs, 6 = 64). */
const GIF: Record<LossyLevel, { bitdepth: number; dither: number; interFrameMaxError?: number }> = {
  balanced: { bitdepth: 7, dither: 1 },
  max: { bitdepth: 6, dither: 0, interFrameMaxError: 8 },
};

export async function compressImage(input: Buffer, kind: ImageKind, level: Level): Promise<Buffer> {
  // sharp ne sait pas réencoder un JPEG sans perte : on rend l'original, sans le déguiser.
  if (kind === 'jpeg' && level === 'lossless') return input;

  const { orientation = 1, pages = 1 } = await sharp(input).metadata();
  // sharp ne sait pas pivoter une animation : plutôt que de perdre l'orientation, on ne touche à rien.
  if (pages > 1 && orientation > 1) return input;

  // Les métadonnées sont retirées à la réécriture : l'orientation EXIF doit être appliquée aux pixels.
  let image: Sharp = sharp(input, { animated: true }).keepIccProfile();
  if (orientation > 1) image = image.rotate();

  switch (kind) {
    case 'jpeg':
      return image.jpeg({ mozjpeg: true, quality: QUALITY[level as LossyLevel] }).toBuffer();
    case 'webp':
      return image
        .webp(level === 'lossless' ? { lossless: true, effort: 6 } : { quality: QUALITY[level], effort: 6 })
        .toBuffer();
    case 'gif': {
      if (level !== 'lossless') {
        const { bitdepth, ...options } = GIF[level];
        // Par défaut sharp réutilise la palette d'origine : le nombre de couleurs serait sans effet.
        image.gif({ effort: 10, reuse: false, ...options });
        // L'option `colours` de sharp arrondit à 1, 2, 4 ou 8 bits (128 et 64 donneraient 256) :
        // on fixe la profondeur transmise à libvips. Option interne, couverte par les tests.
        (image as unknown as { options: { gifBitdepth: number } }).options.gifBitdepth = bitdepth;
        return image.toBuffer();
      }
      // La palette réutilisée est la palette globale : un GIF à palettes locales pourrait changer.
      const output = await image.gif({ effort: 10, reuse: true }).toBuffer();
      return (await samePixels(input, output)) ? output : input;
    }
  }
}

async function samePixels(a: Buffer, b: Buffer): Promise<boolean> {
  const decode = (buffer: Buffer) => sharp(buffer, { animated: true }).ensureAlpha().raw().toBuffer();
  const [left, right] = await Promise.all([decode(a), decode(b)]);
  return left.equals(right);
}
