import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';

/**
 * Polices standard (« base 14 ») : tout lecteur PDF les fournit, il est donc inutile de les
 * embarquer. Certains générateurs en recopient pourtant un sous-ensemble à chaque page
 * (ex. 90 copies d'Helvetica pour une fiche de paie de 30 pages, 63 % du fichier).
 * Symbol et ZapfDingbats sont exclus : leur codage est spécifique.
 */
export const STANDARD_FONTS = [
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
] as const;

const SAFE_ENCODINGS = new Set(['/WinAnsiEncoding', '/MacRomanEncoding', '/StandardEncoding']);
const SYMBOLIC_FLAG = 4;

/**
 * Retire les copies embarquées des polices standard, quand c'est sans risque : codage nommé
 * standard et police non symbolique (sinon les codes de caractères pointent vers des glyphes
 * propres au sous-ensemble et le texte deviendrait illisible). Les largeurs (Widths) sont
 * conservées, donc la mise en page ne bouge pas. Les fichiers de police devenus orphelins sont
 * éliminés ensuite par Ghostscript.
 *
 * Renvoie l'entrée telle quelle si le PDF ne peut pas être lu (chiffré, corrompu…).
 */
export async function unembedStandardFonts(input: Buffer): Promise<Buffer> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(input, { updateMetadata: false });
  } catch {
    return input;
  }

  const ctx = doc.context;
  let changed = 0;
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;

    const subtype = obj.get(PDFName.of('Subtype'));
    if (subtype !== PDFName.of('TrueType') && subtype !== PDFName.of('Type1')) continue;

    const baseFont = obj.get(PDFName.of('BaseFont'))?.toString().replace(/^\/([A-Z]{6}\+)?/, '');
    if (!baseFont || !(STANDARD_FONTS as readonly string[]).includes(baseFont)) continue;

    const encoding = obj.get(PDFName.of('Encoding'))?.toString();
    if (!encoding || !SAFE_ENCODINGS.has(encoding)) continue;

    const descriptor = ctx.lookupMaybe(obj.get(PDFName.of('FontDescriptor')), PDFDict);
    const flags = Number(descriptor?.get(PDFName.of('Flags'))?.toString() ?? 0);
    if (flags & SYMBOLIC_FLAG) continue;

    obj.set(PDFName.of('Subtype'), PDFName.of('Type1'));
    obj.set(PDFName.of('BaseFont'), PDFName.of(baseFont));
    obj.delete(PDFName.of('FontDescriptor'));
    changed++;
  }

  if (changed === 0) return input;
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}
