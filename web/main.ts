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

/** Traitement séquentiel : un fichier à la fois pour ne pas saturer Ghostscript. */
async function processFiles(files: File[]): Promise<void> {
  const level = selectedLevel();
  const rows = files.map((file) => ({ file, row: createRow(file) }));
  for (const { file, row } of rows) await processFile(file, level, row);
}

function createRow(file: File): HTMLLIElement {
  const row = document.createElement('li');
  row.className = 'result';
  const info = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'result-name';
  name.textContent = file.name;
  const detail = document.createElement('div');
  detail.className = 'result-detail';
  detail.textContent = `${formatSize(file.size)} — en attente…`;
  info.append(name, detail);
  row.append(info);
  resultsEl.prepend(row);
  return row;
}

async function processFile(file: File, level: Level, row: HTMLLIElement): Promise<void> {
  const detail = row.querySelector<HTMLDivElement>('.result-detail')!;
  detail.textContent = `${formatSize(file.size)} — compression…`;

  try {
    const response = await fetch(`/api/compress?level=${level}`, { method: 'POST', body: file });
    if (!response.ok) {
      const { error } = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(error ?? `Erreur serveur (${response.status}).`);
    }

    const blob = await response.blob();
    const original = Number(response.headers.get(HEADERS.originalSize));
    const output = Number(response.headers.get(HEADERS.outputSize));
    const keptOriginal = response.headers.get(HEADERS.keptOriginal) === 'true';

    if (keptOriginal) {
      detail.textContent = `${formatSize(original)} — déjà optimal, fichier inchangé.`;
      detail.classList.add('is-warning');
    } else {
      const gain = Math.round((1 - output / original) * 100);
      detail.textContent = `${formatSize(original)} → ${formatSize(output)} (−${gain} %)`;
      detail.classList.add('is-success');
    }

    const link = document.createElement('a');
    link.className = 'download';
    link.href = URL.createObjectURL(blob);
    link.download = compressedName(file.name);
    link.textContent = 'Télécharger';
    row.append(link);
  } catch (error) {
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
