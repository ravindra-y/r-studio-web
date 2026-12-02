import { rHintProvider } from './autocomplete.js';
import { isCsvFilename } from './csv-utils.js';

const EDITOR_PLACEHOLDER = `# Write your R code here...
# Ctrl+Enter: Run line/selection  |  Ctrl+Shift+Enter: Run all
# Ctrl+Space: R IntelliSense      |  Alt+-: <-   |  Ctrl+Shift+M: |>`;

const CSV_PLACEHOLDER = `col1,col2,col3
1,alpha,10.5
# Edits in .csv tabs auto-sync to WebR workspace for read.csv()`;

const WRAP_PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };

export class EditorManager {
  constructor({
    container,
    tabsContainer,
    activeTabLabel,
    onRunCode,
    onCursorChange,
    onOpenFind,
    onTabChange,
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
    this.onCsvContentChange = onCsvContentChange;
    this.onToast = onToast;

    this.tabs = [{ id: 'tab-1', name: 'script.R', content: '' }];
    this.activeTabId = 'tab-1';
    this.tabCounter = 1;
    this.fontSize = 14;
    this.lineWrapping = false;
    this.suppressChange = false;

    this.initCodeMirror();
    this.renderTabs();
  }

  isRTab(tab = this.getActiveTab()) {
    return !isCsvFilename(tab?.name);
  }

  initCodeMirror() {
    this.cm = window.CodeMirror(this.container, {
      value: this.tabs[0].content,
      mode: 'r',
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
      if (!this.suppressChange && isCsvFilename(tab.name)) {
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

  getActiveTab() {
    return this.tabs.find((t) => t.id === this.activeTabId);
  }

  renderTabs() {
    this.tabsContainer.innerHTML = '';
    this.tabs.forEach((tab) => {
      const isActive = tab.id === this.activeTabId;
      const btn = document.createElement('div');
      btn.className = `flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs font-mono cursor-pointer border-t border-x transition select-none shrink-0 ${
        isActive
          ? 'bg-pureblack text-white border-borderdark'
          : 'bg-transparent text-neutral-500 border-transparent hover:text-neutral-200'
      }`;

      const dot = document.createElement('span');
      const isCsv = isCsvFilename(tab.name);
      const dotColor = isActive
        ? isCsv ? 'bg-sky-400' : 'bg-[#22c55e]'
        : 'bg-neutral-600';
      dot.className = `w-1.5 h-1.5 rounded-full ${dotColor}`;

      const label = document.createElement('span');
      label.textContent = tab.name;

      btn.appendChild(dot);
      btn.appendChild(label);

      if (this.tabs.length > 1) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = '×';
        closeBtn.title = 'Close tab';
        closeBtn.className = 'text-neutral-500 hover:text-red-400 ml-1 px-0.5 cursor-pointer';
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

  applyTabToEditor(tab) {
    const isR = this.isRTab(tab);
    this.suppressChange = true;
    this.cm.setOption('mode', isR ? 'r' : null);
    this.cm.setOption('placeholder', isR ? EDITOR_PLACEHOLDER : CSV_PLACEHOLDER);
    this.cm.setValue(tab.content);
    this.suppressChange = false;
    this.cm.focus();
    this.renderTabs();
    this.onTabChange?.(tab);
  }

  switchTab(id) {
    const target = this.tabs.find((t) => t.id === id);
    if (!target) return;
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
      this.onToast?.('Switch to an .R tab to run code (CSV edits auto-sync to WebR)');
      return;
    }
    const code = this.getCode().trim();
    if (!code) {
      this.onToast?.('Editor is empty');
      return;
    }
    this.onRunCode?.(code);
  }

  runSelectionOrLine() {
    if (!this.isRTab()) {
      this.onToast?.('Switch to an .R tab to run code (CSV edits auto-sync to WebR)');
      return;
    }
    let code = this.cm.getSelection().trim();
    if (!code) {
      const cur = this.cm.getCursor();
      code = this.cm.getLine(cur.line).trim();
      if (cur.line + 1 < this.cm.lineCount()) {
        this.cm.setCursor({ line: cur.line + 1, ch: 0 });
      }
    }
    if (code) this.onRunCode?.(code);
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
