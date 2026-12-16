/**
 * queue.js — محرّك التشغيل: الطابور، الإيقاع البشري، الكابتشا، الإعادة، التسجيل.
 *
 * قواعد ثابتة (وراثة من الإضافة — مبنية على أخطاء ميدانية):
 *  • مفيش كلمة بتتساب: أي كلمة تتعرض لكابتشا/خطأ بتتعاد لنفسها، مش بتتأجّل.
 *  • الكابتشا بتتحل قدام عينك في نافذة المتصفح (Buster أو يدوي) والمحرك بيستنى
 *    ويصفّر — مش بيحاول يتحايل على جوجل.
 *  • مفيش تسريع عشوائي: مهلة بين الكلمات + تذبذب، ومهلة أطول لما الكابتشا تكتر.
 *  • كل نتيجة بتتسجل لحظة ما تخلص (لو التطبيق قفل، اللي اتقرا محفوظ).
 */

import { EventEmitter } from 'node:events';
import { checkKeyword } from './reader.js';
import { autoSolveCaptcha } from './captcha.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const STATUS = {
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  HUMAN: 'waiting-human',
  STOPPED: 'stopped',
  DONE: 'done'
};

function jitter(base, ratio) {
  const r = Math.max(0, Math.min(0.9, Number(ratio) || 0));
  const delta = base * r;
  return Math.max(200, Math.round(base - delta + Math.random() * delta * 2));
}

