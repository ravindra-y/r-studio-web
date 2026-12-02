const WEBR_CDN_URL = 'https://webr.r-wasm.org/latest/webr.mjs';

export class WebRRunner {
  constructor({ onStatus, onReady, onOutput, onPlot, onEnvUpdate, onFilesUpdate, onExecTime, onToast }) {
    this.onStatus = onStatus;
    this.onReady = onReady;
    this.onOutput = onOutput;
    this.onPlot = onPlot;
    this.onEnvUpdate = onEnvUpdate;
    this.onFilesUpdate = onFilesUpdate;
    this.onExecTime = onExecTime;
    this.onToast = onToast;

    this.webR = null;
    this.ready = false;
    this.running = false;
    this.pendingCode = null;
    this.pendingFiles = [];
    this.cwd = '/home/web_user';
  }

  async init() {
    try {
      this.onStatus('loading', 'Booting WebR...');
      const { WebR, ChannelType } = await import(WEBR_CDN_URL);

      this.webR = new WebR({ channelType: ChannelType.PostMessage });
      await this.webR.init();
      await this.webR.evalRVoid('webr::shim_install(); webr::canvas_install()');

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
    this.onStatus('running', 'Running...');
    const startTime = performance.now();

    if (fromRepl) {
      this.onOutput(`> ${code}`, 'prompt');
    } else {
      const preview = code.split('\n')[0].slice(0, 60);
      this.onOutput(`> ${preview}${code.includes('\n') ? ' ...' : ''}`, 'muted');
    }

    let shelter = null;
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
        for (const out of result.output) {
          if (out.type === 'stdout') this.onOutput(out.data, 'stdout');
          else if (out.type === 'stderr') this.onOutput(out.data, 'stderr');
        }
      }

      if (result.images && result.images.length > 0) {
        this.onPlot?.(result.images);
      }
    } catch (err) {
      const elapsed = Math.round(performance.now() - startTime);
      this.onExecTime?.(`Last run: ${elapsed} ms (error)`);
      this.onOutput('Error: ' + (err?.message || String(err)), 'error');
    } finally {
      if (shelter) {
        try { await shelter.purge(); } catch (_) {}
      }
      this.running = false;
      this.onStatus('ready', 'Ready');
      await this.refreshEnvironment();
      await this.refreshFiles();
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
    this.onStatus('running', `Installing ${clean}...`);
    onPkgStatus?.('loading', `Installing "${clean}" from WebR CRAN...`);

    try {
      await this.webR.installPackages([clean]);
      onPkgStatus?.('success', `Successfully installed "${clean}".`);
      this.onToast?.(`Installed ${clean}`, 'success');
      return true;
    } catch (err) {
      onPkgStatus?.('error', `Failed to install "${clean}": ${err?.message || err}`);
      this.onToast?.(`Failed to install ${clean}`, 'error');
      return false;
    } finally {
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
