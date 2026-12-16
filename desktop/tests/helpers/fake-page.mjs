/**
 * FakePage — متصفح وهمي بيشتغل بـ jsdom + نفس القارئ الحقيقي.
 * بيحاكي: التنقّل، التقليب (#pnnext)، الكابتشا، وصفحات الخطأ.
 * كده بنختبر منطق المحرك كامل بدون ما نفتح Chrome.
 */
import { JSDOM } from 'jsdom';
import { pageRead } from '../../app/engine/page-reader.js';
import { captchaHtml, buildSerpHtml, errorHtml } from './serp-fixtures.mjs';

export class FakePage {
  /**
   * @param {object} site خريطة: الكلمة → { pages: [html1, html2, ...], captchaTimes, errorTimes }
   */
  constructor(site = {}, opts = {}) {
    this.site = site;
    this.opts = opts;
    this.gotoCalls = [];
    this.clicks = [];
    this.reads = 0;
    this.scrolls = 0;
    this.closed = false;
    this.keyword = '';
    this.pageIndex = 0;
    this.urlNow = 'about:blank';
    this.captchaSolved = false;
    this.kindNow = 'serp';
    this.slow = 0; // عدد قراءات «بطيئة» قبل ما النتايج تظهر (محاكاة تحميل)
    this._load(buildSerpHtml({ items: [] }), 'about:blank');
  }

  _load(html, url) {
    this.dom = new JSDOM(html, { url });
    this.doc = this.dom.window.document;
    this.urlNow = url;
  }

  _cfg() { return this.site[this.keyword] || {}; }

  async goto(url, opts = {}) {
    this.gotoCalls.push(url);
    const u = new URL(url);
    this.keyword = u.searchParams.get('q') || '';
    this.pageIndex = Math.floor(Number(u.searchParams.get('start') || 0) / 10);
    this.captchaSolved = false;
    const cfg = this._cfg();
    if (cfg.captchaTimes > 0) {
      cfg.captchaTimes--;
      this._load(captchaHtml(), 'https://www.google.com/sorry/index?continue=' + encodeURIComponent(url));
      return { ok: true };
    }
    if (cfg.errorTimes > 0) {
      cfg.errorTimes--;
      this._load(errorHtml(), url);
      return { ok: true };
    }
    const pages = cfg.pages || [];
    const html = pages[this.pageIndex] || pages[0] || buildSerpHtml({ items: [] });
    this._load(typeof html === 'function' ? html() : html, url);
    return { ok: true, url };
  }

  async read(opts = {}) {
    this.reads++;
    // لو المستخدم حلّ الكابتشا، الصفحة بترجع طبيعية
    if (this.urlNow.indexOf('/sorry/') !== -1 && this.captchaSolved) {
      const pages = this._cfg().pages || [];
      this._load(pages[0] || buildSerpHtml({ items: [] }), 'https://www.google.com/search?q=' + encodeURIComponent(this.keyword));
    }
    return pageRead(this.doc, Object.assign({ layout: false }, opts));
  }

  async click(selector) {
    this.clicks.push(selector);
    // محاكاة: ضغط مربع التحقق بيحل التحقق (زي ما بيحصل كتير في الواقع)
    if (this.opts.autoSolveCaptcha !== false
      && /recaptcha-anchor|recaptcha-checkbox/.test(selector) && this.urlNow.indexOf('/sorry/') !== -1) {
      this.captchaSolved = true;
      return true;
    }
    const pages = this._cfg().pages || [];
    if (/pnnext/.test(selector) && pages[this.pageIndex + 1]) {
      this.pageIndex++;
      const html = pages[this.pageIndex];
      this._load(typeof html === 'function' ? html() : html,
        'https://www.google.com/search?q=' + encodeURIComponent(this.keyword) + '&start=' + this.pageIndex * 10);
      return true;
    }
    return false;
  }

  async clickFirst() { return ''; }
  async waitLoad() { return true; }
  async scrollToBottom() { this.scrolls++; return 1000; }
  async quickCount() { return this.doc.querySelectorAll('h3').length; }
  async url() { return this.urlNow; }
  async title() { return this.doc.title; }
  async bringToFront() { this.fronted = (this.fronted || 0) + 1; }
  async close() { this.closed = true; }
  async eval() { return undefined; }
}

/** انتظار حدث واحد من المحرك */
export function once(emitter, event, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout waiting ' + event)), timeoutMs);
    emitter.once(event, (data) => { clearTimeout(timer); resolve(data); });
  });
}
