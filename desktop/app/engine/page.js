/**
 * page.js — تاب واحد تحت التحكم (تنقّل + تنفيذ JS + قراءة + تمرير)
 * كل القرارات هنا مبنية على بروتوكول المتصفح مباشرة، مفيش أي طبقة وسيطة.
 */

import { readerExpression } from './page-reader.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Page {
  constructor(cdp, sessionId, targetId, session) {
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.session = session;
    this.navCount = 0;
  }

  async init() {
    const sid = this.sessionId;
    await this.cdp.send('Page.enable', {}, sid, 15000);
    await this.cdp.send('Runtime.enable', {}, sid, 15000);
    // مش محتاجين Network.enable — بلا حِمل على القناة
  }

  /** انتظار حدث تحميل (مش بيرمي لو اتأخر — القارئ بيتعامل مع الباقي) */
  waitLoad(timeoutMs = 20000) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) { return; } done = true; clearTimeout(timer); off(); resolve(true); };
      const timer = setTimeout(finish, timeoutMs);
      const off = this.cdp.on('Page.loadEventFired', (_p, sid) => {
        if (sid && this.sessionId && sid !== this.sessionId) { return; }
        finish();
      });
      this.cdp.on('Page.frameStoppedLoading', () => finish());
    });
  }

  /** تنقّل برابط مكتوب (typed) — بدون referrer، زي ما بتكتب في الشريط بالظبط */
  async goto(url, opts = {}) {
    const timeoutMs = opts.timeoutMs || 20000;
    const loaded = this.waitLoad(Math.min(timeoutMs, 18000));
    let res;
    try {
      res = await this.cdp.send('Page.navigate', { url, transitionType: 'typed' }, this.sessionId, timeoutMs);
    } catch (err) {
      if (opts.required) { throw err; }
      return { ok: false, error: err.message };
    }
    if (res && res.errorText && !/ERR_ABORTED/i.test(res.errorText)) {
      if (opts.required) { throw new Error('فشل التحميل: ' + res.errorText); }
      return { ok: false, error: res.errorText };
    }
    this.navCount++;
    await loaded;
    return { ok: true, url: (res && res.url) || url };
  }

  async eval(expression, opts = {}) {
    const res = await this.cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: opts.awaitPromise !== false,
      userGesture: true,
      includeCommandLineAPI: false
    }, this.sessionId, opts.timeoutMs || 20000);
    if (res && res.exceptionDetails) {
      const d = (res.exceptionDetails.exception && res.exceptionDetails.exception.description)
        || res.exceptionDetails.text || 'خطأ غير معروف';
      const err = new Error('page-eval: ' + d);
      err.pageError = true;
      throw err;
    }
    return res && res.result ? res.result.value : undefined;
  }

  /** قراءة الصفحة بعين الأداة */
  async read(opts = {}) {
    const expr = readerExpression({ layout: true, mode: 'structured', ...opts });
    return this.eval(expr, { timeoutMs: opts.timeoutMs || 25000 });
  }

  async url() {
    try { return String(await this.eval('location.href')); } catch (_) { return ''; }
  }

  async title() {
    try { return String(await this.eval('document.title')); } catch (_) { return ''; }
  }

  async scrollToBottom() {
    try {
      return await this.eval(
        '(function(){var d=document;var h=Math.max(d.body?d.body.scrollHeight:0,'
        + 'd.documentElement?d.documentElement.scrollHeight:0,0);'
        + 'window.scrollTo(0,h);return h;})()'
      );
    } catch (_) { return 0; }
  }

  /** عدّاد خفيف جدًا لعدد نتايج h3 — بيتقرأ كل 200ms من غير قارئ كامل */
  async quickCount() {
    try {
      return await this.eval(
        '(function(){try{var s=document.querySelector("#rso")||document.querySelector("#search")||document;'
        + 'return s.querySelectorAll("h3").length;}catch(e){return -1;}})()'
      );
    } catch (_) { return -1; }
  }

  async click(selector) {
    const sel = JSON.stringify(String(selector));
    try {
      return !!(await this.eval(
        '(function(){try{var el=document.querySelector(' + sel + ');if(!el){return false;}'
        + 'try{el.click();}catch(e){el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}'
        + 'return true;}catch(e){return false;}})()'
      ));
    } catch (_) { return false; }
  }

  /** ضغط أول عنصر موجود من قائمة محددات (زر «أوافق» في صفحة الموافقة مثلًا) */
  async clickFirst(selectors) {
    for (const sel of selectors) {
      if (await this.click(sel)) { return sel; }
    }
    return '';
  }

  async bringToFront() {
    try { await this.cdp.send('Page.bringToFront', {}, this.sessionId, 8000); } catch (_) { /* تجاهل */ }
  }

  async close() {
    try { await this.cdp.send('Target.closeTarget', { targetId: this.targetId }, null, 8000); } catch (_) { /* تجاهل */ }
  }

  async sleep(ms) { return sleep(ms); }
}
