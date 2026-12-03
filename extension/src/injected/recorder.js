/**
 * BugSnap Local — MAIN-world Live Diagnostics Recorder
 *
 * Injected on-demand into the active tab ONLY when the user explicitly clicks
 * "Record Logs & Steps". Idempotent: safe to inject multiple times.
 *
 * Captures in a bounded in-memory ring buffer (zero network exfiltration):
 * - console.error / console.warn / console.info / console.log
 * - Uncaught window errors & unhandled Promise rejections
 * - fetch() & XMLHttpRequest status, duration, and 4xx/5xx error snippets
 * - Privacy-safe user interaction breadcrumbs (clicks, form submits, SPA navigation)
 *   Never captures password inputs, hidden fields, or form field values.
 */
(() => {
  const GLOBAL_KEY = '__BUGSNAP_LOCAL_RECORDER__';
  if (window[GLOBAL_KEY]?.installed) {
    window[GLOBAL_KEY].active = true;
    return;
  }

  const MAX_CONSOLE = 120;
  const MAX_NETWORK = 120;
  const MAX_BREADCRUMBS = 30;
  const MAX_SNIPPET_LEN = 320;

  const state = {
    installed: true,
    active: true,
    startedAt: new Date().toISOString(),
    consoleLogs: [],
    networkLogs: [],
    breadcrumbs: [],
  };

  function pushBounded(arr, item, max) {
    if (!state.active) return;
    arr.push(item);
    if (arr.length > max) {
      arr.splice(0, arr.length - max);
    }
  }

  function safeSerializeArg(arg) {
    if (arg === null) return 'null';
    if (arg === undefined) return 'undefined';
    if (typeof arg === 'string') return arg.slice(0, 600);
    if (typeof arg === 'number' || typeof arg === 'boolean') return String(arg);
    if (arg instanceof Error) {
      return `${arg.name}: ${arg.message}${arg.stack ? `\n${arg.stack.slice(0, 800)}` : ''}`;
    }
    try {
      const seen = new WeakSet();
      const json = JSON.stringify(arg, (_k, val) => {
        if (typeof val === 'object' && val !== null) {
          if (seen.has(val)) return '[Circular]';
          seen.add(val);
        }
        return val;
      });
      return typeof json === 'string' ? json.slice(0, 600) : String(arg);
    } catch {
      return Object.prototype.toString.call(arg);
    }
  }

  function recordConsole(level, args, stack = '') {
    const message = Array.from(args).map(safeSerializeArg).join(' ').slice(0, 1200);
    pushBounded(
      state.consoleLogs,
      {
        level,
        message,
        stack: stack ? String(stack).slice(0, 1200) : '',
        timestamp: new Date().toISOString(),
      },
      MAX_CONSOLE
    );
  }

  // 1. Hook console methods non-destructively
  const origConsole = {
    error: console.error.bind(console),
    warn: console.warn.bind(console),
    info: console.info.bind(console),
    log: console.log.bind(console),
  };

  for (const level of ['error', 'warn', 'info', 'log']) {
    console[level] = (...args) => {
      try {
        let stack = '';
        if (level === 'error') {
          const errObj = args.find((a) => a instanceof Error);
          stack = errObj?.stack || '';
        }
        recordConsole(level, args, stack);
      } catch {
        // Never break host page logging
      }
      return origConsole[level](...args);
    };
  }

  // 2. Uncaught JS exceptions & unhandled rejections
  window.addEventListener(
    'error',
    (event) => {
      try {
        const loc = event.filename
          ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}`
          : '';
        const msg = event.message || (event.error && event.error.message) || 'Uncaught Error';
        const stack = event.error?.stack || loc;
        recordConsole('error', [`[Uncaught] ${msg}`], stack);
      } catch {
        // ignore
      }
    },
    true
  );

  window.addEventListener('unhandledrejection', (event) => {
    try {
      const reason = event.reason;
      const msg = reason instanceof Error ? `${reason.name}: ${reason.message}` : safeSerializeArg(reason);
      const stack = reason instanceof Error && reason.stack ? reason.stack : '';
      recordConsole('error', [`[UnhandledRejection] ${msg}`], stack);
    } catch {
      // ignore
    }
  });

  // 3. Hook window.fetch
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function bugsnapFetch(input, init) {
      const start = performance.now();
      const method = (
        init?.method ||
        (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
      ).toUpperCase();
      const url =
        typeof input === 'string'
          ? input
          : input && typeof input.url === 'string'
            ? input.url
            : String(input);

      try {
        const response = await origFetch.apply(this, arguments);
        const durationMs = Math.round(performance.now() - start);
        const entry = {
          source: 'fetch',
          method,
          url,
          status: response.status,
          statusText: response.statusText || '',
          ok: response.ok,
          durationMs,
          error: response.ok ? '' : `HTTP ${response.status} ${response.statusText || ''}`.trim(),
          responseSnippet: '',
          timestamp: new Date().toISOString(),
        };

        // Read short error snippet on failed JSON/text responses without consuming caller stream
        if (!response.ok && response.status >= 400) {
          try {
            const contentType = response.headers?.get('content-type') || '';
            if (contentType.includes('json') || contentType.includes('text')) {
              const cloned = response.clone();
              const text = await cloned.text();
              entry.responseSnippet = text.slice(0, MAX_SNIPPET_LEN);
            }
          } catch {
            // Opaque/CORS response cannot be read; ignore safely
          }
        }

        pushBounded(state.networkLogs, entry, MAX_NETWORK);
        return response;
      } catch (err) {
        const durationMs = Math.round(performance.now() - start);
        pushBounded(
          state.networkLogs,
          {
            source: 'fetch',
            method,
            url,
            status: 0,
            statusText: 'NETWORK_ERROR',
            ok: false,
            durationMs,
            error: err?.message || 'Failed to fetch',
            responseSnippet: '',
            timestamp: new Date().toISOString(),
          },
          MAX_NETWORK
        );
        throw err;
      }
    };
  }

  // 4. Hook XMLHttpRequest
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function bugsnapXhrOpen(method, url) {
    this.__bugsnapMeta = {
      method: String(method || 'GET').toUpperCase(),
      url: String(url || ''),
    };
    return origXhrOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function bugsnapXhrSend() {
    const start = performance.now();
    const meta = this.__bugsnapMeta || { method: 'GET', url: '' };

    const finalize = (failedEvent) => {
      try {
        const durationMs = Math.round(performance.now() - start);
        const status = this.status || 0;
        const ok = status >= 200 && status < 400;
        let snippet = '';
        if (!ok && (!this.responseType || this.responseType === 'text')) {
          try {
            snippet = String(this.responseText || '').slice(0, MAX_SNIPPET_LEN);
          } catch {
            snippet = '';
          }
        }
        pushBounded(
          state.networkLogs,
          {
            source: 'xhr',
            method: meta.method,
            url: this.responseURL || meta.url,
            status,
            statusText: this.statusText || (failedEvent ? 'XHR_ERROR' : ''),
            ok,
            durationMs,
            error: ok
              ? ''
              : failedEvent
                ? `Network error (${failedEvent})`
                : `HTTP ${status} ${this.statusText || ''}`.trim(),
            responseSnippet: snippet,
            timestamp: new Date().toISOString(),
          },
          MAX_NETWORK
        );
      } catch {
        // ignore
      }
    };

    this.addEventListener('load', () => finalize(''), { once: true });
    this.addEventListener('error', () => finalize('error'), { once: true });
    this.addEventListener('timeout', () => finalize('timeout'), { once: true });

    return origXhrSend.apply(this, arguments);
  };

  // 5. Privacy-safe interaction breadcrumbs (auto Steps to Reproduce)
  function describeElement(el) {
    if (!el || el.nodeType !== 1) return '';
    const tag = el.tagName.toLowerCase();
    // Never inspect password or sensitive inputs
    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      if (type === 'password' || type === 'hidden') {
        return `input[type="${type}"]`;
      }
    }
    const interactive =
      el.closest('button, a, [role="button"], input, select, textarea, summary, label') || el;
    const iTag = interactive.tagName.toLowerCase();
    const aria = interactive.getAttribute('aria-label') || interactive.getAttribute('title') || '';
    const testId =
      interactive.getAttribute('data-testid') ||
      interactive.getAttribute('data-cy') ||
      interactive.getAttribute('name') ||
      '';
    const id = interactive.id ? `#${interactive.id}` : '';
    const rawText =
      iTag === 'input' || iTag === 'textarea'
        ? interactive.getAttribute('placeholder') || ''
        : (interactive.innerText || interactive.textContent || '').replace(/\s+/g, ' ').trim();
    const label = (aria || rawText).slice(0, 48);

    const parts = [iTag];
    if (label) parts.push(`"${label}"`);
    if (id) parts.push(`(${id})`);
    else if (testId) parts.push(`([${testId}])`);
    return parts.join(' ');
  }

  document.addEventListener(
    'click',
    (event) => {
      try {
        const targetDesc = describeElement(event.target);
        if (!targetDesc) return;
        pushBounded(
          state.breadcrumbs,
          {
            type: 'click',
            description: `Clicked ${targetDesc}`,
            url: window.location.pathname + window.location.hash,
            timestamp: new Date().toISOString(),
          },
          MAX_BREADCRUMBS
        );
      } catch {
        // ignore
      }
    },
    { capture: true, passive: true }
  );

  document.addEventListener(
    'submit',
    (event) => {
      try {
        const form = event.target;
        const desc = form?.id ? `form #${form.id}` : form?.getAttribute?.('name') || 'form';
        pushBounded(
          state.breadcrumbs,
          {
            type: 'submit',
            description: `Submitted ${desc}`,
            url: window.location.pathname + window.location.hash,
            timestamp: new Date().toISOString(),
          },
          MAX_BREADCRUMBS
        );
      } catch {
        // ignore
      }
    },
    { capture: true, passive: true }
  );

  function recordNavigation(kind) {
    pushBounded(
      state.breadcrumbs,
      {
        type: 'navigation',
        description: `Navigated (${kind}) to ${window.location.pathname}${window.location.hash}`,
        url: window.location.href,
        timestamp: new Date().toISOString(),
      },
      MAX_BREADCRUMBS
    );
  }

  const origPushState = history.pushState;
  history.pushState = function bugsnapPushState() {
    const res = origPushState.apply(this, arguments);
    try {
      recordNavigation('pushState');
    } catch {
      // ignore
    }
    return res;
  };

  window.addEventListener('popstate', () => recordNavigation('popstate'), { passive: true });
  window.addEventListener('hashchange', () => recordNavigation('hashchange'), { passive: true });

  state.stop = () => {
    state.active = false;
  };
  state.clear = () => {
    state.consoleLogs = [];
    state.networkLogs = [];
    state.breadcrumbs = [];
  };

  window[GLOBAL_KEY] = state;
})();
