import { escapeHtml } from './autocomplete.js';
import {
  escapeRString,
  formatBytes,
  getFileFormat,
  isCsvFilename,
  isRFilename,
  parseCsv,
  toSafeRVarName,
} from './csv-utils.js';
import { EditorManager } from './editor.js';
import { WebRRunner } from './webr-runner.js';

const POPULAR_PACKAGES = ['ggplot2', 'dplyr', 'tidyr', 'jsonlite', 'stringr', 'MASS', 'lattice'];

const DEFAULT_ANIME_CSV = [
  'id,title,genre,studio,year,episodes,score,status',
  '1,Fullmetal Alchemist: Brotherhood,Adventure,Bones,2009,64,9.10,Completed',
  '2,Steins;Gate,Sci-Fi,White Fox,2011,24,9.07,Completed',
  '3,Attack on Titan,Action,Wit Studio,2013,89,8.55,Completed',
  '4,Death Note,Thriller,Madhouse,2006,37,8.62,Completed',
  "5,Frieren: Beyond Journey's End,Fantasy,Madhouse,2023,28,9.32,Completed",
  '6,Hunter x Hunter,Adventure,Madhouse,2011,148,9.03,Completed',
  '7,Cowboy Bebop,Sci-Fi,Sunrise,1998,26,8.75,Completed',
  '8,Spirited Away,Fantasy,Studio Ghibli,2001,1,8.77,Movie',
  '9,Your Name,Romance,CoMix Wave Films,2016,1,8.83,Movie',
  '10,Demon Slayer,Action,ufotable,2019,55,8.45,Ongoing',
  '11,Jujutsu Kaisen,Action,MAPPA,2020,47,8.60,Ongoing',
  '12,Mob Psycho 100,Comedy,Bones,2016,37,8.49,Completed',
  '13,Vinland Saga,Drama,Wit Studio,2019,48,8.76,Completed',
  '14,Haikyu!!,Sports,Production I.G,2014,85,8.44,Completed',
  '15,Solo Leveling,Action,A-1 Pictures,2024,25,8.27,Ongoing',
].join('\n') + '\n';

const $ = (id) => document.getElementById(id);

const consoleOutput = $('console-output');
const consoleScroll = $('console-scroll');
const clearConsoleBtn = $('clear-console-btn');
const replForm = $('repl-form');
const replInput = $('repl-input');

const plotsEmpty = $('plots-empty');
const plotsContainer = $('plots-container');
const plotsBadge = $('plots-badge');

const envTableBody = $('env-table-body');
const envBadge = $('env-badge');

const filesBadge = $('files-badge');
const filesCwdLabel = $('files-cwd-label');
const filesTableBody = $('files-table-body');
const filesDropzone = $('files-dropzone');
const dropOverlay = $('drop-overlay');

const csvViewerModal = $('csv-viewer-modal');
const csvModalTitle = $('csv-modal-title');
const csvModalMeta = $('csv-modal-meta');
const csvSearchInput = $('csv-search-input');
const csvModalThead = $('csv-modal-thead');
const csvModalTbody = $('csv-modal-tbody');
const csvModalFooterText = $('csv-modal-footer-text');

const filePreviewModal = $('file-preview-modal');
const previewModalBadge = $('preview-modal-badge');
const previewModalTitle = $('preview-modal-title');
const previewModalMeta = $('preview-modal-meta');
const previewModalBody = $('preview-modal-body');
const previewModalFooterText = $('preview-modal-footer-text');
const previewModalLoadBtn = $('preview-modal-load-btn');
const previewModalEditBtn = $('preview-modal-edit-btn');

const customPkgForm = $('custom-pkg-form');
const customPkgInput = $('custom-pkg-input');
const pkgStatusMsg = $('pkg-status-msg');
const pkgProgressWrap = $('pkg-progress-wrap');
const pkgProgressBar = $('pkg-progress-bar');
const pkgProgressDetail = $('pkg-progress-detail');
const pkgProgressPct = $('pkg-progress-pct');
const quickPkgGrid = $('quick-pkg-grid');
const installedPkgsList = $('installed-pkgs-list');

const statusDot = $('status-dot');
const statusText = $('status-text');
const execTimeLabel = $('exec-time-label');
const activeTabLabel = $('active-tab-label');
const cursorPosLabel = $('cursor-pos-label');
const toastContainer = $('toast-container');

const findBar = $('find-bar');
const findInput = $('find-input');
const replaceInput = $('replace-input');
const shortcutsModal = $('shortcuts-modal');

let plotCount = 0;
const replHistory = [];
let replHistoryIdx = -1;
let workspaceFiles = [];
let pendingCsvSync = null;
let csvSyncTimer = null;
let activeCsvViewerState = null;
let activePreviewState = null;
let activePkgCard = null;

// =============================================================================
// UI HELPERS (Status, Toasts, Output Tabs, Console, Plots, Env, Packages)
// =============================================================================
function setStatus(state, text) {
  statusText.textContent = text;
  statusDot.className = 'w-2 h-2 rounded-full';
  statusText.className = 'font-medium';
  if (state === 'loading') {
    statusDot.classList.add('bg-amber-400', 'animate-pulse');
    statusText.classList.add('text-amber-400');
  } else if (state === 'ready') {
    statusDot.classList.add('bg-[#22c55e]');
    statusText.classList.add('text-[#22c55e]');
  } else if (state === 'running') {
    statusDot.classList.add('bg-sky-400', 'animate-pulse');
    statusText.classList.add('text-sky-400');
  } else {
    statusDot.classList.add('bg-red-500');
    statusText.classList.add('text-red-400');
  }
}

