import { DEFAULT_LEVEL, HEADERS, LEVEL_INFO, LEVELS, isLevel, type Level } from '../shared/levels.ts';

const levelsEl = document.querySelector<HTMLFieldSetElement>('#levels')!;
const dropzone = document.querySelector<HTMLLabelElement>('#dropzone')!;
const fileInput = document.querySelector<HTMLInputElement>('#file-input')!;
const resultsEl = document.querySelector<HTMLUListElement>('#results')!;

for (const level of LEVELS) {
  const { label, hint } = LEVEL_INFO[level];
  const option = document.createElement('label');
  option.className = 'level';
  option.innerHTML = `
    <input type="radio" name="level" value="${level}" ${level === DEFAULT_LEVEL ? 'checked' : ''} />
    <span class="level-label">${label}</span>
    <span class="level-hint">${hint}</span>`;
  levelsEl.append(option);
}

function selectedLevel(): Level {
  const value = levelsEl.querySelector<HTMLInputElement>('input:checked')?.value;
  return isLevel(value) ? value : DEFAULT_LEVEL;
}

fileInput.addEventListener('change', () => {
  if (fileInput.files) void processFiles([...fileInput.files]);
  fileInput.value = '';
});

dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('is-over');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-over'));
dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('is-over');
  if (event.dataTransfer?.files) void processFiles([...event.dataTransfer.files]);
});

interface Item {
  file: File;
  row: HTMLLIElement;
  /** Version du traitement en cours sur cette ligne : un résultat périmé est ignoré. */
  version: number;
}

/** Fichiers déposés, gardés en mémoire pour être recompressés quand le niveau change. */
const items: Item[] = [];

/** File séquentielle : un fichier à la fois pour ne pas saturer Ghostscript ni ffmpeg. */
let queue: Promise<void> = Promise.resolve();

function enqueue(targets: Item[]): void {
  const level = selectedLevel();
  for (const item of targets) {
    const version = ++item.version;
    setPending(item.row, item.file, level);
    queue = queue.then(() => (item.version === version ? processFile(item, level, version) : undefined));
  }
}

async function processFiles(files: File[]): Promise<void> {
  const added = files.map((file) => ({ file, row: createRow(file), version: 0 }));
  items.push(...added);
  enqueue(added);
}

levelsEl.addEventListener('change', () => enqueue(items));

function createRow(file: File): HTMLLIElement {
  const row = document.createElement('li');
  row.className = 'result';
  const info = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'result-name';
  name.textContent = file.name;
  const detail = document.createElement('div');
  detail.className = 'result-detail';
  info.append(name, detail);
  row.append(info);
  resultsEl.prepend(row);
  return row;
}

/** Remet une ligne à l'état « en attente » : efface le résultat et le lien du niveau précédent. */
function setPending(row: HTMLLIElement, file: File, level: Level): void {
  const detail = row.querySelector<HTMLDivElement>('.result-detail')!;
  detail.className = 'result-detail';
  detail.textContent = `${LEVEL_INFO[level].label} : ${formatSize(file.size)} — en attente…`;
  const link = row.querySelector<HTMLAnchorElement>('a.download');
  if (link) {
    URL.revokeObjectURL(link.href);
    link.remove();
  }
}

async function processFile(item: Item, level: Level, version: number): Promise<void> {
  const { file, row } = item;
  const label = LEVEL_INFO[level].label;
  const detail = row.querySelector<HTMLDivElement>('.result-detail')!;
  detail.textContent = `${label} : ${formatSize(file.size)} — compression…`;

  try {
    const response = await fetch(`/api/compress?level=${level}`, { method: 'POST', body: file });
    if (!response.ok) {
      const { error } = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(error ?? `Erreur serveur (${response.status}).`);
    }

    const blob = await response.blob();
    if (item.version !== version) return; // le niveau a changé pendant la compression
    const original = Number(response.headers.get(HEADERS.originalSize));
    const output = Number(response.headers.get(HEADERS.outputSize));
    const keptOriginal = response.headers.get(HEADERS.keptOriginal) === 'true';

    if (keptOriginal) {
      detail.textContent = `${label} : ${formatSize(original)} — déjà optimal, fichier inchangé.`;
      detail.classList.add('is-warning');
    } else {
      const gain = Math.round((1 - output / original) * 100);
      detail.textContent = `${label} : ${formatSize(original)} → ${formatSize(output)} (−${gain} %)`;
      detail.classList.add('is-success');
    }

    const link = document.createElement('a');
    link.className = 'download';
    link.href = URL.createObjectURL(blob);
    link.download = compressedName(file.name);
    link.textContent = 'Télécharger';
    row.append(link);
  } catch (error) {
    if (item.version !== version) return;
    detail.textContent = error instanceof Error ? error.message : String(error);
    detail.classList.add('is-error');
  }
}

function compressedName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)}-compressé${name.slice(dot)}` : `${name}-compressé`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(2)} Mo`;
}
