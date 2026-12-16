/**
 * server.js — سيرفر محلي صغير: بيخدم واجهة التطبيق + API + بث أحداث حي (SSE).
 * بيربط على 127.0.0.1 افتراضيًا (جهازك بس). مفيش أي اتصال خارجي.
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { Runner, STATUS } from './engine/queue.js';
import { checkKeyword } from './engine/reader.js';
import { Store, DEFAULT_CONFIG } from './engine/store.js';
import { openBrowser } from './engine/browser.js';
import { toCsv, toTsvTwoCols } from './engine/exporter.js';
import { BUSTER_STORE_URL } from './engine/captcha.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_DIR = path.resolve(__dirname, '..', 'ui');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req, limit = 3 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('body-too-large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) { return resolve({}); }
      try { resolve(JSON.parse(raw)); } catch (err) { reject(new Error('bad-json')); }
    });
    req.on('error', reject);
  });
}

export class DesktopApp {
  constructor(opts = {}) {
    this.store = opts.store || new Store().init();
    this.host = opts.host || '127.0.0.1';
    this.port = Number(opts.port) || 0;
    this.uiDir = opts.uiDir || UI_DIR;
    this.browserOpts = opts.browserOpts || {};
    this.logger = opts.log || (() => {});
    this.session = null;
    this.runner = null;
    this.sseClients = new Set();
    this.server = null;
    this.url = '';
    this.oneShot = null;
    this._browserInfo = null;
    this.onNotify = opts.onNotify || null;
  }

  /* ------------------------- المتصفح ------------------------- */

  async ensureSession() {
    if (this.session && this.session.alive) { return this.session; }
    const cfg = this.store.config;
    const { session, info } = await openBrowser({
      browserPath: cfg.browserPath || this.browserOpts.browserPath,
      profileDir: this.browserOpts.profileDir,
      windowSize: cfg.windowSize,
      cdpWsUrl: this.browserOpts.cdpWsUrl,
      log: (t) => this.logger(t)
    });
    this.session = session;
    this._browserInfo = { connected: true, reused: !!info.reused, product: (session.version && session.version.product) || '' };
    this.logger('✅ المتصفح جاهز: ' + (this._browserInfo.product || 'Chrome'));
    this.broadcast({ type: 'browser', data: this._browserInfo });
    return session;
  }

  async closeSession() {
    if (this.runner && this.runner.status !== STATUS.IDLE && this.runner.status !== STATUS.DONE) {
      this.runner.stop();
    }
    if (this.session) {
      try { await this.session.close(); } catch (_) { /* تجاهل */ }
      this.session = null;
      this._browserInfo = { connected: false };
      this.broadcast({ type: 'browser', data: this._browserInfo });
    }
  }

  browserState() {
    return this._browserInfo || { connected: !!(this.session && this.session.alive), reused: false, product: '' };
  }

  /* ------------------------- المحرك ------------------------- */

  _makeRunner() {
    const runner = new Runner({
      store: this.store,
      cfg: this.store.config,
      pageFactory: async () => {
        const session = await this.ensureSession();
        return session.newPage('about:blank', { newWindow: true });
      }
    });
    runner.on('log', (e) => this.broadcast({ type: 'log', data: e }));
    runner.on('state', (s) => this.broadcast({ type: 'state', data: s }));
    runner.on('phase', (p) => this.broadcast({ type: 'phase', data: p }));
    runner.on('keyword:start', (d) => this.broadcast({ type: 'keyword:start', data: d }));
    runner.on('keyword:done', (d) => this.broadcast({ type: 'keyword:done', data: { index: d.index, total: d.total, result: d.result } }));
    runner.on('progress', (d) => this.broadcast({ type: 'progress', data: d }));
    runner.on('human-needed', (d) => this.broadcast({ type: 'human-needed', data: d }));
    runner.on('notify', (d) => { if (typeof this.onNotify === 'function') { this.onNotify(d); } });
    runner.on('run:end', (s) => this.broadcast({ type: 'run:end', data: s }));
    return runner;
  }

  getRunner() {
    if (!this.runner) { this.runner = this._makeRunner(); }
    return this.runner;
  }

  async startRun(keywords) {
    const list = Array.isArray(keywords) && keywords.length
      ? this.store.setKeywords(keywords)
      : this.store.keywords;
    if (!list.length) {
      return { ok: false, error: 'مفيش كلمات مفتاحية' };
    }
    if (!this.store.config.storeDomain && this.store.config.matchMode === 'domain') {
      return { ok: false, error: 'اكتب دومين موقعك الأول (أو غيّر نمط المطابقة للاسم)' };
    }
    const runner = this.getRunner();
    if (runner.status === STATUS.RUNNING || runner.status === STATUS.HUMAN) {
      return { ok: false, error: 'فيه فحص شغّال بالفعل' };
    }
    // تشغيل المتصفح قبل بدء الطابور عشان أول مهلة ما تضيعش في التشغيل
    try { await this.ensureSession(); } catch (err) {
      return { ok: false, error: 'المتصفح مش جاهز: ' + err.message };
    }
    const snap = await runner.start(list);
    return { ok: true, snapshot: snap };
  }

  async checkOne(keyword) {
    const text = String(keyword || '').trim();
    if (!text) { return { ok: false, error: 'اكتب كلمة' }; }
    const runner = this.getRunner();
    if (runner.status === STATUS.RUNNING || runner.status === STATUS.HUMAN) {
      return { ok: false, error: 'فيه فحص شغّال بالفعل' };
    }
    if (this.oneShot) { return { ok: false, error: 'فحص فردي شغّال بالفعل' }; }
    this.oneShot = (async () => {
      try {
        const session = await this.ensureSession();
        const page = await session.newPage('about:blank', { newWindow: true });
        const res = await checkKeyword(page, text, this.store.config, {
          log: (t) => this.broadcast({ type: 'log', data: { at: Date.now(), level: 'info', text: '   ' + t } }),
          onPhase: (p) => this.broadcast({ type: 'phase', data: { phase: p } })
        });
        this.broadcast({ type: 'oneshot', data: res });
        if (res.kind === 'ok') {
          const run = this.store.currentRun;
          if (run) { this.store.addResult(run.id, res); }
        }
        return res;
      } finally {
        this.oneShot = null;
      }
    })();
    const res = await this.oneShot;
    return { ok: res && res.kind === 'ok', result: res };
  }

  /* ------------------------- SSE ------------------------- */

  broadcast(payload) {
    const line = 'data: ' + JSON.stringify(payload) + '\n\n';
    for (const res of Array.from(this.sseClients)) {
      try { res.write(line); } catch (_) { this.sseClients.delete(res); }
    }
  }

  sse(req, res) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no'
    });
    res.write('retry: 2000\n\n');
    res.write('data: ' + JSON.stringify({ type: 'hello', data: { at: Date.now() } }) + '\n\n');
    this.sseClients.add(res);
    const ping = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (_) { /* تجاهل */ }
    }, 20000);
    req.on('close', () => {
      clearInterval(ping);
      this.sseClients.delete(res);
    });
  }

  /* ------------------------- API ------------------------- */

  statePayload() {
    const runner = this.runner;
    const run = this.store.currentRun;
    const results = runner ? runner.results : (run ? run.results : []);
    return {
      ok: true,
      config: this.store.config,
      keywords: this.store.keywords,
      // بعد إعادة فتح التطبيق: نعرض آخر تشغيل محفوظ بدل جدول فاضي
      snapshot: runner ? runner.snapshot() : {
        status: run && run.results.length ? STATUS.DONE : STATUS.IDLE,
        phase: '',
        index: run && run.results.length ? run.results.length - 1 : -1,
        total: run ? run.results.length : 0,
        current: '',
        results: run ? run.results.slice() : [],
        startedAt: run ? run.startedAt : 0,
        finishedAt: run ? run.finishedAt : 0,
        elapsedMs: run && run.startedAt ? ((run.finishedAt || Date.now()) - run.startedAt) : 0,
        message: run && run.results.length ? 'آخر تشغيل محفوظ' : ''
      },
      summary: Store.summarize(results),
      runs: this.store.runs.slice(0, 20).map((r) => ({
        id: r.id, startedAt: r.startedAt, finishedAt: r.finishedAt,
        count: r.results.length, summary: Store.summarize(r.results)
      })),
      browser: this.browserState(),
      version: '1.0.1'
    };
  }

  async handleApi(req, res, urlPath) {
    const cfg = this.store.config;
    try {
      if (req.method === 'GET' && urlPath === '/api/state') {
        return json(res, 200, this.statePayload());
      }

      if (req.method === 'POST' && urlPath === '/api/config') {
        const body = await readBody(req);
        const patch = {};
        for (const k of Object.keys(DEFAULT_CONFIG)) {
          if (Object.prototype.hasOwnProperty.call(body, k)) { patch[k] = body[k]; }
        }
        // تحويل الأرقام القادمة كنصوص من الفورم
        for (const k of ['depth', 'delayMs', 'delayJitter', 'maxRetries', 'captchaWaitMs']) {
          if (patch[k] !== undefined) { patch[k] = Number(patch[k]); }
        }
        const saved = this.store.updateConfig(patch);
        if (this.runner) { this.runner.cfg = saved; }
        this.broadcast({ type: 'config', data: saved });
        return json(res, 200, { ok: true, config: saved });
      }

      if (req.method === 'POST' && urlPath === '/api/keywords') {
        const body = await readBody(req);
        const list = Array.isArray(body.keywords) ? body.keywords : [];
        const saved = this.store.setKeywords(list);
        this.broadcast({ type: 'keywords', data: saved });
        return json(res, 200, { ok: true, keywords: saved });
      }

      if (req.method === 'POST' && urlPath === '/api/run/start') {
        const body = await readBody(req);
        const out = await this.startRun(body.keywords);
        return json(res, out.ok ? 200 : 400, out);
      }

      if (req.method === 'POST' && urlPath === '/api/run/pause') {
        return json(res, 200, { ok: true, snapshot: this.getRunner().pause() });
      }
      if (req.method === 'POST' && urlPath === '/api/run/resume') {
        return json(res, 200, { ok: true, snapshot: this.getRunner().resume() });
      }
      if (req.method === 'POST' && urlPath === '/api/run/stop') {
        return json(res, 200, { ok: true, snapshot: this.getRunner().stop() });
      }
      if (req.method === 'POST' && urlPath === '/api/run/solved') {
        return json(res, 200, { ok: true, snapshot: this.getRunner().humanSolved() });
      }

      if (req.method === 'POST' && urlPath === '/api/check-one') {
        const body = await readBody(req);
        const out = await this.checkOne(body.keyword);
        return json(res, out.ok ? 200 : 400, out);
      }

      if (req.method === 'POST' && urlPath === '/api/buster/open') {
        // بنفتح صفحة Buster في بروفايل التتبع نفسه — يثبتها مرة واحدة وتفضل
        try {
          const session = await this.ensureSession();
          await session.newPage(BUSTER_STORE_URL, { newWindow: true });
          return json(res, 200, { ok: true, url: BUSTER_STORE_URL });
        } catch (err) {
          return json(res, 400, { ok: false, error: err.message });
        }
      }

      if (req.method === 'POST' && urlPath === '/api/browser/open') {
        try { await this.ensureSession(); return json(res, 200, { ok: true, browser: this.browserState() }); }
        catch (err) { return json(res, 400, { ok: false, error: err.message }); }
      }
      if (req.method === 'POST' && urlPath === '/api/browser/close') {
        await this.closeSession();
        return json(res, 200, { ok: true });
      }

      if (req.method === 'GET' && urlPath.startsWith('/api/history')) {
        const u = new URL(req.url, 'http://x');
        const kw = u.searchParams.get('keyword') || '';
        return json(res, 200, { ok: true, history: this.store.historyOf(kw) });
      }

      if (req.method === 'GET' && urlPath === '/api/export/csv') {
        const run = this.store.currentRun;
        const results = this.runner && this.runner.results.length ? this.runner.results : (run ? run.results : []);
        const csv = toCsv(results);
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="rank-tracker.csv"'
        });
        return res.end(csv);
      }

      if (req.method === 'GET' && urlPath === '/api/export/tsv') {
        const run = this.store.currentRun;
        const results = this.runner && this.runner.results.length ? this.runner.results : (run ? run.results : []);
        return json(res, 200, { ok: true, tsv: toTsvTwoCols(results) });
      }

      if (req.method === 'GET' && urlPath === '/api/runs') {
        return json(res, 200, { ok: true, runs: this.store.runs.slice(0, 20) });
      }

      return json(res, 404, { ok: false, error: 'مسار غير معروف' });
    } catch (err) {
      return json(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    }
  }

  /* ------------------------- HTTP ------------------------- */

  handle(req, res) {
    let urlPath = '/';
    try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (_) { urlPath = '/'; }

    if (urlPath === '/events') { return this.sse(req, res); }
    if (urlPath.startsWith('/api/')) { return this.handleApi(req, res, urlPath); }

    // ملفات ثابتة من مجلد ui فقط
    let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const full = path.resolve(this.uiDir, rel);
    if (!full.startsWith(this.uiDir)) { res.writeHead(403); return res.end('forbidden'); }
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        return res.end('مش موجود');
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, {
        'content-type': MIME[ext] || 'application/octet-stream',
        'cache-control': ext === '.html' ? 'no-store' : 'max-age=300'
      });
      fs.createReadStream(full).pipe(res);
    });
  }

  listen() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.handle(req, res));
      this.server.on('error', reject);
      this.server.listen(this.port, this.host, () => {
        const addr = this.server.address();
        this.port = addr.port;
        const h = this.host === '0.0.0.0' ? '127.0.0.1' : this.host;
        this.url = `http://${h}:${this.port}/`;
        resolve({ url: this.url, port: this.port });
      });
    });
  }

  async dispose() {
    try { if (this.runner) { this.runner.stop(); } } catch (_) { /* تجاهل */ }
    for (const r of Array.from(this.sseClients)) { try { r.end(); } catch (_) { /* تجاهل */ } }
    this.sseClients.clear();
    try { if (this.server) { await new Promise((r) => this.server.close(r)); } } catch (_) { /* تجاهل */ }
  }
}
