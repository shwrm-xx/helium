// Contrat partagé front ↔ serveur : niveaux de compression et types de fichiers.

export const LEVELS = ['lossless', 'balanced', 'max'] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_INFO: Record<Level, { label: string; hint: string }> = {
  lossless: { label: 'Sans perte', hint: 'Aucun pixel modifié. Gain modéré.' },
  balanced: { label: 'Équilibré', hint: 'Différence invisible à l’œil. Bon gain.' },
  max: { label: 'Maximal', hint: 'Bandes possibles sur les dégradés. Poids minimal.' },
};

export const DEFAULT_LEVEL: Level = 'balanced';

export function isLevel(value: unknown): value is Level {
  return typeof value === 'string' && (LEVELS as readonly string[]).includes(value);
}

export type VideoKind = 'mp4' | 'mov' | 'webm';
export type FileKind = 'png' | 'pdf' | 'jpeg' | 'gif' | 'webp' | VideoKind;

export function isVideoKind(kind: FileKind | null): kind is VideoKind {
  return kind === 'mp4' || kind === 'mov' || kind === 'webm';
}

export const MIME: Record<FileKind, string> = {
  png: 'image/png',
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

/** En-têtes HTTP de la réponse de POST /api/compress. */
export const HEADERS = {
  originalSize: 'x-original-size',
  outputSize: 'x-output-size',
  keptOriginal: 'x-kept-original',
  kind: 'x-file-kind',
} as const;

/** Images et PDF, traités en mémoire. */
export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
/** Vidéos, écrites en flux sur disque. */
export const MAX_VIDEO_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