export class Runner extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.store = opts.store || null;
    this.session = opts.session || null;
    this.pageFactory = opts.pageFactory || (() => this.session.newPage('about:blank'));
    this.cfg = Object.assign({}, opts.cfg || {});
    this.page = opts.page || null;
    this.keywords = [];
    this.results = [];
    this.index = -1;
    this.status = STATUS.IDLE;
    this.phase = '';
    this.runId = null;
    this.startedAt = 0;
    this.finishedAt = 0;
    this.message = '';
    this._stopped = false;
    this._paused = false;
    this._humanSolved = false;
    this._pauseResolve = null;
    this._loopPromise = null;
    this._captchaCount = 0;
  }

  snapshot() {
    const cur = this.index >= 0 && this.index < this.keywords.length ? this.keywords[this.index] : null;
    return {
      status: this.status,
      phase: this.phase,
      message: this.message,
      runId: this.runId,
      index: this.index,
      total: this.keywords.length,
      current: cur ? cur.text : '',
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      elapsedMs: this.startedAt ? (this.finishedAt || Date.now()) - this.startedAt : 0,
      captchas: this._captchaCount,
      results: this.results.slice(),
      keywords: this.keywords.map((k) => ({ id: k.id, text: k.text }))
    };
  }

  log(text, level = 'info') {
    const entry = { at: Date.now(), level, text };
    this.emit('log', entry);
    if (this.store && this.runId) { this.store.addLog(this.runId, entry); }
    return entry;
  }

  _setStatus(status, message) {
    this.status = status;
    if (message !== undefined) { this.message = message; }
    this.emit('state', this.snapshot());
  }

  _setPhase(phase) {
    this.phase = phase;
    this.emit('phase', { phase, snapshot: this.snapshot() });
  }

  async _ensurePage() {
    if (this.page && !this._pageClosed) { return this.page; }
    this.log('🧭 فتح تاب جديد للتحكم');
    this.page = await this.pageFactory();
    this._pageClosed = false;
    return this.page;
  }

  async _dropPage() {
    const old = this.page;
    this.page = null;
    this._pageClosed = true;
    if (old && old.close) { try { await old.close(); } catch (_) { /* تجاهل */ } }
  }

  /** بدء تشغيل جديد على قائمة الكلمات */
  async start(keywords) {
    if ([STATUS.RUNNING, STATUS.HUMAN, STATUS.PAUSED].includes(this.status)) { return this.snapshot(); }
    this.keywords = (keywords || []).map((k, i) => ({
      id: (k && k.id) || ('k' + i),
      text: String((k && k.text !== undefined ? k.text : k) || '').trim()
    })).filter((k) => k.text);
    if (!this.keywords.length) {
      this._setStatus(STATUS.IDLE, 'مفيش كلمات — الصق كلماتك الأول');
      return this.snapshot();
    }
    this.results = [];
    this.index = -1;
    this._stopped = false;
    this._paused = false;
    this._humanSolved = false;
    this._captchaCount = 0;
    this.startedAt = Date.now();
    this.finishedAt = 0;
    this.runId = this.store ? this.store.startRun(this.cfg).id : 'local';
    this._setStatus(STATUS.RUNNING, '');
    this.log(`▶ بدأ الفحص — ${this.keywords.length} كلمة | دومين: ${this.cfg.storeDomain || '(بلا دومين)'} | عمق: ${this.cfg.depth}`);
    this._loopPromise = this._loop().catch((err) => {
      this.log('💥 توقف غير متوقع: ' + (err && err.message ? err.message : String(err)), 'error');
      this._setStatus(STATUS.STOPPED, 'توقف بخطأ');
    });
    return this.snapshot();
  }

  pause() {
    if (this.status !== STATUS.RUNNING) { return this.snapshot(); }
    this._paused = true;
    this._setStatus(STATUS.PAUSED, 'متوقف مؤقتًا (اضغط متابعة)');
    return this.snapshot();
  }

  resume() {
    this._paused = false;
    this._humanSolved = true;
    if (this._pauseResolve) { const r = this._pauseResolve; this._pauseResolve = null; r(); }
    if (this.status === STATUS.PAUSED || this.status === STATUS.HUMAN) {
      this._setStatus(STATUS.RUNNING, '');
    }
    return this.snapshot();
  }

  /** المستخدم بيقول «حلّيت الكابتشا بإيدي» */
  humanSolved() {
    this._humanSolved = true;
    if (this._pauseResolve) { const r = this._pauseResolve; this._pauseResolve = null; r(); }
    return this.snapshot();
  }

  stop() {
    this._stopped = true;
    if (this._pauseResolve) { const r = this._pauseResolve; this._pauseResolve = null; r(); }
    return this.snapshot();
  }

  async _waitIfPaused() {
    while (this._paused && !this._stopped) {
      await new Promise((resolve) => { this._pauseResolve = resolve; });
    }
  }

  /** استنى حَل بشري للكابتشا (مراقبة الصفحة + زرار «حلّيتها» في الواجهة) */
  async _waitForHuman(page, cfg) {
    this._humanSolved = false;
    this._setStatus(STATUS.HUMAN, '⛔ جوجل طلب تحقق — حُلّه في نافذة المتصفح والمحرك هيكمّل لوحده');
    // النافذة لازم تبقى قدامك هنا بس — مش مع كل كلمة
    try { await page.bringToFront(); } catch (_) { /* تجاهل */ }
    this.emit('human-needed', {
      reason: 'captcha',
      message: 'افتح نافذة المتصفح وحُل التحقق (Buster أو يدوي). المحرك بيمسح الصفحة كل ثانية ونصف وكمّل أول ما تروح.'
    });
    const deadline = Date.now() + (Number(cfg.captchaWaitMs) || 300000);
    while (!this._stopped && Date.now() < deadline) {
      await sleep(1500);
      if (this._humanSolved) { break; }
      try {
        const st = await page.read({ domain: cfg.storeDomain, mode: 'structured' });
        if (st && (st.kind === 'serp' || st.kind === 'consent')) {
          this.log('✅ صفحة التحقق اختفت — رجوع لنفس الكلمة');
          break;
        }
      } catch (_) { /* الصفحة في نص تنقّل */ }
    }
    if (!this._humanSolved && Date.now() >= deadline) {
      this.log('⌛ صبر التحقق خلص — بنكمّل ونحاول من جديد', 'warn');
      try { await page.bringToFront(); } catch (_) { /* تجاهل */ }
    }
    this._setStatus(STATUS.RUNNING, '');
    return !this._stopped;
  }

  async _loop() {
    const cfg = this.cfg;
    for (let i = 0; i < this.keywords.length; i++) {
      if (this._stopped) { break; }
      await this._waitIfPaused();
      if (this._stopped) { break; }

      this.index = i;
      const kw = this.keywords[i];
      this._setPhase('start');
      this.emit('keyword:start', { index: i, total: this.keywords.length, keyword: kw.text });
      this.log(`🔎 (${i + 1}/${this.keywords.length}) ${kw.text}`);

      const result = await this._runKeyword(kw, i);
      result.index = i;
      this.results.push(result);
      if (this.store && this.runId) { this.store.addResult(this.runId, result); }
      this.emit('keyword:done', { index: i, total: this.keywords.length, result, snapshot: this.snapshot() });
      this._logResult(result);

      if (this._stopped) { break; }
      // إيقاع بشري بين الكلمات (مفيش مهلة بعد آخر كلمة)
      if (i < this.keywords.length - 1) {
        const extra = this._captchaCount > 0 ? Math.min(6000, this._captchaCount * 900) : 0;
        const wait = jitter((Number(cfg.delayMs) || 2500) + extra, cfg.delayJitter);
        this._setPhase('cooldown');
        this.log(`⏳ مهلة ${(wait / 1000).toFixed(1)}ث`);
        const step = 250;
        for (let t = 0; t < wait; t += step) {
          if (this._stopped) { break; }
          await this._waitIfPaused();
          await sleep(Math.min(step, wait - t));
        }
      }
    }

    this.finishedAt = Date.now();
    if (this.store && this.runId) { this.store.finishRun(this.runId); }
    const done = this.results.filter((r) => r.kind === 'ok').length;
    this._setPhase('done');
    this._setStatus(this._stopped ? STATUS.STOPPED : STATUS.DONE,
      `خلص الفحص: ${done} كلمة اتقرأت من ${this.keywords.length}`);
    this.log(`⏹ انتهى التشغيل — ${done}/${this.keywords.length} في ${Math.round((this.finishedAt - this.startedAt) / 1000)} ثانية`);
    this.emit('run:end', this.snapshot());
  }

  _logResult(r) {
    if (r.kind === 'ok') {
      if (r.found) {
        const v = r.verify;
        const conf = v && v.agree === false
          ? ` ⚠️ تحقق مختلف (مهيكل ${v.structured} / خام ${v.raw})`
          : (v && v.agree === true ? ' ✓✓ قراءتين متطابقتين' : '');
        this.log(`✅ الترتيب #${r.rank} — ${r.title || r.url}${conf}`);
      } else {
        const dom = r.audit ? ` | الدومين في DOM: ${r.audit.hits} مرة` : '';
        this.log(`➖ غير موجود في أول ${r.scanned} نتيجة${dom}`);
      }
    } else if (r.kind === 'captcha' || r.kind === 'wall') {
      this.log('⛔ الصفحة اتقفلت بتحقق جوجل', 'warn');
    } else if (r.kind === 'error') {
      this.log('⚠️ صفحة خطأ من جوجل', 'warn');
    }
  }

  async _runKeyword(kw, i) {
    const cfg = this.cfg;
    const maxRetries = Math.max(0, Number(cfg.maxRetries) || 0);
    let attempt = 0;
    let captchaLoops = 0;
    let lastKind = 'ok';

    for (;;) {
      if (this._stopped) { return { kind: 'stopped', keyword: kw.text, found: false, rank: null, at: Date.now() }; }
      await this._waitIfPaused();
      const page = await this._ensurePage();

      let res;
      try {
        res = await checkKeyword(page, kw.text, cfg, {
          log: (t) => this.log('   ' + t),
          onPhase: (p) => this._setPhase(p),
          onProgress: (p) => this.emit('progress', { index: i, keyword: kw.text, ...p }),
          shouldStop: () => this._stopped
        });
      } catch (err) {
        res = { kind: 'error', keyword: kw.text, found: false, rank: null, error: err && err.message, at: Date.now() };
      }

      res.keyword = kw.text;
      lastKind = res.kind;

      if (res.kind === 'ok') {
        return res;
      }

      if (res.kind === 'stopped') { return res; }

      if (res.kind === 'captcha' || res.kind === 'wall') {
        this._captchaCount++;
        captchaLoops++;
        this.log('⛔ تحقق جوجل على الكلمة: ' + kw.text, 'warn');

        // سقف صريح: مهما كان مصدر الحل، ممنوع نلف على نفس الكلمة للأبد
        const maxLoops = Math.max(1, Number(cfg.captchaMaxLoops) || 6);
        if (captchaLoops > maxLoops) {
          this.log('🚫 تحقق متكرر أوي على نفس الكلمة (' + captchaLoops + ' مرات) — بنسجلها «محجوبة» ونكمل', 'warn');
          return Object.assign(res, { kind: 'blocked', blocked: 'captcha', at: Date.now() });
        }

        // 🤖 (1) نحاول نحلها بنفسنا الأول — زي الإضافة بالظبط
        if (cfg.autoCaptcha !== false && res.kind === 'captcha') {
          this._setPhase('auto-captcha');
          this._setStatus(STATUS.RUNNING, '🤖 بحاول أحل التحقق تلقائيًا…');
          let solved = 'needs-human';
          try {
            solved = await autoSolveCaptcha({
              page,
              cdp: page && page.cdp ? page.cdp : null,
              cfg,
              log: (t) => this.log('   ' + t),
              shouldStop: () => this._stopped
            });
          } catch (err) {
            this.log('   تعذّر الحل التلقائي: ' + (err && err.message), 'warn');
          }
          if (solved === 'solved') {
            this.log('🤖✅ التحقق اتحل تلقائيًا — رجوع لنفس الكلمة');
            this._setStatus(STATUS.RUNNING, '');
            await sleep(jitter(1500, 0.4));
            continue;
          }
          if (solved === 'stopped') { return Object.assign(res, { kind: 'stopped' }); }
          this.log('🤖 الحل التلقائي مش كفاية — بنستناك تحلها بإيدك', 'warn');
        }

        // (2) آخر حل: الإنسان
        if (cfg.notifyOnCaptcha) { this.emit('notify', { title: 'تحقق جوجل', body: 'افتح نافذة المتصفح وحُل التحقق' }); }
        const still = await this._waitForHuman(page, cfg);
        if (!still) { return Object.assign(res, { kind: 'stopped' }); }
        await sleep(jitter(2500, 0.5));
        if (captchaLoops % 2 === 0) { await this._dropPage(); }
        continue;
      }

      // خطأ صفحة/شبكة
      attempt++;
      if (attempt > maxRetries) {
        this.log('🚫 فشلت كل المحاولات على: ' + kw.text, 'warn');
        return Object.assign(res, { kind: 'failed', at: Date.now() });
      }
      this.log(`↻ إعادة المحاولة ${attempt}/${maxRetries} (${res.error || lastKind})`, 'warn');
      await sleep(jitter(1800, 0.4));
      if (attempt >= 2) { await this._dropPage(); }
    }
  }
}
