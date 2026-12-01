import { escapeHtml } from './autocomplete.js';
import { EditorManager } from './editor.js';
import { WebRRunner } from './webr-runner.js';

const POPULAR_PACKAGES = ['ggplot2', 'dplyr', 'tidyr', 'jsonlite', 'stringr', 'MASS', 'lattice'];

const $ = (id) => document.getElementById(id);

const consoleOutput = $('console-output');
const consoleScroll = $('console-scroll');
const replForm = $('repl-form');
const replInput = $('repl-input');

const plotsEmpty = $('plots-empty');
const plotsContainer = $('plots-container');
const plotsBadge = $('plots-badge');

const envTableBody = $('env-table-body');
const envBadge = $('env-badge');

const customPkgForm = $('custom-pkg-form');
const customPkgInput = $('custom-pkg-input');
const pkgStatusMsg = $('pkg-status-msg');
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
}

function appendConsole(text, type = 'stdout', { isClearedPlaceholder = false } = {}) {
  consoleOutput.querySelectorAll('[data-console-cleared]').forEach((el) => el.remove());

  const pre = document.createElement('pre');
  pre.className = 'whitespace-pre-wrap break-words font-mono m-0';
  if (isClearedPlaceholder) {
    pre.dataset.consoleCleared = 'true';
  }
  if (type === 'error' || type === 'stderr') {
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
  pre.textContent = text;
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
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-elevated/60 transition';
    tr.innerHTML = `
      <td class="py-2 px-3 text-[#22c55e] font-medium">${escapeHtml(names[i])}</td>
      <td class="py-2 px-3 text-white">${escapeHtml(classes[i] || '')}</td>
      <td class="py-2 px-3 text-neutral-400 truncate max-w-[220px]">${escapeHtml(details[i] || '')}</td>
    `;
    envTableBody.appendChild(tr);
  }
}

function updatePkgStatus(state, text) {
  pkgStatusMsg.classList.remove('hidden');
  const color =
    state === 'success' ? 'text-[#22c55e]' : state === 'error' ? 'text-red-400' : 'text-amber-400';
  pkgStatusMsg.className = `mt-2.5 text-xs font-mono ${color}`;
  pkgStatusMsg.textContent = text;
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
  },
  onOutput: (text, type) => {
    appendConsole(text, type);
    if (type === 'error') switchOutputTab('console');
  },
  onPlot: appendPlots,
  onEnvUpdate: renderEnvironment,
  onExecTime: (label) => {
    execTimeLabel.textContent = label;
  },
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
  onRunCode: (code) => runner.runCode(code, false),
  onCursorChange: (ln, col) => {
    cursorPosLabel.textContent = `Ln ${ln}, Col ${col}`;
  },
  onOpenFind: openFindBar,
  onToast: showToast,
});

// =============================================================================
// EVENT WIRING
// =============================================================================
$('run-all-btn').addEventListener('click', () => editor.runAll());
$('run-sel-btn').addEventListener('click', () => editor.runSelectionOrLine());
$('add-tab-btn').addEventListener('click', () => editor.addTab());

$('upload-r-btn').addEventListener('click', () => $('upload-r-input').click());
$('upload-r-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    editor.addTab(file.name, String(reader.result || ''));
    showToast(`Loaded ${file.name}`, 'success');
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('download-r-btn').addEventListener('click', () => {
  const tab = editor.getActiveTab();
  const filename = tab ? tab.name : 'script.R';
  const blob = new Blob([editor.getCode()], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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
  if (e.key === 'Escape' && !shortcutsModal.classList.contains('hidden')) {
    shortcutsModal.classList.add('hidden');
  }
});

// Output Tabs & Console
document.querySelectorAll('.out-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchOutputTab(btn.dataset.tab));
});

$('clear-console-btn').addEventListener('click', () => {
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
  runner.runCode(expr, true);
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

// Boot WebR in background without blocking the editor
runner.init();