function showToast(msg, type = 'info') {
  const el = document.createElement('div');
  const style =
    type === 'error'
      ? 'border-red-900 bg-red-950/95 text-red-200'
      : type === 'success'
      ? 'border-emerald-900 bg-emerald-950/95 text-emerald-200'
      : 'border-borderdark bg-elevated/95 text-neutral-100';
  el.className = `pointer-events-auto px-3.5 py-2 rounded-lg border text-xs font-medium shadow-xl transition-opacity duration-300 ${style}`;
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 2400);
}

function switchOutputTab(tabName) {
  document.querySelectorAll('.out-tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('bg-pureblack', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('border-borderdark', active);
    btn.classList.toggle('border-transparent', !active);
    btn.classList.toggle('text-neutral-400', !active);
  });
  document.querySelectorAll('.out-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `panel-${tabName}`);
  });
  clearConsoleBtn.classList.toggle('hidden', tabName !== 'console');
}

function appendConsole(text, type = 'stdout', { isClearedPlaceholder = false } = {}) {
  consoleOutput.querySelectorAll('[data-console-cleared]').forEach((el) => el.remove());

  const pre = document.createElement('pre');
  pre.className = 'whitespace-pre-wrap break-words font-mono m-0';
  if (isClearedPlaceholder) {
    pre.dataset.consoleCleared = 'true';
  }
  if (type === 'error' || type === 'stderr') {
    if (type === 'stderr' && /^Downloading webR package:/i.test(String(text || '').trim())) {
      return;
    }
    if (/warning/i.test(text) && type === 'stderr') {
      pre.classList.add('text-amber-400');
    } else {
      pre.classList.add('text-red-400');
    }
  } else if (type === 'prompt') {
    pre.classList.add('text-[#22c55e]');
  } else if (type === 'muted') {
    pre.classList.add('text-neutral-500');
  } else {
    pre.classList.add('text-[#f4f4f5]');
  }
  if (text === '' || text === '\n') {
    pre.appendChild(document.createElement('br'));
  } else {
    pre.textContent = text;
  }
  consoleOutput.appendChild(pre);
  consoleScroll.scrollTop = consoleScroll.scrollHeight;
}

