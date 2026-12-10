import { execFile } from 'node:child_process';
import type { Level, VideoKind } from '../../shared/levels.ts';

export class FfmpegMissingError extends Error {
  constructor() {
    super('ffmpeg est introuvable. Installe-le avec : brew install ffmpeg');
  }
}

/** Réglages de réencodage : CRF vidéo et débit audio, par famille de conteneur. */
const LOSSY = {
  balanced: { x264: '23', aac: '128k', vp9: '32', opus: '96k' },
  max: { x264: '30', aac: '96k', vp9: '40', opus: '64k' },
};

function codecArgs(kind: VideoKind, level: Level): string[] {
  const faststart = kind === 'webm' ? [] : ['-movflags', '+faststart'];
  // Remux seul. Les pistes de données (timecode, GPS des téléphones) sont des métadonnées,
  // et certaines font échouer le muxage.
  if (level === 'lossless') return ['-map', '0', '-map', '-0:d', '-c', 'copy', ...faststart];

  const preset = LOSSY[level];
  // Première vraie piste vidéo (pas la pochette) et toutes les pistes audio.
  const common = ['-map', '0:V:0?', '-map', '0:a?', '-pix_fmt', 'yuv420p'];
  if (kind === 'webm') {
    return [...common, '-c:v', 'libvpx-vp9', '-crf', preset.vp9, '-b:v', '0', '-row-mt', '1', '-c:a', 'libopus', '-b:a', preset.opus];
  }
  // x264 en yuv420p exige des dimensions paires : on rogne au plus un pixel, sans redimensionner.
  const even = ['-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2'];
  return [...common, ...even, '-c:v', 'libx264', '-crf', preset.x264, '-preset', 'slow', '-c:a', 'aac', '-b:a', preset.aac, ...faststart];
}

/** Compresse le fichier `src` vers `out`, dans le même conteneur. Pas de délai : une vidéo lourde est longue. */
export function compressVideo(src: string, out: string, kind: VideoKind, level: Level): Promise<void> {
  const args = ['-nostdin', '-v', 'error', '-y', '-i', src, ...codecArgs(kind, level), '-map_metadata', '-1', '-f', kind, out];
  return new Promise((resolve, reject) => {
    execFile('ffmpeg', args, { maxBuffer: 16 * 1024 * 1024 }, (error, _stdout, stderr) => {
      if (!error) return resolve();
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reject(new FfmpegMissingError());
      const reason = stderr.trim().split('\n').slice(-3).join(' ') || error.message;
      reject(new Error(`Échec ffmpeg : ${reason}`));
    });
  });
}
