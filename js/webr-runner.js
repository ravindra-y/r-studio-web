const WEBR_CDN_URL = 'https://webr.r-wasm.org/v0.6.1/webr.mjs';

/**
 * Strips `#` comments outside quoted strings/backtick identifiers and
 * returns trimmed non-empty executable lines.
 */
export function getExecutableLines(code) {
  const src = String(code || '');
  let out = '';
  let quote = null;
  let escaped = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
    } else if (ch === '#') {
      while (i < src.length && src[i] !== '\n') {
        i++;
      }
      if (i < src.length) {
        out += '\n';
      }
    } else {
      out += ch;
    }
  }

  return out
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

const PACKAGE_HINTS = {
  tidyr: ['pivot_longer', 'pivot_wider', 'separate', 'unite', 'drop_na', 'replace_na', 'fill', 'unnest', 'nest'],
  dplyr: ['%>%', 'filter', 'select', 'mutate', 'summarize', 'summarise', 'group_by', 'arrange', 'distinct', 'left_join', 'right_join', 'inner_join', 'full_join', 'slice_sample', 'sample_n', 'sample_frac', 'rename', 'relocate', 'count', 'pull'],
  ggplot2: ['ggplot', 'aes', 'geom_point', 'geom_line', 'geom_bar', 'geom_col', 'geom_histogram', 'geom_boxplot', 'geom_smooth', 'theme_minimal', 'labs', 'facet_wrap', 'facet_grid'],
  readr: ['read_csv', 'write_csv', 'read_tsv', 'write_tsv'],
  stringr: ['str_detect', 'str_replace', 'str_replace_all', 'str_split', 'str_trim', 'str_extract'],
  jsonlite: ['fromJSON', 'toJSON'],
};

const FUNCTION_TO_PACKAGE = Object.fromEntries(
  Object.entries(PACKAGE_HINTS).flatMap(([pkg, fns]) => fns.map((fn) => [fn, pkg]))
);

/**
 * Returns a package hint when an R error reports a missing common CRAN function.
 */
export function getMissingFunctionHint(errMsg) {
  const match = String(errMsg || '').match(/could not find function "([^"]+)"/);
  if (!match) return null;
  const fn = match[1];
  const pkg = FUNCTION_TO_PACKAGE[fn];
  return pkg ? `Hint: "${fn}" is from package "${pkg}". Run library(${pkg}) first.` : null;
}

/**
 * Compacts verbose R package-attach / masking stderr blocks into muted notices
 * and strips redundant WebR download lines.
 */
export function formatOutputEntries(output = []) {
  const formatted = [];
  let i = 0;

  while (i < output.length) {
    const item = output[i];
    if (item.type === 'stderr') {
      const trimmed = String(item.data || '').trim();
      if (/^Downloading webR package:/i.test(trimmed)) {
        i++;
        continue;
      }

      if (/^Attaching package:/i.test(trimmed) || /^The following objects? (?:is|are) masked from /i.test(trimmed)) {
        const lines = [];
        if (/^Attaching package:/i.test(trimmed)) {
          lines.push(trimmed);
          i++;
        }

        while (i < output.length && output[i].type === 'stderr') {
          const curTrimmed = String(output[i].data || '').trim();
          if (!curTrimmed) {
            i++;
            continue;
          }
          const maskMatch = curTrimmed.match(/^The following objects? (?:is|are) masked from [‘'"]?([^’'"]+)[’'"]?:$/i);
          if (maskMatch) {
            const source = maskMatch[1].replace(/^package:/, '');
            i++;
            const symbols = [];
            while (i < output.length && output[i].type === 'stderr') {
              const symLine = String(output[i].data || '');
              if (!symLine.trim()) {
                i++;
                continue;
              }
              if (/^\s+\S/.test(symLine)) {
                symbols.push(symLine.trim());
                i++;
              } else {
                break;
              }
            }
            lines.push(symbols.length > 0 ? `  masked from ${source}: ${symbols.join(' ')}` : `  masked from ${source}`);
            continue;
          }
          break;
        }

        if (lines.length > 0) {
          formatted.push({ type: 'muted', data: lines.join('\n') });
          continue;
        }
      }

      if (/^Loading required package:/i.test(trimmed)) {
        formatted.push({ type: 'muted', data: trimmed });
        i++;
        continue;
      }
    }

    formatted.push(item);
    i++;
  }

  return formatted;
}