function appendPlots(images) {
  plotsEmpty.classList.add('hidden');
  images.forEach((bitmap) => {
    plotCount++;
    const currentIdx = plotCount;

    const card = document.createElement('div');
    card.className = 'bg-surface border border-borderdark rounded-xl overflow-hidden';

    const header = document.createElement('div');
    header.className = 'px-3.5 py-2 bg-elevated border-b border-borderdark flex items-center justify-between';

    const label = document.createElement('span');
    label.className = 'text-xs font-mono text-neutral-400';
    label.textContent = `Plot #${currentIdx} (${bitmap.width}×${bitmap.height})`;

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className =
      'text-xs font-medium text-[#22c55e] hover:text-emerald-300 bg-[#22c55e]/10 hover:bg-[#22c55e]/20 border border-[#22c55e]/30 px-2.5 py-1 rounded-md transition cursor-pointer';
    dlBtn.textContent = 'Download PNG';

    const wrap = document.createElement('div');
    wrap.className = 'p-3 bg-white flex justify-center items-center';

    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.className = 'max-w-full h-auto rounded';
    canvas.getContext('2d').drawImage(bitmap, 0, 0);

    dlBtn.addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = `r_plot_${currentIdx}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      showToast(`Downloaded r_plot_${currentIdx}.png`, 'success');
    });

    header.appendChild(label);
    header.appendChild(dlBtn);
    wrap.appendChild(canvas);
    card.appendChild(header);
    card.appendChild(wrap);
    plotsContainer.prepend(card);
  });

  plotsBadge.textContent = String(plotCount);
  plotsBadge.classList.remove('hidden');
  switchOutputTab('plots');
  showToast(`Rendered ${images.length} plot${images.length > 1 ? 's' : ''}`, 'success');
}

function renderEnvironment({ names, classes, details }) {
  envBadge.textContent = String(names.length);
  envBadge.classList.toggle('hidden', names.length === 0);

  if (names.length === 0) {
    envTableBody.innerHTML =
      '<tr><td colspan="3" class="py-8 text-center text-neutral-500 font-sans">Environment is empty.</td></tr>';
    return;
  }

  envTableBody.innerHTML = '';
  for (let i = 0; i < names.length; i++) {
    const objName = names[i];
    const objClass = classes[i] || '';
    const isTabular = /\b(data\.frame|tbl_df|tbl|data\.table|matrix)\b/.test(objClass);
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-elevated/60 transition';
    tr.innerHTML = `
      <td class="py-2 px-3 text-[#22c55e] font-medium">${escapeHtml(objName)}</td>
      <td class="py-2 px-3 text-white">${escapeHtml(objClass)}</td>
      <td class="py-2 px-3 text-neutral-400">
        <div class="flex items-center justify-between gap-2">
          <span class="truncate max-w-[180px]">${escapeHtml(details[i] || '')}</span>
        </div>
      </td>
    `;
    if (isTabular) {
      const exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.textContent = 'Export .csv';
      exportBtn.title = `Write ${objName}.csv into workspace`;
      exportBtn.className =
        'px-2 py-0.5 rounded bg-elevated hover:bg-[#1c1c1c] border border-borderdark text-[11px] text-sky-300 hover:text-sky-200 transition cursor-pointer shrink-0';
      exportBtn.addEventListener('click', () => exportObjectToCsv(objName));
      tr.querySelector('td:last-child > div').appendChild(exportBtn);
    }
    envTableBody.appendChild(tr);
  }
}

// =============================================================================
// WORKSPACE FILES & CSV WORKFLOWS
// =============================================================================
function triggerDownload(filename, data, mimeType = 'text/plain;charset=utf-8') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function flushCsvSync() {
  if (csvSyncTimer) {
    clearTimeout(csvSyncTimer);
    csvSyncTimer = null;
  }
  if (pendingCsvSync) {
    const { name, content } = pendingCsvSync;
    pendingCsvSync = null;
    await runner.writeFile(name, content, { refresh: !runner.running });
  }
}

function scheduleCsvSync(name, content) {
  pendingCsvSync = { name, content };
  if (csvSyncTimer) clearTimeout(csvSyncTimer);
  csvSyncTimer = setTimeout(() => {
    flushCsvSync();
  }, 300);
}

async function runRCodeWithCsvSync(code, fromRepl = false) {
  await flushCsvSync();
  return runner.runCode(code, fromRepl);
}

async function loadFileIntoR(filename) {
  await flushCsvSync();
  const fmt = getFileFormat(filename);
  if (!fmt.load) return;

  if (fmt.pkg) {
    if (!runner.ready) {
      showToast('WebR is still booting... wait a moment before loading this format', 'info');
      return;
    }
    const installed = await runner.getInstalledPackages();
    if (installed && !installed.includes(fmt.pkg)) {
      appendConsole(`Installing "${fmt.pkg}" from WebR CRAN to read ${filename}...`, 'muted');
      const ok = await runner.installPackage(fmt.pkg, updatePkgStatus);
      if (!ok) {
        switchOutputTab('packages');
        return;
      }
      await refreshInstalledPackages();
    }
  }

  const varName = toSafeRVarName(filename);
  const safeFile = escapeRString(filename);
  const rCode = fmt.load(varName, safeFile);
  await runner.runCode(rCode, true);
  if (fmt.ext === 'rdata' || fmt.ext === 'rda') {
    showToast(`Loaded ${filename} into .GlobalEnv`, 'success');
  } else {
    showToast(`Loaded ${filename} as ${varName}`, 'success');
  }
}

async function exportObjectToCsv(objName) {
  const outName = `${objName}.csv`;
  const safeOut = escapeRString(outName);
  await runner.runCode(`write.csv(${objName}, "${safeOut}", row.names = FALSE)`, true);
  switchOutputTab('files');
  showToast(`Exported ${outName}`, 'success');
}

async function downloadWorkspaceFile(filename) {
  await flushCsvSync();
  const bytes = await runner.readFile(filename);
  if (!bytes) {
    showToast(`Could not read ${filename}`, 'error');
    return;
  }
  const { mime } = getFileFormat(filename);
  triggerDownload(filename, bytes, mime);
  showToast(`Downloaded ${filename}`, 'success');
}

async function editWorkspaceFile(filename) {
  await flushCsvSync();
  const text = await runner.readTextFile(filename);
  editor.openOrUpdateTab(filename, text);
  showToast(`Opened ${filename} in editor`, 'success');
}

function renderCsvModalTable(filterQuery = '') {
  if (!activeCsvViewerState) return;
  const { headers, rows, totalRows, truncated } = activeCsvViewerState;
  const q = filterQuery.trim().toLowerCase();

  csvModalThead.innerHTML = '';
  const headTr = document.createElement('tr');
  const rowNumTh = document.createElement('th');
  rowNumTh.className = 'py-2 px-2.5 text-neutral-500 font-medium border-r border-borderdark w-10 text-right';
  rowNumTh.textContent = '#';
  headTr.appendChild(rowNumTh);

  headers.forEach((h, idx) => {
    const th = document.createElement('th');
    th.className = 'py-2 px-3 font-semibold text-sky-300 whitespace-nowrap border-r border-borderdark/60 last:border-r-0';
    th.textContent = h || `V${idx + 1}`;
    headTr.appendChild(th);
  });
  csvModalThead.appendChild(headTr);

  const filtered = q
    ? rows.filter((r) => r.some((cell) => String(cell).toLowerCase().includes(q)))
    : rows;

  csvModalTbody.innerHTML = '';
  if (filtered.length === 0) {
    const emptyTr = document.createElement('tr');
    emptyTr.innerHTML = `<td colspan="${headers.length + 1}" class="py-8 text-center text-neutral-500 font-sans">No matching rows.</td>`;
    csvModalTbody.appendChild(emptyTr);
  } else {
    const frag = document.createDocumentFragment();
    filtered.forEach((row, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-elevated/60 transition';

      const numTd = document.createElement('td');
      numTd.className = 'py-1.5 px-2.5 text-neutral-500 border-r border-borderdark text-right select-none';
      numTd.textContent = String(idx + 1);
      tr.appendChild(numTd);

      for (let c = 0; c < headers.length; c++) {
        const td = document.createElement('td');
        td.className = 'py-1.5 px-3 whitespace-nowrap max-w-[260px] truncate border-r border-borderdark/40 last:border-r-0';
        const val = row[c] ?? '';
        td.textContent = val;
        if (val.length > 32) td.title = val;
        tr.appendChild(td);
      }
      frag.appendChild(tr);
    });
    csvModalTbody.appendChild(frag);
  }

  const colCount = headers.length;
  csvModalMeta.textContent = `${totalRows} row${totalRows === 1 ? '' : 's'} × ${colCount} col${colCount === 1 ? '' : 's'}`;
  const notes = [];
  if (q) notes.push(`Showing ${filtered.length} matching rows`);
  if (truncated) notes.push(`Preview limited to first ${rows.length} of ${totalRows} rows`);
  csvModalFooterText.textContent = notes.join(' • ') || 'Full preview loaded';
}

async function openCsvViewer(filename) {
  await flushCsvSync();
  let text = '';
  const openTab = editor.tabs.find((t) => t.name === filename);
  if (openTab && !runner.ready) {
    text = openTab.content;
  } else {
    text = await runner.readTextFile(filename);
  }
  const delimiter = filename.toLowerCase().endsWith('.tsv') ? '\t' : ',';
  const parsed = parseCsv(text, { delimiter, maxRows: 500 });
  activeCsvViewerState = { filename, ...parsed };
  csvModalTitle.textContent = filename;
  csvSearchInput.value = '';
  renderCsvModalTable('');
  csvViewerModal.classList.remove('hidden');
}

function closeCsvViewer() {
  csvViewerModal.classList.add('hidden');
  activeCsvViewerState = null;
}

function closeFilePreview() {
  if (activePreviewState?.objectUrl) {
    URL.revokeObjectURL(activePreviewState.objectUrl);
  }
  previewModalBody.innerHTML = '';
  filePreviewModal.classList.add('hidden');
  activePreviewState = null;
}

async function openFilePreview(filename) {
  await flushCsvSync();
  const fmt = getFileFormat(filename);
  if (fmt.preview === 'csv') {
    await openCsvViewer(filename);
    return;
  }

  const bytes = await runner.readFile(filename);
  if (!bytes) {
    showToast(`Could not read ${filename}`, 'error');
    return;
  }

  closeFilePreview();
  previewModalBadge.textContent = fmt.badge;
  previewModalTitle.textContent = filename;
  previewModalMeta.textContent = formatBytes(bytes.byteLength);
  previewModalLoadBtn.classList.toggle('hidden', !fmt.load);
  previewModalEditBtn.classList.toggle('hidden', !fmt.editable);

  if (fmt.preview === 'image') {
    const url = URL.createObjectURL(new Blob([bytes], { type: fmt.mime }));
    const img = document.createElement('img');
    img.src = url;
    img.alt = filename;
    img.className = 'max-w-full max-h-[65vh] rounded-lg border border-borderdark object-contain';
    previewModalBody.className = 'flex-1 overflow-auto bg-pureblack p-4 flex items-center justify-center min-h-[220px]';
    previewModalBody.appendChild(img);
    previewModalFooterText.textContent = `${fmt.badge} image preview`;
    activePreviewState = { filename, objectUrl: url };
  } else if (fmt.preview === 'audio') {
    const url = URL.createObjectURL(new Blob([bytes], { type: fmt.mime }));
    const wrap = document.createElement('div');
    wrap.className = 'w-full max-w-md bg-elevated border border-borderdark rounded-xl p-5 flex flex-col items-center gap-3';
    const label = document.createElement('p');
    label.className = 'text-xs font-mono text-neutral-300';
    label.textContent = filename;
    const audio = document.createElement('audio');
    audio.src = url;
    audio.controls = true;
    audio.className = 'w-full';
    wrap.appendChild(label);
    wrap.appendChild(audio);
    previewModalBody.className = 'flex-1 overflow-auto bg-pureblack p-4 flex items-center justify-center min-h-[220px]';
    previewModalBody.appendChild(wrap);
    previewModalFooterText.textContent = `${fmt.badge} audio player`;
    activePreviewState = { filename, objectUrl: url };
  } else {
    let text = new TextDecoder('utf-8').decode(bytes);
    if (fmt.ext === 'json' || fmt.ext === 'geojson') {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch (_) {}
    }
    const maxPreviewChars = 200000;
    const truncated = text.length > maxPreviewChars;
    const pre = document.createElement('pre');
    pre.className = 'w-full text-xs font-mono text-neutral-200 whitespace-pre-wrap break-words leading-relaxed';
    pre.textContent = truncated ? text.slice(0, maxPreviewChars) : text;
    previewModalBody.className = 'flex-1 overflow-auto bg-pureblack p-4 min-h-[220px]';
    previewModalBody.appendChild(pre);
    previewModalFooterText.textContent = truncated
      ? `Preview truncated to first ${maxPreviewChars.toLocaleString()} characters`
      : `${text.split('\n').length} lines`;
    activePreviewState = { filename, objectUrl: null };
  }

  filePreviewModal.classList.remove('hidden');
}

function createActionBtn(label, onClick, variant = 'default') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  const cls =
    variant === 'primary'
      ? 'bg-[#22c55e]/15 hover:bg-[#22c55e]/25 border-[#22c55e]/40 text-[#22c55e]'
      : variant === 'danger'
      ? 'bg-red-950/50 hover:bg-red-900/50 border-red-900/50 text-red-300'
      : 'bg-elevated hover:bg-[#1c1c1c] border-borderdark text-neutral-300 hover:text-white';
  btn.className = `px-2 py-1 rounded border text-[11px] font-sans transition cursor-pointer ${cls}`;
  btn.addEventListener('click', onClick);
  return btn;
}

function getBadgeClasses(category) {
  switch (category) {
    case 'tabular':
    case 'structured':
      return 'bg-sky-500/15 text-sky-400 border-sky-500/30';
    case 'rdata':
      return 'bg-[#22c55e]/15 text-[#22c55e] border-[#22c55e]/30';
    case 'media':
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
    case 'geo':
    case 'stats':
    case 'scientific':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    default:
      return 'bg-elevated text-neutral-400 border-borderdark';
  }
}

function renderFiles({ cwd, files }) {
  workspaceFiles = files;
  if (cwd) filesCwdLabel.textContent = cwd;
  filesBadge.textContent = String(files.length);
  filesBadge.classList.toggle('hidden', files.length === 0);

  if (files.length === 0) {
    filesTableBody.innerHTML =
      '<tr><td colspan="3" class="py-8 text-center text-neutral-500 font-sans">No files in working directory. Upload a local file or run write.csv() in R.</td></tr>';
    return;
  }

  filesTableBody.innerHTML = '';
  files.forEach((file) => {
    const fmt = getFileFormat(file.name);
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-elevated/60 transition';

    const nameTd = document.createElement('td');
    nameTd.className = 'py-2 px-3';
    const nameBtn = document.createElement('button');
    nameBtn.type = 'button';
    nameBtn.className = 'flex items-center gap-2 text-left hover:underline cursor-pointer max-w-[210px]';
    const badge = document.createElement('span');
    badge.className = `px-1.5 py-0.5 text-[10px] rounded border shrink-0 ${getBadgeClasses(fmt.category)}`;
    badge.textContent = fmt.badge;
    const nameSpan = document.createElement('span');
    nameSpan.className = fmt.preview || fmt.load ? 'text-sky-300 truncate' : 'text-neutral-200 truncate';
    nameSpan.textContent = file.name;
    nameBtn.appendChild(badge);
    nameBtn.appendChild(nameSpan);
    if (fmt.preview) nameBtn.addEventListener('click', () => openFilePreview(file.name));
    else if (fmt.editable) nameBtn.addEventListener('click', () => editWorkspaceFile(file.name));
    else if (fmt.load) nameBtn.addEventListener('click', () => loadFileIntoR(file.name));
    nameTd.appendChild(nameBtn);

    const sizeTd = document.createElement('td');
    sizeTd.className = 'py-2 px-3 text-neutral-400 whitespace-nowrap';
    sizeTd.textContent = formatBytes(file.size);

    const actionsTd = document.createElement('td');
    actionsTd.className = 'py-2 px-3';
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'flex items-center justify-end gap-1 flex-wrap';

    if (fmt.preview) {
      actionsWrap.appendChild(createActionBtn('View', () => openFilePreview(file.name)));
    }
    if (fmt.load) {
      actionsWrap.appendChild(createActionBtn('Load', () => loadFileIntoR(file.name), 'primary'));
    }
    if (fmt.editable) {
      actionsWrap.appendChild(createActionBtn('Edit', () => editWorkspaceFile(file.name)));
    }
    actionsWrap.appendChild(createActionBtn('Download', () => downloadWorkspaceFile(file.name)));
    actionsWrap.appendChild(
      createActionBtn(
        '✕',
        async () => {
          const ok = await runner.deleteFile(file.name);
          if (ok) showToast(`Deleted ${file.name}`);
        },
        'danger'
      )
    );

    actionsTd.appendChild(actionsWrap);
    tr.appendChild(nameTd);
    tr.appendChild(sizeTd);
    tr.appendChild(actionsTd);
    filesTableBody.appendChild(tr);
  });
}

async function handleLocalFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  let workspaceCount = 0;
  let rCount = 0;

  for (const file of files) {
    if (isRFilename(file.name)) {
      const text = await file.text();
      editor.openOrUpdateTab(file.name, text);
      rCount++;
      continue;
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const ok = await runner.writeFile(file.name, bytes);
    if (ok) {
      workspaceCount++;
      const fmt = getFileFormat(file.name);
      const hint = fmt.load ? ` -> ${fmt.load(toSafeRVarName(file.name), escapeRString(file.name)).split('\n')[0]}` : '';
      appendConsole(
        `Mounted local file "${file.name}" (${formatBytes(file.size)})${hint}`,
        'muted'
      );
      if (fmt.editable) {
        const existingTab = editor.tabs.find((t) => t.name === file.name);
        if (existingTab) {
          editor.openOrUpdateTab(file.name, new TextDecoder('utf-8').decode(bytes));
        }
      }
    }
  }

  if (workspaceCount > 0) {
    switchOutputTab('files');
    showToast(
      `Mounted ${workspaceCount} file${workspaceCount > 1 ? 's' : ''} into WebR workspace`,
      'success'
    );
  } else if (rCount > 0) {
    showToast(`Opened ${rCount} R script${rCount > 1 ? 's' : ''} in editor`, 'success');
  }
}

function updatePkgStatus(state, text) {
  pkgStatusMsg.classList.remove('hidden');
  if (state === 'loading') pkgProgressWrap.classList.add('hidden');
  const color =
    state === 'success' ? 'text-[#22c55e]' : state === 'error' ? 'text-red-400' : 'text-amber-400';
  pkgStatusMsg.className = `mt-2.5 text-xs font-mono ${color}`;
  pkgStatusMsg.textContent = text;
}

function createConsolePkgCard(titleText) {
  consoleOutput.querySelectorAll('[data-console-cleared]').forEach((el) => el.remove());

  const row = document.createElement('div');
  row.className = 'flex flex-wrap items-center gap-2.5 py-0.5 font-mono text-xs sm:text-[13px]';

  const title = document.createElement('span');
  title.className = 'text-red-500 truncate';
  title.textContent = titleText;

  const sep = document.createElement('span');
  sep.className = 'text-neutral-600 select-none';
  sep.textContent = '|';

  const counter = document.createElement('span');
  counter.className = 'text-[#22c55e] tabular-nums shrink-0';
  counter.textContent = '0%';

  const track = document.createElement('div');
  track.className = 'w-32 sm:w-40 h-2 bg-[#141414] rounded-full overflow-hidden shrink-0';

  const bar = document.createElement('div');
  bar.className = 'h-full bg-[#22c55e] rounded-full transition-all duration-200';
  bar.style.width = '5%';
  track.appendChild(bar);

  row.appendChild(title);
  row.appendChild(sep);
  row.appendChild(counter);
  row.appendChild(track);
  consoleOutput.appendChild(row);
  consoleScroll.scrollTop = consoleScroll.scrollHeight;

  return {
    el: row,
    title,
    counter,
    bar,
    startTime: performance.now(),
    total: 1,
    index: 0,
    totalBytes: 0,
    packages: [],
    finished: false,
  };
}

function setPkgProgressVisual(pct, titleText, state = 'loading') {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const barColor = state === 'error' ? 'bg-red-600' : 'bg-[#22c55e]';

  pkgProgressWrap.classList.remove('hidden');
  pkgProgressBar.style.width = `${clamped}%`;
  pkgProgressBar.className = `h-full ${barColor} rounded-full transition-all duration-200`;
  if (titleText) pkgProgressDetail.textContent = titleText;
  pkgProgressPct.textContent = `${clamped}%`;

  if (!activePkgCard) return;
  if (titleText) activePkgCard.title.textContent = titleText;
  activePkgCard.bar.style.width = `${clamped}%`;
  activePkgCard.bar.className = `h-full ${barColor} rounded-full transition-all duration-200`;
  activePkgCard.counter.textContent = `${clamped}%`;
  consoleScroll.scrollTop = consoleScroll.scrollHeight;
}

function handlePkgProgress(data = {}) {
  const evt = data.event;
  if (!evt) return;

  if (evt === 'fetching-index') {
    setStatus('running', 'Fetching package index...');
    if (activePkgCard) {
      setPkgProgressVisual(5, 'Fetching webR package index', 'loading');
    }
    return;
  }

  if (evt === 'start') {
    const pkgs = Array.isArray(data.packages) ? data.packages : [];
    const total = Number(data.total) || pkgs.length || 1;
    const target = pkgs[0] || pkgs[pkgs.length - 1] || '';
    const label = target ? `Downloading webR package: ${target}` : 'Downloading webR packages...';
    if (!activePkgCard) {
      activePkgCard = createConsolePkgCard(label);
    }
    activePkgCard.total = total;
    activePkgCard.packages = pkgs;
    activePkgCard.index = 0;
    setPkgProgressVisual(5, label, 'loading');
    return;
  }

  if (evt === 'step') {
    const total = Number(data.total) || activePkgCard?.total || 1;
    const index = Number(data.index) || 1;
    const suffix = total > 1 ? ` (${index}/${total})` : '';
    const label = `Downloading webR package: ${data.pkg || 'package'}${suffix}`;
    if (!activePkgCard) {
      activePkgCard = createConsolePkgCard(label);
    }
    activePkgCard.total = total;
    activePkgCard.index = index;
    const pct = Math.max(5, Math.round(((index - 1) / total) * 100));
    setStatus('running', `Downloading ${data.pkg} (${index}/${total})...`);
    setPkgProgressVisual(pct, label, 'loading');
    return;
  }

  if (evt === 'downloading-tgz') {
    if (!activePkgCard) {
      const label = `Downloading webR package: ${data.pkg || ''}`;
      activePkgCard = createConsolePkgCard(label);
      activePkgCard.total = 1;
      activePkgCard.index = 1;
      activePkgCard.packages = data.pkg ? [data.pkg] : [];
      setPkgProgressVisual(20, label, 'loading');
    } else {
      const idx = Math.max(1, activePkgCard.index);
      const suffix = activePkgCard.total > 1 ? ` (${idx}/${activePkgCard.total})` : '';
      const pct = Math.max(10, Math.round(((idx - 0.7) / activePkgCard.total) * 100));
      setPkgProgressVisual(pct, `Downloading webR package: ${data.pkg || ''}${suffix}`, 'loading');
    }
    setStatus('running', `Downloading ${data.pkg}...`);
    return;
  }

  if (evt === 'downloaded-tgz') {
    if (!activePkgCard) return;
    const bytes = Number(data.bytes) || 0;
    activePkgCard.totalBytes += bytes;
    const idx = Math.max(1, activePkgCard.index);
    const suffix = activePkgCard.total > 1 ? ` (${idx}/${activePkgCard.total})` : '';
    const pct = Math.min(95, Math.max(25, Math.round(((idx - 0.25) / activePkgCard.total) * 100)));
    setPkgProgressVisual(pct, `Downloading webR package: ${data.pkg || ''}${suffix}`, 'loading');
    return;
  }

  if (evt === 'installed') {
    if (!activePkgCard) return;
    const total = Number(data.total) || activePkgCard.total || 1;
    const index = Number(data.index) || activePkgCard.index || 1;
    activePkgCard.total = total;
    activePkgCard.index = index;
    const suffix = total > 1 ? ` (${index}/${total})` : '';
    const pct = Math.round((index / total) * 100);
    setPkgProgressVisual(pct, `Downloading webR package: ${data.pkg || ''}${suffix}`, 'loading');
    return;
  }

  if (evt === 'done' || evt === 'run-end') {
    if (!activePkgCard || activePkgCard.finished) return;
    activePkgCard.finished = true;
    const failed = evt === 'run-end' && Boolean(data.error);
    const total = Number(data.total) || activePkgCard.total || 1;
    const pkgs = activePkgCard.packages.length ? activePkgCard.packages : (data.packages || []);
    const targetPkg = pkgs[pkgs.length - 1] || '';

    if (failed) {
      activePkgCard.title.className = 'text-red-400 truncate';
      activePkgCard.counter.className = 'text-red-400 tabular-nums shrink-0';
      setPkgProgressVisual(
        Math.round((activePkgCard.index / total) * 100),
        `Failed webR package: ${targetPkg || 'install'}`,
        'error'
      );
    } else {
      const summary = total > 1 ? `${targetPkg || 'packages'} (${total})` : (targetPkg || 'complete');
      setPkgProgressVisual(100, `Installed webR package: ${summary}`, 'success');
      showToast(`Installed ${targetPkg || 'packages'}`, 'success');
    }
    activePkgCard = null;
  }
}

async function refreshInstalledPackages() {
  const list = await runner.getInstalledPackages();
  if (!list) {
    installedPkgsList.textContent = 'Could not load installed packages.';
    return;
  }
  installedPkgsList.innerHTML = '';
  list.forEach((pkg) => {
    const pill = document.createElement('span');
    pill.className = 'px-2 py-0.5 rounded bg-elevated border border-borderdark text-neutral-300';
    pill.textContent = pkg;
    installedPkgsList.appendChild(pill);
  });
}

async function handleInstallPackage(pkgName) {
  const ok = await runner.installPackage(pkgName, updatePkgStatus);
  if (ok) {
    await refreshInstalledPackages();
  }
}

function renderQuickPackages() {
  quickPkgGrid.innerHTML = '';
  POPULAR_PACKAGES.forEach((pkg) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'flex items-center justify-between px-3 py-2 rounded-lg bg-elevated hover:bg-[#1c1c1c] border border-borderdark text-xs font-mono text-white transition cursor-pointer';
    btn.innerHTML = `<span>${pkg}</span><span class="text-[#22c55e] text-[11px]">+ Install</span>`;
    btn.addEventListener('click', () => handleInstallPackage(pkg));
    quickPkgGrid.appendChild(btn);
  });
}

// =============================================================================
// INITIALIZE WEBR RUNNER & CODEMIRROR EDITOR
// =============================================================================
const runner = new WebRRunner({
  onStatus: setStatus,
  async onReady() {
    consoleOutput.innerHTML = '';
    appendConsole(
      'WebR (WebAssembly R) ready. Press Ctrl+Enter to run line or Ctrl+Shift+Enter to run all.',
      'prompt'
    );
    renderQuickPackages();
    await refreshInstalledPackages();
    await runner.refreshEnvironment();
    await runner.refreshFiles();
  },
  onOutput: (text, type) => {
    appendConsole(text, type);
    if (type === 'error') switchOutputTab('console');
  },
  onPlot: appendPlots,
  onEnvUpdate: renderEnvironment,
  onFilesUpdate: renderFiles,
  onExecTime: (label) => {
    execTimeLabel.textContent = label;
  },
  onPkgProgress: handlePkgProgress,
  onPackagesChanged: refreshInstalledPackages,
  onToast: showToast,
});

function openFindBar() {
  findBar.classList.remove('hidden');
  const sel = editor.cm.getSelection();
  if (sel && !sel.includes('\n')) findInput.value = sel;
  findInput.focus();
  findInput.select();
}

function closeFindBar() {
  findBar.classList.add('hidden');
  editor.cm.focus();
}

const editor = new EditorManager({
  container: $('editor-container'),
  tabsContainer: $('file-tabs-bar'),
  activeTabLabel,
  onRunCode: (code) => runRCodeWithCsvSync(code, false),
  onCursorChange: (ln, col) => {
    cursorPosLabel.textContent = `Ln ${ln}, Col ${col}`;
  },
  onOpenFind: openFindBar,
  onTabChange: (tab) => {
    const name = tab?.name || 'script.R';
    $('download-r-btn').textContent = isRFilename(name) ? 'Download .R' : `Download ${getFileFormat(name).badge}`;
  },
  onTabRename: async (oldName, newName, tab) => {
    if (isRFilename(oldName) && isRFilename(newName)) return;
    await flushCsvSync();
    if (workspaceFiles.some((f) => f.name === oldName)) {
      await runner.writeFile(newName, tab.content, { refresh: false });
      await runner.deleteFile(oldName);
      await runner.refreshFiles();
    }
  },
  onCsvContentChange: (name, content) => {
    scheduleCsvSync(name, content);
  },
  onToast: showToast,
});

// =============================================================================
// EVENT WIRING
// =============================================================================
$('run-all-btn').addEventListener('click', () => editor.runAll());
$('run-sel-btn').addEventListener('click', () => editor.runSelectionOrLine());
$('add-tab-btn').addEventListener('click', () => editor.addTab());

$('upload-r-btn').addEventListener('click', () => $('upload-r-input').click());
$('upload-r-input').addEventListener('change', async (e) => {
  await handleLocalFiles(e.target.files);
  e.target.value = '';
});

$('upload-csv-btn').addEventListener('click', () => $('upload-csv-input').click());
$('files-upload-csv-btn').addEventListener('click', () => $('upload-csv-input').click());
$('upload-csv-input').addEventListener('change', async (e) => {
  await handleLocalFiles(e.target.files);
  e.target.value = '';
});

filesDropzone.addEventListener('click', () => $('upload-csv-input').click());

$('new-csv-btn').addEventListener('click', async () => {
  const existingNames = new Set([
    ...workspaceFiles.map((f) => f.name),
    ...editor.tabs.map((t) => t.name),
  ]);
  let idx = 1;
  let name = 'data.csv';
  while (existingNames.has(name)) {
    idx++;
    name = `data_${idx}.csv`;
  }
  const starter = 'id,name,value\n1,Alpha,10\n2,Beta,20\n3,Gamma,30\n';
  await runner.writeFile(name, starter);
  editor.openOrUpdateTab(name, starter);
  showToast(`Created ${name}`, 'success');
});

$('refresh-files-btn').addEventListener('click', () => runner.refreshFiles());

// CSV Viewer Modal
$('close-csv-modal-btn').addEventListener('click', closeCsvViewer);
csvViewerModal.addEventListener('click', (e) => {
  if (e.target === csvViewerModal) closeCsvViewer();
});
csvSearchInput.addEventListener('input', () => {
  renderCsvModalTable(csvSearchInput.value);
});
$('csv-modal-load-btn').addEventListener('click', async () => {
  if (!activeCsvViewerState) return;
  const fname = activeCsvViewerState.filename;
  closeCsvViewer();
  await loadFileIntoR(fname);
});
$('csv-modal-edit-btn').addEventListener('click', async () => {
  if (!activeCsvViewerState) return;
  const fname = activeCsvViewerState.filename;
  closeCsvViewer();
  await editWorkspaceFile(fname);
});
$('csv-modal-download-btn').addEventListener('click', async () => {
  if (!activeCsvViewerState) return;
  await downloadWorkspaceFile(activeCsvViewerState.filename);
});

// File Preview Modal (Text / Image / Audio)
$('close-preview-modal-btn').addEventListener('click', closeFilePreview);
filePreviewModal.addEventListener('click', (e) => {
  if (e.target === filePreviewModal) closeFilePreview();
});
previewModalLoadBtn.addEventListener('click', async () => {
  if (!activePreviewState) return;
  const fname = activePreviewState.filename;
  closeFilePreview();
  await loadFileIntoR(fname);
});
previewModalEditBtn.addEventListener('click', async () => {
  if (!activePreviewState) return;
  const fname = activePreviewState.filename;
  closeFilePreview();
  await editWorkspaceFile(fname);
});
$('preview-modal-download-btn').addEventListener('click', async () => {
  if (!activePreviewState) return;
  await downloadWorkspaceFile(activePreviewState.filename);
});

// Global & Dropzone Drag-and-Drop for local .csv / .R files
let dragDepth = 0;
const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  dropOverlay.classList.remove('hidden');
});

window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
});

window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropOverlay.classList.add('hidden');
});

window.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.add('hidden');
  await handleLocalFiles(e.dataTransfer?.files);
});

$('download-r-btn').addEventListener('click', () => {
  const tab = editor.getActiveTab();
  const filename = tab ? tab.name : 'script.R';
  const { mime } = getFileFormat(filename);
  triggerDownload(filename, editor.getCode(), mime);
  showToast(`Downloaded ${filename}`, 'success');
});

$('copy-code-btn').addEventListener('click', async () => {
  const text = editor.getCode();
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }
    showToast('Code copied to clipboard', 'success');
  } catch (_) {
    showToast('Copy failed', 'error');
  }
});

$('clear-code-btn').addEventListener('click', () => {
  editor.clear();
  showToast('Editor cleared');
});

$('wrap-toggle-btn').addEventListener('click', (e) => {
  const wrapped = editor.toggleWrap();
  e.currentTarget.textContent = `Wrap: ${wrapped ? 'On' : 'Off'}`;
  e.currentTarget.classList.toggle('text-[#22c55e]', wrapped);
});

$('font-dec-btn').addEventListener('click', () => {
  $('font-size-label').textContent = String(editor.setFontSize(-1));
});
$('font-inc-btn').addEventListener('click', () => {
  $('font-size-label').textContent = String(editor.setFontSize(1));
});

// Find & Replace
$('find-toggle-btn').addEventListener('click', () => {
  if (findBar.classList.contains('hidden')) openFindBar();
  else closeFindBar();
});
$('find-close-btn').addEventListener('click', closeFindBar);
$('find-next-btn').addEventListener('click', () => editor.findNext(findInput.value));
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    editor.findNext(findInput.value);
  } else if (e.key === 'Escape') {
    closeFindBar();
  }
});
$('replace-one-btn').addEventListener('click', () =>
  editor.replaceOne(findInput.value, replaceInput.value)
);
$('replace-all-btn').addEventListener('click', () => {
  const count = editor.replaceAll(findInput.value, replaceInput.value);
  if (findInput.value) {
    showToast(`Replaced ${count} occurrence${count === 1 ? '' : 's'}`, 'success');
  }
});

// Shortcuts Modal
$('shortcuts-btn').addEventListener('click', () => shortcutsModal.classList.remove('hidden'));
$('close-shortcuts-btn').addEventListener('click', () => shortcutsModal.classList.add('hidden'));
shortcutsModal.addEventListener('click', (e) => {
  if (e.target === shortcutsModal) shortcutsModal.classList.add('hidden');
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!csvViewerModal.classList.contains('hidden')) {
      closeCsvViewer();
    } else if (!filePreviewModal.classList.contains('hidden')) {
      closeFilePreview();
    } else if (!shortcutsModal.classList.contains('hidden')) {
      shortcutsModal.classList.add('hidden');
    }
  }
});

// Output Tabs & Console
document.querySelectorAll('.out-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchOutputTab(btn.dataset.tab));
});

clearConsoleBtn.addEventListener('click', () => {
  consoleOutput.innerHTML = '';
  appendConsole('Console cleared.', 'muted', { isClearedPlaceholder: true });
});

replForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const expr = replInput.value.trim();
  if (!expr) return;
  replHistory.push(expr);
  replHistoryIdx = replHistory.length;
  replInput.value = '';
  runRCodeWithCsvSync(expr, true);
});

replInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (replHistoryIdx > 0) {
      replHistoryIdx--;
      replInput.value = replHistory[replHistoryIdx];
    }
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (replHistoryIdx < replHistory.length - 1) {
      replHistoryIdx++;
      replInput.value = replHistory[replHistoryIdx];
    } else {
      replHistoryIdx = replHistory.length;
      replInput.value = '';
    }
  }
});

// Plots
$('clear-plots-btn').addEventListener('click', () => {
  plotsContainer.innerHTML = '';
  plotCount = 0;
  plotsBadge.classList.add('hidden');
  plotsEmpty.classList.remove('hidden');
  showToast('Plots cleared');
});

// Packages & Environment
customPkgForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const pkg = customPkgInput.value.trim();
  if (pkg) {
    customPkgInput.value = '';
    handleInstallPackage(pkg);
  }
});
$('refresh-pkgs-btn').addEventListener('click', refreshInstalledPackages);
$('refresh-env-btn').addEventListener('click', () => runner.refreshEnvironment());
$('reset-env-btn').addEventListener('click', () => runner.clearEnvironment());

// Draggable Vertical Split Divider
const splitDivider = $('split-divider');
const leftPane = $('left-pane');
const workspace = $('workspace');
let isDragging = false;

splitDivider.addEventListener('mousedown', () => {
  isDragging = true;
  splitDivider.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
});
window.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  const rect = workspace.getBoundingClientRect();
  const pct = ((e.clientX - rect.left) / rect.width) * 100;
  const clamped = Math.min(78, Math.max(22, pct));
  leftPane.style.width = `${clamped}%`;
  editor.cm.refresh();
});
window.addEventListener('mouseup', () => {
  if (!isDragging) return;
  isDragging = false;
  splitDivider.classList.remove('dragging');
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
});

// Seed default example anime CSV and boot WebR in background without blocking the editor
runner.writeFile('default.csv', DEFAULT_ANIME_CSV);
runner.init();
