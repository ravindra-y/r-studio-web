import { rHintProvider } from './autocomplete.js';
import { isRFilename } from './csv-utils.js';
import { getExecutableLines } from './webr-runner.js';

const EDITOR_PLACEHOLDER = `# Write your R code here...
# Ctrl+Enter: Run line/selection  |  Ctrl+Shift+Enter: Run all
# Ctrl+Space: R IntelliSense      |  Alt+-: <-   |  Ctrl+Shift+M: |>`;

const WORKSPACE_FILE_PLACEHOLDER = `Edits in workspace file tabs auto-sync to WebR (/home/web_user).`;

const WRAP_PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
const R_MODE = 'r-ide';

const CORE_R_FUNCTIONS = new Set([
  'library', 'require', 'requireNamespace', 'install.packages', 'source',
  'return', 'stop', 'warning', 'message', 'print', 'cat', 'c', 'list',
  'data.frame', 'matrix', 'vector', 'factor', 'seq', 'rep', 'length',
  'nrow', 'ncol', 'dim', 'names', 'colnames', 'rownames', 'head', 'tail',
  'str', 'summary', 'class', 'typeof', 'is.na', 'na.omit', 'which', 'ifelse',
]);

function registerRichRMode(CodeMirror) {
  if (!CodeMirror || CodeMirror.modes[R_MODE]) return;

  CodeMirror.defineMode(R_MODE, (config) => {
    const baseMode = CodeMirror.getMode(config, 'r');
    return {
      startState() {
        return { base: baseMode.startState ? baseMode.startState() : null };
      },
      copyState(state) {
        return { base: baseMode.copyState ? baseMode.copyState(state.base) : state.base };
      },
      blankLine(state) {
        baseMode.blankLine?.(state.base);
      },
      indent(state, textAfter, line) {
        return baseMode.indent ? baseMode.indent(state.base, textAfter, line) : CodeMirror.Pass;
      },
      lineComment: baseMode.lineComment || '#',
      electricChars: baseMode.electricChars,
      token(stream, state) {
        const startPos = stream.pos;
        const tok = baseMode.token(stream, state.base);
        const text = stream.current();
        const before = stream.string.slice(0, startPos);
        const after = stream.string.slice(stream.pos);

        if (tok === 'variable' || tok === 'variable-2' || tok === 'variable-3' || tok === 'builtin') {
          if (/^%.*%$/.test(text)) return 'operator';
          if (/^\s*::/.test(after)) return 'tag';
          if (/(?:\$|@)\s*$/.test(before)) return 'property';
          if (/^\s*\(/.test(after)) {
            if (text === 'return') return 'keyword';
            return CORE_R_FUNCTIONS.has(text) ? 'builtin' : 'def';
          }
          if (/^\s*=([^=]|$)/.test(after)) return 'property';
          if (/(?:library|require|requireNamespace)\s*\(\s*$/.test(before)) return 'tag';
          return tok === 'builtin' ? 'builtin' : 'variable';
        }

        if (tok === null) {
          if (/^[()\[\]{},;]$/.test(text)) return 'punctuation';
          if (/^[+\-*/^<>=!&|~:$@%]+$/.test(text)) return 'operator';
        }

        return tok;
      },
    };
  });
}

export class EditorManager {
  constructor({
    container,
    tabsContainer,
    activeTabLabel,
    onRunCode,
    onCursorChange,
    onOpenFind,
    onTabChange,
    onTabRename,
    onCsvContentChange,
    onToast,
  }) {
    this.container = container;
    this.tabsContainer = tabsContainer;
    this.activeTabLabel = activeTabLabel;
    this.onRunCode = onRunCode;
    this.onCursorChange = onCursorChange;
    this.onOpenFind = onOpenFind;
    this.onTabChange = onTabChange;
    this.onTabRename = onTabRename;
    this.onCsvContentChange = onCsvContentChange;
    this.onToast = onToast;

    this.tabs = [{ id: 'tab-1', name: 'script.R', content: '' }];
    this.activeTabId = 'tab-1';
    this.renamingTabId = null;
    this.tabCounter = 1;
    this.fontSize = 14;
    this.lineWrapping = false;
    this.suppressChange = false;

    this.initCodeMirror();
    this.tabsContainer.addEventListener('dblclick', (e) => {
      const tabEl = e.target.closest('[data-tab-id]');
      if (tabEl) this.startRenameTab(tabEl.dataset.tabId);
    });
    this.renderTabs();
  }

  isRTab(tab = this.getActiveTab()) {
    return isRFilename(tab?.name);
  }

  initCodeMirror() {
    registerRichRMode(window.CodeMirror);
    this.cm = window.CodeMirror(this.container, {
      value: this.tabs[0].content,
      mode: R_MODE,
      theme: 'pureblack',
      placeholder: EDITOR_PLACEHOLDER,
      lineNumbers: true,
      styleActiveLine: true,
      matchBrackets: true,
      autoCloseBrackets: {
        pairs: '()[]{}\'\'""',
        triples: '',
        explode: '()[]{}',
      },
      indentUnit: 2,
      tabSize: 2,
      indentWithTabs: false,
      lineWrapping: this.lineWrapping,
      extraKeys: {
        'Ctrl-Space': (editor) => {
          if (this.isRTab()) editor.showHint({ hint: rHintProvider, completeSingle: false });
        },
        'Ctrl-Enter': () => this.runSelectionOrLine(),
        'Cmd-Enter': () => this.runSelectionOrLine(),
        'Ctrl-Shift-Enter': () => this.runAll(),
        'Cmd-Shift-Enter': () => this.runAll(),
        'Ctrl-/': (editor) => editor.toggleComment({ lineComment: '#' }),
        'Cmd-/': (editor) => editor.toggleComment({ lineComment: '#' }),
        'Alt--': (editor) => editor.replaceSelection(' <- '),
        'Ctrl-Shift-M': (editor) => editor.replaceSelection(' |> '),
        'Cmd-Shift-M': (editor) => editor.replaceSelection(' |> '),
        'Alt-Up': (editor) => this.moveLine(editor, -1),
        'Alt-Down': (editor) => this.moveLine(editor, 1),
        'Shift-Alt-Up': (editor) => this.duplicateLine(editor, -1),
        'Shift-Alt-Down': (editor) => this.duplicateLine(editor, 1),
        'Ctrl-F': () => this.onOpenFind?.(),
        'Cmd-F': () => this.onOpenFind?.(),
        'Tab': (editor) => {
          if (editor.somethingSelected()) {
            editor.indentSelection('add');
          } else {
            editor.replaceSelection('  ', 'end');
          }
        },
      },
    });

    // Wrap selected text when typing (, [, {, ", '
    this.cm.on('beforeChange', (editor, change) => {
      if (change.origin === '+input' && change.text.length === 1 && WRAP_PAIRS[change.text[0]]) {
        if (editor.somethingSelected()) {
          const open = change.text[0];
          const close = WRAP_PAIRS[open];
          const selected = editor.getSelection();
          change.cancel();
          editor.replaceSelection(open + selected + close, 'around');
        }
      }
    });

    // Auto-trigger IntelliSense when typing 2+ letters in R tabs
    this.cm.on('inputRead', (editor, change) => {
      if (!this.isRTab()) return;
      if (change.origin !== '+input') return;
      const ch = change.text[0];
      if (!ch || !/[a-zA-Z0-9_.]/.test(ch)) return;
      const cur = editor.getCursor();
      const line = editor.getLine(cur.line);
      let start = cur.ch;
      while (start > 0 && /[a-zA-Z0-9_.]/.test(line.charAt(start - 1))) start--;
      if (cur.ch - start >= 2) {
        editor.showHint({ hint: rHintProvider, completeSingle: false });
      }
    });

    this.cm.on('cursorActivity', () => {
      const pos = this.cm.getCursor();
      this.onCursorChange?.(pos.line + 1, pos.ch + 1);
    });

    this.cm.on('change', () => {
      const tab = this.getActiveTab();
      if (!tab) return;
      tab.content = this.cm.getValue();
      if (!this.suppressChange && !this.isRTab(tab)) {
        this.onCsvContentChange?.(tab.name, tab.content);
      }
    });
  }

  moveLine(editor, dir) {
    const cur = editor.getCursor();
    const target = cur.line + dir;
    if (target < 0 || target >= editor.lineCount()) return;
    const curText = editor.getLine(cur.line);
    const targetText = editor.getLine(target);
    editor.operation(() => {
      editor.replaceRange(targetText, { line: cur.line, ch: 0 }, { line: cur.line, ch: curText.length });
      editor.replaceRange(curText, { line: target, ch: 0 }, { line: target, ch: targetText.length });
      editor.setCursor({ line: target, ch: cur.ch });
    });
  }

  duplicateLine(editor, dir) {
    const hasSel = editor.somethingSelected();
    const from = editor.getCursor('from');
    const to = editor.getCursor('to');
    const endLine = hasSel && to.ch === 0 && to.line > from.line ? to.line - 1 : to.line;
    const lines = [];
    for (let i = from.line; i <= endLine; i++) {
      lines.push(editor.getLine(i));
    }
    const block = lines.join('\n');
    const span = endLine - from.line + 1;

    editor.operation(() => {
      if (dir === 1) {
        const lastLen = editor.getLine(endLine).length;
        editor.replaceRange(`\n${block}`, { line: endLine, ch: lastLen });
        if (hasSel) {
          editor.setSelection({ line: from.line + span, ch: from.ch }, { line: to.line + span, ch: to.ch });
        } else {
          editor.setCursor({ line: from.line + span, ch: from.ch });
        }
      } else {
        editor.replaceRange(`${block}\n`, { line: from.line, ch: 0 });
        if (hasSel) {
          editor.setSelection({ line: from.line, ch: from.ch }, { line: to.line, ch: to.ch });
        } else {
          editor.setCursor({ line: from.line, ch: from.ch });
        }
      }
    });
  }

  getActiveTab() {
    return this.tabs.find((t) => t.id === this.activeTabId);
  }

  renderTabs() {
    this.tabsContainer.innerHTML = '';
    this.tabs.forEach((tab) => {
      const isActive = tab.id === this.activeTabId;
      const isRenaming = tab.id === this.renamingTabId;
      const btn = document.createElement('div');
      btn.dataset.tabId = tab.id;
      btn.title = 'Double-click to rename';
      btn.className = `flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs font-mono cursor-pointer border-t border-x transition select-none shrink-0 ${
        isActive
          ? 'bg-pureblack text-white border-borderdark'
          : 'bg-transparent text-neutral-500 border-transparent hover:text-neutral-200'
      }`;

      const dot = document.createElement('span');
      const isR = isRFilename(tab.name);
      const dotColor = isActive
        ? isR ? 'bg-[#22c55e]' : 'bg-sky-400'
        : 'bg-neutral-600';
      dot.className = `w-1.5 h-1.5 rounded-full ${dotColor}`;
      btn.appendChild(dot);

      if (isRenaming) {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = tab.name;
        input.className =
          'bg-elevated text-white text-xs font-mono px-1.5 py-0.5 rounded border border-[#22c55e] focus:outline-none w-32';
        let settled = false;
        const finish = (commit) => {
          if (settled) return;
          settled = true;
          if (commit) this.renameTab(tab.id, input.value);
          this.renamingTabId = null;
          this.renderTabs();
          this.cm.focus();
        };
        input.addEventListener('click', (e) => e.stopPropagation());
        input.addEventListener('dblclick', (e) => e.stopPropagation());
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finish(false);
          }
        });
        input.addEventListener('blur', () => finish(true));
        btn.appendChild(input);
        this.tabsContainer.appendChild(btn);
        requestAnimationFrame(() => {
          input.focus();
          const dotIdx = tab.name.lastIndexOf('.');
          input.setSelectionRange(0, dotIdx > 0 ? dotIdx : tab.name.length);
        });
        return;
      }

      const label = document.createElement('span');
      label.textContent = tab.name;
      btn.appendChild(label);

      if (isActive) {
        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.title = 'Rename file';
        renameBtn.className = 'inline-block -scale-x-100 text-neutral-500 hover:text-[#22c55e] ml-0.5 px-0.5 cursor-pointer text-[11px] leading-none';
        renameBtn.innerHTML = '&#9998;';
        renameBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.startRenameTab(tab.id);
        });
        btn.appendChild(renameBtn);
      }

      if (this.tabs.length > 1) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '×';
        closeBtn.title = 'Close tab';
        closeBtn.className = 'text-neutral-500 hover:text-red-400 ml-0.5 px-0.5 cursor-pointer';
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.closeTab(tab.id);
        });
        btn.appendChild(closeBtn);
      }

      btn.addEventListener('click', () => this.switchTab(tab.id));
      this.tabsContainer.appendChild(btn);
    });

    const current = this.getActiveTab();
    if (current && this.activeTabLabel) {
      this.activeTabLabel.textContent = current.name;
    }
  }

  startRenameTab(id) {
    if (!this.tabs.some((t) => t.id === id)) return;
    if (this.activeTabId !== id) {
      this.switchTab(id);
    }
    this.renamingTabId = id;
    this.renderTabs();
  }

  renameTab(id, rawName) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return false;
    let nextName = String(rawName || '').trim().split(/[\\/]/).pop() || '';
    if (!nextName || nextName === tab.name) return false;
    if (isRFilename(tab.name) && !nextName.includes('.')) {
      nextName = `${nextName}.R`;
    }
    if (nextName === tab.name) return false;
    if (this.tabs.some((t) => t.id !== id && t.name === nextName)) {
      this.onToast?.(`Tab "${nextName}" already exists`, 'error');
      return false;
    }

    const oldName = tab.name;
    tab.name = nextName;
    if (this.activeTabId === id) {
      const isR = this.isRTab(tab);
      this.cm.setOption('mode', isR ? R_MODE : null);
      this.cm.setOption('placeholder', isR ? EDITOR_PLACEHOLDER : WORKSPACE_FILE_PLACEHOLDER);
      this.onTabChange?.(tab);
    }
    this.onTabRename?.(oldName, nextName, tab);
    this.onToast?.(`Renamed to ${nextName}`, 'success');
    return true;
  }

  applyTabToEditor(tab) {
    const isR = this.isRTab(tab);
    this.suppressChange = true;
    this.cm.setOption('mode', isR ? R_MODE : null);
    this.cm.setOption('placeholder', isR ? EDITOR_PLACEHOLDER : WORKSPACE_FILE_PLACEHOLDER);
    this.cm.setValue(tab.content);
    this.suppressChange = false;
    this.cm.focus();
    this.renderTabs();
    this.onTabChange?.(tab);
  }

  switchTab(id) {
    if (id === this.activeTabId) {
      if (!this.renamingTabId) this.cm.focus();
      return;
    }
    const target = this.tabs.find((t) => t.id === id);
    if (!target) return;
    this.renamingTabId = null;
    this.activeTabId = id;
    this.applyTabToEditor(target);
  }

  addTab(name, content = '') {
    this.tabCounter++;
    const id = `tab-${this.tabCounter}`;
    const tabName = name || `script_${this.tabCounter}.R`;
    this.tabs.push({ id, name: tabName, content });
    this.switchTab(id);
  }

  openOrUpdateTab(name, content = '') {
    const existing = this.tabs.find((t) => t.name === name);
    if (existing) {
      existing.content = content;
      this.activeTabId = existing.id;
      this.applyTabToEditor(existing);
      return existing;
    }
    this.addTab(name, content);
    return this.getActiveTab();
  }

  closeTab(id) {
    if (this.tabs.length <= 1) return;
    const idx = this.tabs.findIndex((t) => t.id === id);
    if (idx === -1) return;
    this.tabs.splice(idx, 1);
    if (this.activeTabId === id) {
      const nextTab = this.tabs[Math.max(0, idx - 1)];
      this.activeTabId = nextTab.id;
      this.applyTabToEditor(nextTab);
    } else {
      this.renderTabs();
    }
  }

  getCode() {
    return this.cm.getValue();
  }

  runAll() {
    if (!this.isRTab()) {
      this.onToast?.('Switch to an .R tab to run code (workspace file edits auto-sync to WebR)');
      return;
    }
    const code = this.getCode().trim();
    if (!code) {
      this.onToast?.('Editor is empty');
      return;
    }
    if (getExecutableLines(code).length === 0) {
      this.onToast?.('No executable R code to run');
      return;
    }
    this.onRunCode?.(code);
  }

  runSelectionOrLine() {
    if (!this.isRTab()) {
      this.onToast?.('Switch to an .R tab to run code (workspace file edits auto-sync to WebR)');
      return;
    }
    const selection = this.cm.getSelection().trim();
    if (selection) {
      if (getExecutableLines(selection).length === 0) {
        this.onToast?.('Selection contains only comments');
        return;
      }
      this.onRunCode?.(selection);
      return;
    }

    const cur = this.cm.getCursor();
    const lineCode = this.cm.getLine(cur.line).trim();
    if (cur.line + 1 < this.cm.lineCount()) {
      this.cm.setCursor({ line: cur.line + 1, ch: 0 });
    }
    if (getExecutableLines(lineCode).length > 0) {
      this.onRunCode?.(lineCode);
    }
  }

  clear() {
    this.cm.setValue('');
    this.cm.focus();
  }

  setFontSize(delta) {
    this.fontSize = Math.min(22, Math.max(11, this.fontSize + delta));
    this.cm.getWrapperElement().style.fontSize = `${this.fontSize}px`;
    this.cm.refresh();
    return this.fontSize;
  }

  toggleWrap() {
    this.lineWrapping = !this.lineWrapping;
    this.cm.setOption('lineWrapping', this.lineWrapping);
    return this.lineWrapping;
  }

  findNext(query) {
    if (!query) return false;
    const from = this.cm.getCursor('to');
    let cursor = this.cm.getSearchCursor(query, from, { caseFold: true });
    if (!cursor.findNext()) {
      cursor = this.cm.getSearchCursor(query, { line: 0, ch: 0 }, { caseFold: true });
      if (!cursor.findNext()) {
        this.onToast?.(`No matches for "${query}"`);
        return false;
      }
    }
    this.cm.setSelection(cursor.from(), cursor.to());
    this.cm.scrollIntoView({ from: cursor.from(), to: cursor.to() }, 40);
    return true;
  }

  replaceOne(query, replacement) {
    if (!query) return;
    if (this.cm.getSelection().toLowerCase() === query.toLowerCase()) {
      this.cm.replaceSelection(replacement);
    }
    this.findNext(query);
  }

  replaceAll(query, replacement) {
    if (!query) return 0;
    let count = 0;
    this.cm.operation(() => {
      const cursor = this.cm.getSearchCursor(query, { line: 0, ch: 0 }, { caseFold: true });
      while (cursor.findNext()) {
        cursor.replace(replacement);
        count++;
      }
    });
    return count;
  }
}