export class WebRRunner {
  constructor({
    onStatus,
    onReady,
    onOutput,
    onPlot,
    onEnvUpdate,
    onFilesUpdate,
    onExecTime,
    onPkgProgress,
    onPackagesChanged,
    onToast,
  }) {
    this.onStatus = onStatus;
    this.onReady = onReady;
    this.onOutput = onOutput;
    this.onPlot = onPlot;
    this.onEnvUpdate = onEnvUpdate;
    this.onFilesUpdate = onFilesUpdate;
    this.onExecTime = onExecTime;
    this.onPkgProgress = onPkgProgress;
    this.onPackagesChanged = onPackagesChanged;
    this.onToast = onToast;

    this.webR = null;
    this.ready = false;
    this.running = false;
    this.pendingCode = null;
    this.pendingFiles = [];
    this.cwd = '/home/web_user';
    this.pkgInstalledDuringRun = false;
  }

  async listenChannelEvents() {
    if (!this.webR) return;
    try {
      for await (const msg of this.webR.stream()) {
        if (msg?.type === 'pkg-progress') {
          const data = msg.data || {};
          if (data.event === 'installed' || data.event === 'downloaded-tgz' || data.event === 'done') {
            this.pkgInstalledDuringRun = true;
          }
          this.onPkgProgress?.(data);
        }
      }
    } catch (_) {
      // ignore stream close on teardown
    }
  }

