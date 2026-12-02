# WebR IDE — Pure-Black R Compiler & Studio

A 100% client-side, zero-backend R Compiler and IDE powered by **WebR (R compiled to WebAssembly)**, **CodeMirror 5**, and **Tailwind CSS**. Runs entirely in the browser with no local R installation, server backend, or API keys required.

## Features

- **Pure-Black Split-Pane IDE**: Resizable editor and output workspace with responsive mobile/desktop layout.
- **Multi-Tab CodeMirror 5 Editor**:
  - R syntax highlighting, active-line highlight, bracket matching, auto-closing brackets/quotes, and wrap-on-selection (`(`, `[`, `{`, `"`, `'`).
  - Smart R IntelliSense (`Ctrl+Space` or auto-triggered after 2+ characters) covering base R, `stats`, `graphics`, `ggplot2`, `dplyr`, and local variables/functions.
  - Inline Find & Replace (`Ctrl+F`), word wrap toggle, adjustable font size (`A-` / `A+`), and `.R` file upload/download.
  - Clean empty-state placeholder with shortcut hints (no forced boilerplate code).
- **Interactive R Console & REPL**: Captures `stdout`, `stderr`, warnings, execution timing (`ms`), and supports command history (`Up`/`Down`).
- **Live Plots Viewer**: Automatically renders base R and `ggplot2` graphics with plot counter badge and one-click PNG download.
- **Global Environment Inspector**: Live `.GlobalEnv` table showing object names, classes, and dimensions/previews with one-click CSV export for tabular objects, plus refresh and clear actions.
- **Workspace Files & Local `.csv` Support**: Upload local `.csv` / `.tsv` files (via **Upload .csv** or drag-and-drop) directly into WebR's working directory for `read.csv()`, create/edit `.csv` tabs with auto-sync, inspect data in the interactive CSV Table Viewer, load datasets into R with one click, and download `.csv` files created by `write.csv()`.
- **WebAssembly CRAN Package Manager**: Install Wasm-compiled packages from `repo.r-wasm.org` via custom search or one-click popular chips (`ggplot2`, `dplyr`, `tidyr`, `jsonlite`, `stringr`, `MASS`, `lattice`), plus an installed packages list.

## Project Structure

```text
r-studio-web/
├── .github/
│   └── workflows/
│       └── deploy.yml    # GitHub Actions workflow for GitHub Pages
├── .nojekyll             # Disables Jekyll processing on GitHub Pages
├── css/
│   └── styles.css        # Custom scrollbars, pure-black CodeMirror theme, IntelliSense & splitter styles
├── js/
│   ├── autocomplete.js   # R IntelliSense dictionary + local symbol extraction
│   ├── csv-utils.js      # RFC-4180 CSV parser, byte formatting, R identifier helpers
│   ├── editor.js         # Multi-tab CodeMirror 5 manager, Find & Replace, shortcuts
│   ├── webr-runner.js    # WebR WebAssembly engine, VFS file I/O, graphics capture, CRAN packages, env inspector
│   └── main.js           # UI wiring, REPL history, plots, environment, files/CSV viewer, packages, toasts
├── index.html            # Main application layout and CDN dependencies
└── README.md
```

## How to Run Locally

Because the IDE uses ES Modules (`<script type="module">`) and WebAssembly, serve the folder over a local HTTP server instead of opening `index.html` directly via `file://`.

### Windows (PowerShell)

```powershell
cd C:\path\to\r-studio-web
python -m http.server 8000 --bind 127.0.0.1
```

Then open **`http://127.0.0.1:8000`** (or **`http://localhost:8000`**) in your browser.

### macOS / Linux

```bash
cd /path/to/r-studio-web
python3 -m http.server 8000 --bind 127.0.0.1
```

### Alternatives

- **Node.js**: `npx serve .`
- **VS Code**: Install the **Live Server** extension, right-click `index.html`, and choose **Open with Live Server**.

> **Note:** An active internet connection is required when loading the page so the browser can fetch WebR (`webr.r-wasm.org`), CodeMirror (`cdnjs.cloudflare.com`), Tailwind CSS, and any CRAN WebAssembly packages you install.

## Deployment (GitHub Pages)

This repository includes `.nojekyll` and `.github/workflows/deploy.yml` for zero-config static deployment to **GitHub Pages** via GitHub Actions on every push to `main`.

## Keyboard Shortcuts

| Action | Windows / Linux | macOS |
| --- | --- | --- |
| Run Line or Selection | `Ctrl + Enter` | `Cmd + Enter` |
| Run Entire Script | `Ctrl + Shift + Enter` | `Cmd + Shift + Enter` |
| Trigger R Autocomplete | `Ctrl + Space` | `Ctrl + Space` |
| Toggle Line Comment (`#`) | `Ctrl + /` | `Cmd + /` |
| Insert Assignment (` <- `) | `Alt + -` | `Alt + -` |
| Insert Pipe (` \|> `) | `Ctrl + Shift + M` | `Cmd + Shift + M` |
| Move Line Up / Down | `Alt + Up` / `Alt + Down` | `Alt + Up` / `Alt + Down` |
| Find & Replace | `Ctrl + F` | `Cmd + F` |
