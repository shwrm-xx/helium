import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { handleApi } from '../server/api.ts';
import { compress, detectKind, UnsupportedFileError } from '../server/compress/index.ts';

/** PNG 800×600 de type photo (dégradé + bruit), encodé sans compression. */
async function makePng(): Promise<Buffer> {
  let seed = 42;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % 24) - 12;
  const width = 800;
  const height = 600;
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i += 3) {
    const p = i / 3;
    const x = p % width;
    const y = Math.floor(p / width);
    raw[i] = (x * 230) / width + noise() + 12;
    raw[i + 1] = (y * 230) / height + noise() + 12;
    raw[i + 2] = ((x + y) % 230) + noise() + 12;
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
}

async function rawPixels(png: Buffer): Promise<Buffer> {
  return sharp(png).removeAlpha().raw().toBuffer();
}

async function makePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(await makePng());
  const page = doc.addPage([400, 300]); // image 800 px sur 400 pt ≈ 144 dpi
  page.drawImage(image, { x: 0, y: 0, width: 400, height: 300 });
  return Buffer.from(await doc.save());
}

describe('detectKind', () => {
  it('reconnaît PNG et PDF par signature', async () => {
    expect(detectKind(await makePng())).toBe('png');
    expect(detectKind(await makePdf())).toBe('pdf');
    expect(detectKind(Buffer.from('bonjour'))).toBeNull();
  });

  it('refuse un format inconnu', async () => {
    await expect(compress(Buffer.from('bonjour'), 'balanced')).rejects.toBeInstanceOf(UnsupportedFileError);
  });
});

describe('PNG', () => {
  it('sans perte : plus petit et pixels identiques', async () => {
    const input = await makePng();
    const result = await compress(input, 'lossless');
    expect(result.keptOriginal).toBe(false);
    expect(result.outputSize).toBeLessThan(input.length);
    expect((await rawPixels(result.output)).equals(await rawPixels(input))).toBe(true);
  });

  it('équilibré puis maximal : de plus en plus petit, mêmes dimensions', async () => {
    const input = await makePng();
    const lossless = await compress(input, 'lossless');
    const balanced = await compress(input, 'balanced');
    const max = await compress(input, 'max');
    expect(balanced.outputSize).toBeLessThan(lossless.outputSize);
    expect(max.outputSize).toBeLessThan(balanced.outputSize);
    const meta = await sharp(max.output).metadata();
    expect([meta.width, meta.height]).toEqual([800, 600]);
  });

  it('niveau avec perte jamais plus lourd que sans perte (dégradé lisse)', async () => {
    const width = 600;
    const raw = Buffer.alloc(width * 400 * 3);
    for (let i = 0; i < raw.length; i += 3) raw[i] = raw[i + 1] = raw[i + 2] = ((i / 3) % width) * (255 / width);
    const smooth = await sharp(raw, { raw: { width, height: 400, channels: 3 } }).png().toBuffer();
    const lossless = await compress(smooth, 'lossless');
    const max = await compress(smooth, 'max');
    expect(max.outputSize).toBeLessThanOrEqual(lossless.outputSize);
  });

  it('rend l’original si la compression ne gagne rien', async () => {
    const once = (await compress(await makePng(), 'max')).output;
    const twice = await compress(once, 'lossless');
    expect(twice.keptOriginal).toBe(true);
    expect(twice.output.equals(once)).toBe(true);
  });
});

/** PDF type « scan » : image JPEG ~290 dpi, cas où les préréglages Ghostscript ne faisaient rien. */
async function makeJpegPdf(): Promise<Buffer> {
  const jpeg = await sharp(await makePng()).resize(2400, 1800).jpeg({ quality: 90 }).toBuffer();
  const doc = await PDFDocument.create();
  const image = await doc.embedJpg(jpeg);
  doc.addPage([595, 446]).drawImage(image, { x: 0, y: 0, width: 595, height: 446 });
  return Buffer.from(await doc.save());
}

/** Reproduit les PDF « texte » réels : Ghostscript forcé à embarquer les polices standard. */
function forceEmbedFonts(pdf: Buffer): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'compressall-test-'));
  try {
    writeFileSync(join(dir, 'in.pdf'), pdf);
    execFileSync('gs', [
      '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-sDEVICE=pdfwrite', '-dEmbedAllFonts=true',
      `-sOutputFile=${join(dir, 'out.pdf')}`, '-c', '<< /NeverEmbed [] >> setdistillerparams', '-f', join(dir, 'in.pdf'),
    ]);
    return readFileSync(join(dir, 'out.pdf'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Nombre de polices embarquées (FontDescriptor avec un FontFile*). */
async function countEmbeddedFonts(pdf: Buffer): Promise<number> {
  const doc = await PDFDocument.load(pdf);
  let count = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) continue;
    if (['FontFile', 'FontFile2', 'FontFile3'].some((k) => obj.has(PDFName.of(k)))) count++;
  }
  return count;
}

describe('PDF (Ghostscript)', () => {
  it('polices standard embarquées : retirées en Équilibré, gardées en Sans perte', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 0; i < 10; i++) doc.addPage().drawText(`Page ${i + 1} — texte de test`, { x: 50, y: 700, font });
    const embedded = forceEmbedFonts(Buffer.from(await doc.save()));
    expect(await countEmbeddedFonts(embedded)).toBeGreaterThan(0);

    const balanced = await compress(embedded, 'balanced');
    expect(await countEmbeddedFonts(balanced.output)).toBe(0);
    expect(balanced.outputSize).toBeLessThan(embedded.length);
    expect((await PDFDocument.load(balanced.output)).getPageCount()).toBe(10);
  });

  it('JPEG internes : chaque niveau avec perte réduit nettement plus que le précédent', async () => {
    const input = await makeJpegPdf();
    const balanced = await compress(input, 'balanced');
    const max = await compress(input, 'max');
    expect(balanced.outputSize).toBeLessThan(input.length * 0.6);
    expect(max.outputSize).toBeLessThan(balanced.outputSize * 0.6);
  });

  it('chaque niveau produit un PDF valide, maximal ≤ équilibré', async () => {
    const input = await makePdf();
    const balanced = await compress(input, 'balanced');
    const max = await compress(input, 'max');
    const lossless = await compress(input, 'lossless');
    for (const result of [lossless, balanced, max]) {
      expect(detectKind(result.output)).toBe('pdf');
      expect((await PDFDocument.load(result.output)).getPageCount()).toBe(1);
    }
    expect(max.outputSize).toBeLessThan(input.length);
    expect(max.outputSize).toBeLessThanOrEqual(balanced.outputSize);
  });
});