  async installPackageProgressHooks() {
    const workerJs = String.raw`
      (() => {
        if (!globalThis.__ideWasmLinkShim && typeof WebAssembly !== 'undefined') {
          globalThis.__ideWasmLinkShim = true;
          const OrigInstance = WebAssembly.Instance;
          const makeRpowEnvProxy = (envObj, origRpow) => {
            const readF64 = (ptr) => {
              const mem = (typeof Module !== 'undefined' && Module.HEAPF64)
                ? Module.HEAPF64.buffer
                : envObj.memory?.buffer;
              if (!mem) return NaN;
              return new DataView(mem).getFloat64(ptr, true);
            };
            // Some CRAN packages (e.g. rmutil's f2c-generated toms614) declare R_pow(double*, double*)
            // instead of R_pow(double, double), causing a Wasm LinkError at dyn.load() time.
            const wrappedRpow = function(a, b) {
              return origRpow(readF64(a), readF64(b));
            };
            return new Proxy(envObj, {
              get(target, prop) {
                if (prop === 'R_pow') return wrappedRpow;
                return target[prop];
              }
            });
          };

          WebAssembly.Instance = new Proxy(OrigInstance, {
            construct(target, args, newTarget) {
              const [mod, importObject] = args;
              try {
                return Reflect.construct(target, args, newTarget);
              } catch (err) {
                if (
                  err instanceof WebAssembly.LinkError &&
                  /R_pow/.test(String(err.message || '')) &&
                  importObject &&
                  importObject.env &&
                  typeof importObject.env.R_pow === 'function'
                ) {
                  const origRpow = importObject.env.R_pow;
                  const patchedImports = new Proxy(importObject, {
                    get(t, prop) {
                      if (prop === 'env') return makeRpowEnvProxy(importObject.env, origRpow);
                      return t[prop];
                    }
                  });
                  return Reflect.construct(target, [mod, patchedImports], newTarget);
                }
                throw err;
              }
            }
          });
        }

        if (!globalThis.__ideDownloadHooked && typeof Module !== 'undefined' && typeof Module.downloadFileContent === 'function') {
          globalThis.__ideDownloadHooked = true;
          const emit = (data) => {
            try { Module.webr?.channel?.write({ type: 'pkg-progress', data }); } catch (_) {}
          };
          globalThis.__ideEmitPkgProgress = emit;
          const origDownload = Module.downloadFileContent;
          Module.downloadFileContent = function(url, headers, maxRedirects) {
            const u = String(url || '');
            const tgzMatch = u.match(/\/([^/]+?)_[^/]+\.tgz(?:$|\?)/);
            const isIndex = /\/PACKAGES(?:\.rds|\.gz)?(?:$|\?)/.test(u);
            if (isIndex) emit({ event: 'fetching-index' });
            else if (tgzMatch) emit({ event: 'downloading-tgz', pkg: tgzMatch[1] });
            const res = origDownload.call(this, url, headers, maxRedirects);
            if (tgzMatch) {
              const bytes = res && res.response && res.response.byteLength ? res.response.byteLength : 0;
              emit({
                event: 'downloaded-tgz',
                pkg: tgzMatch[1],
                bytes,
                ok: Boolean(res && res.status >= 200 && res.status < 300),
              });
            }
            return res;
          };
        }
      })();
    `;

    await this.webR.evalRVoid(`webr::eval_js(r"-(${workerJs})-")`);

    const rHooks = String.raw`
      local({
        shims <- as.environment("webr_shims")
        clean_str <- function(x) gsub("[^a-zA-Z0-9._-]", "", as.character(x))

        emit <- function(event, pkg = "", index = 0L, total = 0L, packages = character(0)) {
          pkgs_js <- if (length(packages) > 0L) {
            paste0('["', paste(vapply(packages, clean_str, character(1L)), collapse = '","'), '"]')
          } else {
            "[]"
          }
          js <- sprintf(
            'if (globalThis.__ideEmitPkgProgress) globalThis.__ideEmitPkgProgress({ event: "%s", pkg: "%s", index: %d, total: %d, packages: %s });',
            clean_str(event), clean_str(pkg), as.integer(index), as.integer(total), pkgs_js
          )
          try(webr::eval_js(js), silent = TRUE)
        }

        ide_install <- function(packages, repos = NULL, info = NULL, lib = NULL, quiet = FALSE, mount = TRUE) {
          if (is.null(lib)) lib <- .libPaths()[[1]]
          if (is.null(repos)) repos <- getOption("webr_pkg_repos")
          ver <- gsub("\\.[^.]+$", "", as.character(getRversion()))
          repos <- gsub("/$", "", repos)
          contrib <- sprintf("%s/bin/emscripten/contrib/%s", repos, ver)

          if (is.null(info)) {
            emit("fetching-index")
            info <- utils::available.packages(contriburl = contrib)
          }

          lib_loc <- c(lib, .libPaths())
          missing_order <- character(0)
          visited <- character(0)

          collect_deps <- function(pkgs) {
            for (p in pkgs) {
              if (!nzchar(p) || p %in% visited) next
              visited <<- c(visited, p)
              if (length(find.package(p, lib.loc = lib_loc, quiet = TRUE)) > 0L) next
              if (!p %in% rownames(info)) next
              pdeps <- unlist(tools::package_dependencies(p, info, c("Depends", "Imports")), use.names = FALSE)
              if (length(pdeps) > 0L) collect_deps(pdeps)
              missing_order <<- c(missing_order, p)
            }
          }

          collect_deps(as.character(packages))
          for (p in as.character(packages)) {
            if (nzchar(p) && length(find.package(p, lib.loc = lib_loc, quiet = TRUE)) == 0L && !p %in% rownames(info)) {
              warning(paste("Requested package", p, "not found in webR binary repo."))
            }
          }

          total <- length(missing_order)
          if (total == 0L) return(invisible(NULL))

          emit("start", packages = missing_order, total = total)
          for (i in seq_len(total)) {
            p <- missing_order[[i]]
            emit("step", pkg = p, index = i, total = total)
            webr::install(p, repos = repos, info = info, lib = lib, quiet = TRUE, mount = mount)
            emit("installed", pkg = p, index = i, total = total)
          }
          emit("done", packages = missing_order, total = total)
          invisible(NULL)
        }

        assign(".webr_ide_install", ide_install, envir = shims)

        assign("install.packages", function(pkgs, repos = NULL, ...) {
          ide_install(pkgs, repos = repos)
        }, envir = shims)

        assign("library", function(package, ..., character.only = FALSE) {
          if (missing(package)) {
            return(base::library(...))
          }
          pkg_name <- if (isTRUE(character.only)) as.character(package) else as.character(substitute(package))
          if (length(pkg_name) == 1L && nzchar(pkg_name) && length(find.package(pkg_name, quiet = TRUE)) == 0L) {
            ide_install(pkg_name)
          }
          args <- list(pkg_name, character.only = TRUE, ...)
          args <- args[!duplicated(names(args))]
          do.call(base::library, args)
        }, envir = shims)

        assign("require", function(package, ..., quietly = FALSE, character.only = FALSE) {
          pkg_name <- if (isTRUE(character.only)) as.character(package) else as.character(substitute(package))
          if (length(pkg_name) == 1L && nzchar(pkg_name) && length(find.package(pkg_name, quiet = TRUE)) == 0L) {
            try(ide_install(pkg_name), silent = isTRUE(quietly))
          }
          args <- list(pkg_name, quietly = quietly, character.only = TRUE, ...)
          args <- args[!duplicated(names(args))]
          do.call(base::require, args)
        }, envir = shims)

        assign("requireNamespace", function(package, ..., quietly = FALSE) {
          pkg_name <- as.character(package)
          if (length(pkg_name) == 1L && nzchar(pkg_name) && length(find.package(pkg_name, quiet = TRUE)) == 0L) {
            try(ide_install(pkg_name), silent = TRUE)
          }
          base::requireNamespace(pkg_name, ..., quietly = quietly)
        }, envir = shims)
      })
    `;

    await this.webR.evalRVoid(rHooks);
  }

