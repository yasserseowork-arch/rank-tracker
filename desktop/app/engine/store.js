/**
 * store.js — تخزين محلي بسيط (JSON على القرص) — بلا قاعدة بيانات وبلا خدمة خارجية.
 * كل كتابة atomic (ملف مؤقت + rename) عشان انقطاع الكهربا ما يخربش بياناتك.
 */

import fs from 'node:fs';
import path from 'node:path';
import { appDataDir } from './browser.js';

export const DEFAULT_CONFIG = {
  // الموقع المستهدف
  storeDomain: '',
  storeDomainPath: '',
  storeName: '',
  storeNameEn: '',
  matchMode: 'domain',          // domain | name | both
  // عمق الفحص
  depth: 100,                   // 10 / 20 / 30 / 50 / 100
  earlyExit: true,              // ظهر؟ اقرأ وامشي
  verify: true,                 // قراءة تانية بعين مختلفة + تدقيق DOM
  // الإيقاع (عشان جوجل ما يشوفكش بوت)
  delayMs: 2500,
  delayJitter: 0.4,
  maxRetries: 2,
  // 🤖 الطبقة التلقائية: بنحاول نحل التحقق بنفسنا (مربع → Buster → تحدي جديد)
  autoCaptcha: true,
  captchaAutoRetries: 2,
  captchaWaitMs: 300000,        // 5 دقايق صبر على الحل اليدوي (آخر حل)
  // البحث
  gl: '',                       // فاضي = زي ما بتكتب في الشريط بالظبط
  hl: '',
  googleHost: 'www.google.com',
  // المتصفح
  browserPath: '',
  keepBrowserOpen: true,
  notifyOnCaptcha: true,
  windowSize: '1360,940'
};

const LIMITS = {
  MAX_RUNS: 60,
  MAX_HISTORY_PER_KEYWORD: 60,
  MAX_LOGS: 600
};

function readJson(file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const v = JSON.parse(raw);
    return v === null || v === undefined ? fallback : v;
  } catch (_) {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value), 'utf8');
  fs.renameSync(tmp, file);
}

export class Store {
  constructor(dir) {
    this.dir = dir || appDataDir();
    this.configFile = path.join(this.dir, 'config.json');
    this.keywordsFile = path.join(this.dir, 'keywords.json');
    this.resultsFile = path.join(this.dir, 'results.json');
    this.exportDir = path.join(this.dir, 'exports');
    this.config = Object.assign({}, DEFAULT_CONFIG);
    this.keywords = [];
    this.runs = [];
    this.history = {};
    this._saveTimer = null;
  }

  init() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.mkdirSync(this.exportDir, { recursive: true });
    this.config = Object.assign({}, DEFAULT_CONFIG, readJson(this.configFile, {}));
    const kw = readJson(this.keywordsFile, []);
    this.keywords = Array.isArray(kw) ? kw : [];
    const res = readJson(this.resultsFile, {});
    this.runs = Array.isArray(res.runs) ? res.runs : [];
    this.history = (res.history && typeof res.history === 'object') ? res.history : {};
    return this;
  }

  updateConfig(patch) {
    this.config = Object.assign({}, this.config, patch || {});
    writeJsonAtomic(this.configFile, this.config);
    return this.config;
  }

  setKeywords(list) {
    this.keywords = (Array.isArray(list) ? list : []).map((k, i) => {
      const isObj = k && typeof k === 'object';
      const raw = isObj ? (k.text !== undefined ? k.text : '') : k;
      return {
        id: (isObj && k.id) || ('k' + Date.now().toString(36) + i),
        text: String(raw == null ? '' : raw).trim()
      };
    }).filter((k) => k.text);
    writeJsonAtomic(this.keywordsFile, this.keywords);
    return this.keywords;
  }

  /** بدء تشغيل جديد — بيرجع رقمه */
  startRun(configSnapshot) {
    const run = {
      id: 'r' + Date.now().toString(36),
      startedAt: Date.now(),
      finishedAt: null,
      config: Object.assign({}, configSnapshot || this.config),
      results: [],
      logs: []
    };
    this.runs.unshift(run);
    if (this.runs.length > LIMITS.MAX_RUNS) { this.runs.length = LIMITS.MAX_RUNS; }
    this._persistResults();
    return run;
  }

  get currentRun() { return this.runs[0] || null; }

  addResult(runId, result) {
    const run = this.runs.find((r) => r.id === runId);
    if (!run) { return null; }
    run.results.push(result);
    const k = result.keyword;
    if (!this.history[k]) { this.history[k] = []; }
    this.history[k].push({
      at: result.at || Date.now(),
      rank: result.rank,
      found: !!result.found
    });
    if (this.history[k].length > LIMITS.MAX_HISTORY_PER_KEYWORD) {
      this.history[k] = this.history[k].slice(-LIMITS.MAX_HISTORY_PER_KEYWORD);
    }
    this._persistResults();
    return result;
  }

  addLog(runId, entry) {
    const run = this.runs.find((r) => r.id === runId);
    if (!run) { return; }
    run.logs.push(entry);
    if (run.logs.length > LIMITS.MAX_LOGS) { run.logs = run.logs.slice(-LIMITS.MAX_LOGS); }
    this._scheduleSave();
  }

  finishRun(runId) {
    const run = this.runs.find((r) => r.id === runId);
    if (run) { run.finishedAt = Date.now(); }
    this._persistResults();
  }

  historyOf(keyword) {
    return this.history[String(keyword)] || [];
  }

  _scheduleSave() {
    if (this._saveTimer) { return; }
    if (this._disposed) { return; }
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this._persistResults();
    }, 4000);
    if (this._saveTimer.unref) { this._saveTimer.unref(); }
  }

  /** إلغاء أي كتابة مؤجلة (قبل الإغلاق أو في الاختبارات) */
  dispose() {
    this._disposed = true;
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
  }

  _persistResults() {
    // القرص ممكن يتقفل/المجلد يتشال (USB، تنظيف، صلاحيات) — ما نوقعش التطبيق
    try {
      writeJsonAtomic(this.resultsFile, { runs: this.runs, history: this.history });
      this.lastError = null;
    } catch (err) {
      this.lastError = err && err.message ? err.message : String(err);
    }
  }

  /** ملخص أرقام للتشغيل */
  static summarize(results) {
    const list = Array.isArray(results) ? results : [];
    const done = list.filter((r) => r.kind === 'ok');
    const found = done.filter((r) => r.found);
    const ranks = found.map((r) => r.rank).filter((n) => typeof n === 'number');
    return {
      total: list.length,
      done: done.length,
      found: found.length,
      missing: done.length - found.length,
      top3: ranks.filter((n) => n <= 3).length,
      top10: ranks.filter((n) => n <= 10).length,
      best: ranks.length ? Math.min(...ranks) : null,
      avg: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null
    };
  }
}