/** GIF ou WebP animé : le PNG de test décalé d'une image à l'autre. */
async function makeAnimation(format: 'gif' | 'webp'): Promise<Buffer> {
  const png = await makePng();
  const frames = await Promise.all(
    [0, 40, 80].map((left) => sharp(png).extract({ left, top: 0, width: 400, height: 300 }).png().toBuffer()),
  );
  const joined = sharp(frames, { join: { animated: true } });
  return format === 'gif' ? joined.gif().toBuffer() : joined.webp({ quality: 100 }).toBuffer();
}

async function colourCount(image: Buffer): Promise<number> {
  const data = await sharp(image).ensureAlpha().raw().toBuffer();
  const colours = new Set<number>();
  for (let i = 0; i < data.length; i += 4) colours.add(data.readUInt32LE(i));
  return colours.size;
}

const pageCount = async (image: Buffer) => (await sharp(image).metadata()).pages ?? 1;

describe('JPEG', () => {
  const makeJpeg = async () => sharp(await makePng()).jpeg({ quality: 95 }).toBuffer();

  it('avec perte : reste un JPEG, maximal < équilibré < original', async () => {
    const input = await makeJpeg();
    const balanced = await compress(input, 'balanced');
    const max = await compress(input, 'max');
    for (const result of [balanced, max]) expect(detectKind(result.output)).toBe('jpeg');
    expect(balanced.outputSize).toBeLessThan(input.length);
    expect(max.outputSize).toBeLessThan(balanced.outputSize);
  });

  it('sans perte : original rendu tel quel', async () => {
    const input = await makeJpeg();
    const result = await compress(input, 'lossless');
    expect(result.keptOriginal).toBe(true);
    expect(result.output.equals(input)).toBe(true);
  });

  it('applique l’orientation EXIF et conserve le profil ICC', async () => {
    const input = await sharp(await makePng()).withIccProfile('p3').withMetadata({ orientation: 6 }).jpeg({ quality: 95 }).toBuffer();
    const { width, height, orientation, icc } = await sharp((await compress(input, 'balanced')).output).metadata();
    expect([width, height]).toEqual([600, 800]);
    expect(orientation).toBeUndefined();
    expect(icc).toBeDefined();
  });
});

describe.each(['gif', 'webp'] as const)('%s animé', (format) => {
  it('avec perte : garde le format et les images, maximal ≤ équilibré < original', async () => {
    const input = await makeAnimation(format);
    expect(await pageCount(input)).toBe(3);
    const balanced = await compress(input, 'balanced');
    const max = await compress(input, 'max');
    for (const result of [balanced, max]) {
      expect(detectKind(result.output)).toBe(format);
      expect(await pageCount(result.output)).toBe(3);
    }
    expect(balanced.outputSize).toBeLessThan(input.length);
    expect(max.outputSize).toBeLessThanOrEqual(balanced.outputSize);
    if (format !== 'gif') return;
    // Tailles de palette réellement appliquées (une image isolée = une palette).
    expect(await colourCount(balanced.output)).toBeLessThanOrEqual(128);
    expect(await colourCount(max.output)).toBeLessThanOrEqual(64);
  });

  it('sans perte : pixels identiques, jamais plus lourd', async () => {
    const input = await makeAnimation(format);
    const { output } = await compress(input, 'lossless');
    const decode = (image: Buffer) => sharp(image, { animated: true }).ensureAlpha().raw().toBuffer();
    expect(output.length).toBeLessThanOrEqual(input.length);
    expect((await decode(output)).equals(await decode(input))).toBe(true);
  });
});

describe('API', () => {
  it('refuse un BMP (415) en citant les formats acceptés', async () => {
    const server = createServer((req, res) => void handleApi(req, res));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const bmp = Buffer.concat([Buffer.from('BM'), Buffer.alloc(64)]);
      const response = await fetch(`http://127.0.0.1:${port}/api/compress?level=balanced`, { method: 'POST', body: bmp });
      expect(response.status).toBe(415);
      expect(((await response.json()) as { error: string }).error).toContain('PNG, JPEG, GIF, WebP et PDF');
    } finally {
      server.close();
    }
  });
});