  async init() {
    try {
      this.onStatus('loading', 'Booting WebR...');
      const { WebR, ChannelType } = await import(WEBR_CDN_URL);

      this.webR = new WebR({ channelType: ChannelType.PostMessage });
      await this.webR.init();
      void this.listenChannelEvents();
      await this.webR.evalRVoid('webr::shim_install(); webr::canvas_install()');
      try {
        await this.installPackageProgressHooks();
      } catch (_) {}

      try {
        const cwdObj = await this.webR.evalRString('getwd()');
        if (cwdObj) this.cwd = cwdObj;
      } catch (_) {}

      this.ready = true;

      if (this.pendingFiles.length > 0) {
        const queuedFiles = this.pendingFiles;
        this.pendingFiles = [];
        for (const item of queuedFiles) {
          await this.writeFile(item.name, item.data, { refresh: false });
        }
      }

      this.onStatus('ready', 'Ready');
      await this.onReady?.();

      if (this.pendingCode) {
        const queued = this.pendingCode;
        this.pendingCode = null;
        await this.runCode(queued);
      }
    } catch (err) {
      this.onStatus('error', 'Engine Error');
      this.onOutput('WebR initialization failed: ' + (err?.message || err), 'error');
    }
  }

  async runCode(code, fromRepl = false) {
    const execLines = fromRepl ? null : getExecutableLines(code);
    if (!fromRepl && execLines.length === 0) {
      return;
    }
    if (!this.ready) {
      this.pendingCode = code;
      this.onOutput('WebR is still booting... Queued your execution and will run automatically once Ready.', 'muted');
      this.onToast?.('Queued until WebR is Ready');
      return;
    }
    if (this.running) {
      this.onToast?.('R is currently executing...');
      return;
    }

    this.running = true;
    this.pkgInstalledDuringRun = false;
    this.onStatus('running', 'Running...');
    const startTime = performance.now();

    if (fromRepl) {
      this.onOutput(`> ${code}`, 'prompt');
    } else {
      const preview = execLines[0].slice(0, 60);
      const hasMore = execLines[0].length > 60 || execLines.length > 1;
      this.onOutput(`> ${preview}${hasMore ? ' ...' : ''}`, 'muted');
    }

    let shelter = null;
    let hadError = false;
    try {
      shelter = await new this.webR.Shelter();
      const result = await shelter.captureR(code, {
        withAutoprint: true,
        captureStreams: true,
        captureConditions: false,
        captureGraphics: { width: 640, height: 420, bg: '#ffffff' },
      });

      const elapsed = Math.round(performance.now() - startTime);
      this.onExecTime?.(`Last run: ${elapsed} ms`);

      if (result.output && result.output.length > 0) {
        for (const out of formatOutputEntries(result.output)) {
          if (out.type === 'stdout' || out.type === 'stderr' || out.type === 'muted') {
            this.onOutput(out.data, out.type);
          }
        }
      }

      if (result.images && result.images.length > 0) {
        this.onPlot?.(result.images);
      }
    } catch (err) {
      hadError = true;
      const elapsed = Math.round(performance.now() - startTime);
      this.onExecTime?.(`Last run: ${elapsed} ms (error)`);
      const errMsg = err?.message || String(err);
      this.onOutput('Error: ' + errMsg, 'error');
      const hint = getMissingFunctionHint(errMsg);
      if (hint) this.onOutput(hint, 'muted');
    } finally {
      if (shelter) {
        try { await shelter.purge(); } catch (_) {}
      }
      this.onPkgProgress?.({ event: 'run-end', error: hadError });
      this.running = false;
      this.onStatus('ready', 'Ready');
      await this.refreshEnvironment();
      await this.refreshFiles();
      if (this.pkgInstalledDuringRun) {
        this.pkgInstalledDuringRun = false;
        await this.onPackagesChanged?.();
      }
    }
  }

