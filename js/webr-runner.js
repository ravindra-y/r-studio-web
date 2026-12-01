const WEBR_CDN_URL = 'https://webr.r-wasm.org/latest/webr.mjs';

export class WebRRunner {
  constructor({ onStatus, onReady, onOutput, onPlot, onEnvUpdate, onExecTime, onToast }) {
    this.onStatus = onStatus;
    this.onReady = onReady;
    this.onOutput = onOutput;
    this.onPlot = onPlot;
    this.onEnvUpdate = onEnvUpdate;
    this.onExecTime = onExecTime;
    this.onToast = onToast;

    this.webR = null;
    this.ready = false;
    this.running = false;
    this.pendingCode = null;
  }

  async init() {
    try {
      this.onStatus('loading', 'Booting WebR...');
      const { WebR, ChannelType } = await import(WEBR_CDN_URL);

      this.webR = new WebR({ channelType: ChannelType.PostMessage });
      await this.webR.init();
      await this.webR.evalRVoid('webr::shim_install()');

      this.ready = true;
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
}
