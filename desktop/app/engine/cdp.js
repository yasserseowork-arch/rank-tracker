/**
 * cdp.js — عميل Chrome DevTools Protocol صغير (صفر اعتماديات)
 * بيستخدم WebSocket المدمج في Node 20+ — مفيش npm packages.
 */

export class CdpError extends Error {
  constructor(message, code, data) {
    super(message);
    this.name = 'CdpError';
    this.code = code;
    this.data = data;
  }
}

export class Cdp {
  constructor(ws) {
    this.ws = ws;
    this._id = 0;
    this._pending = new Map();
    this._listeners = new Map();
    this._closed = false;
    ws.addEventListener('message', (ev) => this._onMessage(ev));
    ws.addEventListener('close', () => this._onClose());
    ws.addEventListener('error', () => this._onClose());
  }

  /** اتصال بعنوان webSocketDebuggerUrl */
  static connect(wsUrl, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const WS = globalThis.WebSocket;
      if (!WS) { reject(new CdpError('WebSocket غير متاح — محتاج Node 20 أو أحدث', 'no-ws')); return; }
      let ws;
      try { ws = new WS(wsUrl); } catch (err) { reject(new CdpError('فشل إنشاء الاتصال: ' + err.message, 'ws-create')); return; }
      const timer = setTimeout(() => {
        try { ws.close(); } catch (_) { /* تجاهل */ }
        reject(new CdpError('انتهت مهلة الاتصال بالمتصفح', 'ws-timeout'));
      }, timeoutMs);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new Cdp(ws));
      }, { once: true });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new CdpError('المتصفح رفض الاتصال (هل أقفل؟)', 'ws-refused'));
      }, { once: true });
    });
  }

  _onMessage(ev) {
    let msg;
    try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch (_) { return; }
    if (msg.id && this._pending.has(msg.id)) {
      const p = this._pending.get(msg.id);
      this._pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) { p.reject(new CdpError(msg.error.message || 'خطأ CDP', msg.error.code, msg.error.data)); }
      else { p.resolve(msg.result === undefined ? {} : msg.result); }
      return;
    }
    if (msg.method) {
      const set = this._listeners.get(msg.method);
      if (set) {
        for (const fn of Array.from(set)) {
          try { fn(msg.params || {}, msg.sessionId || null); } catch (_) { /* متطوّع */ }
        }
      }
    }
  }

  _onClose() {
    if (this._closed) { return; }
    this._closed = true;
    for (const [, p] of this._pending) {
      clearTimeout(p.timer);
      p.reject(new CdpError('الاتصال بالمتصفح اتقفل', 'ws-closed'));
    }
    this._pending.clear();
    const set = this._listeners.get('__close');
    if (set) { for (const fn of Array.from(set)) { try { fn(); } catch (_) { /* تجاهل */ } } }
  }

  get closed() { return this._closed; }

  on(method, fn) {
    if (!this._listeners.has(method)) { this._listeners.set(method, new Set()); }
    this._listeners.get(method).add(fn);
    return () => { const s = this._listeners.get(method); if (s) { s.delete(fn); } };
  }

  /** استنى حدث واحد (مع فلتر اختياري) */
  waitFor(method, opts = {}) {
    const timeoutMs = opts.timeoutMs === undefined ? 30000 : opts.timeoutMs;
    return new Promise((resolve, reject) => {
      let off;
      const timer = setTimeout(() => {
        if (off) { off(); }
        reject(new CdpError('انتهت مهلة انتظار ' + method, 'event-timeout'));
      }, timeoutMs);
      off = this.on(method, (params, sessionId) => {
        if (opts.sessionId && sessionId && sessionId !== opts.sessionId) { return; }
        if (opts.predicate && !opts.predicate(params, sessionId)) { return; }
        clearTimeout(timer);
        if (off) { off(); }
        resolve({ params, sessionId });
      });
    });
  }

  send(method, params = {}, sessionId = null, timeoutMs = 30000) {
    if (this._closed) { return Promise.reject(new CdpError('الاتصال بالمتصفح اتقفل', 'ws-closed')); }
    const id = ++this._id;
    const payload = { id, method, params };
    if (sessionId) { payload.sessionId = sessionId; }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pending.delete(id);
        reject(new CdpError('انتهت مهلة ' + method, 'cmd-timeout'));
      }, timeoutMs);
      this._pending.set(id, { resolve, reject, timer });
      try { this.ws.send(JSON.stringify(payload)); } catch (err) {
        clearTimeout(timer);
        this._pending.delete(id);
        reject(new CdpError('فشل الإرسال: ' + err.message, 'ws-send'));
      }
    });
  }

  close() {
    try { this.ws.close(); } catch (_) { /* تجاهل */ }
  }
}

/**
 * الاتصال بالمتصفح عبر HTTP: بيقرأ /json/version وبيرجّع عنوان الـWebSocket.
 * fetch مدمج في Node 18+.
 */
export async function fetchBrowserEndpoint(port, host = '127.0.0.1', timeoutMs = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`http://${host}:${port}/json/version`, { signal: ctrl.signal });
    if (!res.ok) { return null; }
    const json = await res.json();
    if (!json || !json.webSocketDebuggerUrl) { return null; }
    return { wsUrl: json.webSocketDebuggerUrl, browser: json.Browser || '', port };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