  async installPackage(pkgName, onPkgStatus) {
    if (!this.ready || this.running) {
      this.onToast?.('WebR is busy or still booting.');
      return false;
    }
    const clean = pkgName.trim();
    if (!clean) return false;

    this.running = true;
    this.pkgInstalledDuringRun = false;
    this.onStatus('running', `Installing ${clean}...`);
    onPkgStatus?.('loading', `Installing "${clean}" from WebR CRAN...`);

    let hadError = false;
    try {
      const escaped = clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      await this.webR.evalRVoid(
        `if (exists(".webr_ide_install", envir = as.environment("webr_shims"), inherits = FALSE)) {
          get(".webr_ide_install", envir = as.environment("webr_shims"))("${escaped}")
        } else {
          webr::install("${escaped}")
        }`
      );
      onPkgStatus?.('success', `Successfully installed "${clean}". Load it with library(${clean}).`);
      this.onToast?.(`Installed ${clean}`, 'success');
      return true;
    } catch (err) {
      hadError = true;
      onPkgStatus?.('error', `Failed to install "${clean}": ${err?.message || err}`);
      this.onToast?.(`Failed to install ${clean}`, 'error');
      return false;
    } finally {
      this.onPkgProgress?.({ event: 'run-end', error: hadError });
      this.running = false;
      this.onStatus('ready', 'Ready');
    }
  }

  async getInstalledPackages() {
    if (!this.ready) return null;
    try {
      const res = await this.webR.evalR('sort(rownames(installed.packages()))');
      return await res.toArray();
    } catch (_) {
      return null;
    }
  }

  async refreshEnvironment() {
    if (!this.ready) return;
    let shelter = null;
    try {
      shelter = await new this.webR.Shelter();
      const rCode = `
        (function() {
          objs <- ls(envir = .GlobalEnv)
          if (length(objs) == 0) return(list(names = character(0), classes = character(0), details = character(0)))
          classes <- sapply(objs, function(x) paste(class(get(x, envir = .GlobalEnv)), collapse = ", "))
          details <- sapply(objs, function(x) {
            val <- get(x, envir = .GlobalEnv)
            d <- dim(val)
            if (!is.null(d)) {
              paste0(d[1], " obs. of ", d[2], " vars")
            } else if (is.atomic(val) && length(val) <= 6) {
              paste(capture.output(cat(val)), collapse = " ")
            } else {
              paste0("length ", length(val))
            }
          })
          list(names = objs, classes = unname(classes), details = unname(details))
        })()
      `;
      const res = await shelter.evalR(rCode);
      const js = await res.toJs();

      const names = js.values?.[0]?.values || [];
      const classes = js.values?.[1]?.values || [];
      const details = js.values?.[2]?.values || [];
      this.onEnvUpdate?.({ names, classes, details });
    } catch (_) {
      // ignore transient errors
    } finally {
      if (shelter) {
        try { await shelter.purge(); } catch (_) {}
      }
    }
  }

  async clearEnvironment() {
    if (!this.ready || this.running) return;
    try {
      await this.webR.evalRVoid('rm(list = ls(envir = .GlobalEnv), envir = .GlobalEnv)');
      await this.refreshEnvironment();
      this.onToast?.('Global environment cleared');
    } catch (_) {
      this.onToast?.('Could not clear environment', 'error');
    }
  }

  resolvePath(filename) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    const base = this.cwd.endsWith('/') ? this.cwd.slice(0, -1) : this.cwd;
    return `${base}/${cleanName}`;
  }

  async writeFile(filename, data, { refresh = true } = {}) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    if (!cleanName) return false;

    const bytes =
      data instanceof Uint8Array
        ? data
        : new TextEncoder().encode(typeof data === 'string' ? data : String(data ?? ''));

    if (!this.ready) {
      const existingIdx = this.pendingFiles.findIndex((f) => f.name === cleanName);
      if (existingIdx >= 0) this.pendingFiles[existingIdx].data = bytes;
      else this.pendingFiles.push({ name: cleanName, data: bytes });
      this.onFilesUpdate?.({
        cwd: this.cwd,
        files: this.pendingFiles.map((f) => ({ name: f.name, size: f.data.byteLength, isDir: false })),
      });
      return true;
    }

    try {
      await this.webR.FS.writeFile(this.resolvePath(cleanName), bytes);
      if (refresh && !this.running) {
        await this.refreshFiles();
      }
      return true;
    } catch (err) {
      this.onToast?.(`Failed to write ${cleanName}: ${err?.message || err}`, 'error');
      return false;
    }
  }

  async readFile(filename) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    if (!this.ready) {
      const pending = this.pendingFiles.find((f) => f.name === cleanName);
      return pending ? pending.data : null;
    }
    return await this.webR.FS.readFile(this.resolvePath(cleanName));
  }

  async readTextFile(filename) {
    const bytes = await this.readFile(filename);
    if (!bytes) return '';
    return new TextDecoder('utf-8').decode(bytes);
  }

  async deleteFile(filename) {
    const cleanName = String(filename || '').split(/[\\/]/).pop();
    if (!this.ready) {
      this.pendingFiles = this.pendingFiles.filter((f) => f.name !== cleanName);
      this.onFilesUpdate?.({
        cwd: this.cwd,
        files: this.pendingFiles.map((f) => ({ name: f.name, size: f.data.byteLength, isDir: false })),
      });
      return true;
    }
    try {
      await this.webR.FS.unlink(this.resolvePath(cleanName));
      if (!this.running) await this.refreshFiles();
      return true;
    } catch (err) {
      this.onToast?.(`Could not delete ${cleanName}: ${err?.message || err}`, 'error');
      return false;
    }
  }

  async refreshFiles() {
    if (!this.ready) return;
    let shelter = null;
    try {
      shelter = await new this.webR.Shelter();
      const rCode = `
        (function() {
          cwd <- getwd()
          items <- sort(list.files(cwd, all.files = FALSE))
          if (length(items) == 0) {
            return(list(cwd = cwd, names = character(0), sizes = numeric(0), isDir = logical(0)))
          }
          info <- file.info(file.path(cwd, items))
          list(
            cwd = cwd,
            names = items,
            sizes = as.numeric(ifelse(is.na(info$size), 0, info$size)),
            isDir = as.logical(ifelse(is.na(info$isdir), FALSE, info$isdir))
          )
        })()
      `;
      const res = await shelter.evalR(rCode);
      const js = await res.toJs();

      const cwd = js.values?.[0]?.values?.[0] || this.cwd;
      const names = js.values?.[1]?.values || [];
      const sizes = js.values?.[2]?.values || [];
      const isDir = js.values?.[3]?.values || [];
      this.cwd = cwd;

      const files = names
        .map((name, idx) => ({
          name,
          size: Number(sizes[idx] || 0),
          isDir: Boolean(isDir[idx]),
        }))
        .filter((f) => !f.isDir && !/\.profraw$/i.test(f.name));

      this.onFilesUpdate?.({ cwd, files });
    } catch (_) {
      // ignore transient errors
    } finally {
      if (shelter) {
        try { await shelter.purge(); } catch (_) {}
      }
    }
  }
}
