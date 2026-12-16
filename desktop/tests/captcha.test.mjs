/**
 * اختبارات الحل التلقائي للتحقق.
 * المبدأ: أي محاولة تلقائية إما تنجح أو ترجع للإنسان — مفيش لف ولا تخمين.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { autoSolveCaptcha, clickEverywhere, SELECTORS } from '../app/engine/captcha.js';

function hooks({ checkbox = 0, buster = 0, reload = 0, audio = 0, results = [] }) {
  const calls = [];
  return {
    calls,
    click: async (sels, kind) => {
      calls.push(kind);
      if (kind === 'checkbox') { return checkbox; }
      if (kind === 'buster') { return buster; }
      if (kind === 'reload') { return reload; }
      if (kind === 'audio') { return audio; }
      return 0;
    },
    waitLeft: async () => {
      const next = results.shift();
      return next === undefined ? 'still' : next;
    }
  };
}

test('المحددات: نفس عائلة محددات الإضافة (مربع/Buster/تحدي جديد)', () => {
  assert.ok(SELECTORS.CHECKBOX.includes('#recaptcha-anchor'));
  assert.ok(SELECTORS.CHECKBOX.includes('.recaptcha-checkbox'));
  assert.ok(SELECTORS.BUSTER.some((s) => s.includes('chrome-extension://')), 'Buster بيتعرف من أصل الإضافة');
  assert.ok(SELECTORS.BUSTER.some((s) => /buster/i.test(s)));
  assert.ok(SELECTORS.RELOAD.includes('#recaptcha-reload-button'));
  assert.ok(SELECTORS.AUDIO.includes('#recaptcha-audio-button'));
});

test('الحل التلقائي: مربع التحقق كفاية → solved من غير Buster', async () => {
  const h = hooks({ checkbox: 1, results: ['solved'] });
  const out = await autoSolveCaptcha({ cfg: {}, hooks: h });
  assert.equal(out, 'solved');
  assert.deepEqual(h.calls, ['checkbox'], 'ما ضغطش Buster ولا تحدي جديد');
});

test('الحل التلقائي: Buster هو اللي حل → solved', async () => {
  const h = hooks({ checkbox: 1, buster: 1, results: ['still', 'solved'] });
  const out = await autoSolveCaptcha({ cfg: {}, hooks: h });
  assert.equal(out, 'solved');
  assert.deepEqual(h.calls, ['checkbox', 'buster']);
});

test('الحل التلقائي: كل المحاولات فشلت → needs-human (مش لف ولا تخمين)', async () => {
  const h = hooks({ checkbox: 0, buster: 0, reload: 0 });
  const out = await autoSolveCaptcha({ cfg: { captchaAutoRetries: 3 }, hooks: h });
  assert.equal(out, 'needs-human');
  const reloads = h.calls.filter((c) => c === 'reload').length;
  assert.equal(reloads, 3, 'محاولة «تحدي جديد» بعدد المحاولات بس');
  // كل دورة: مربع التحقق، Buster، تحدي جديد، مربع تاني
  const checkboxes = h.calls.filter((c) => c === 'checkbox').length;
  assert.equal(checkboxes, 6, 'مربعين لكل دورة × 3 دورات');
});

test('الحل التلقائي: الإيقاف بينصاع فورًا', async () => {
  const h = hooks({ checkbox: 1 });
  const out = await autoSolveCaptcha({ cfg: {}, hooks: h, shouldStop: () => true });
  assert.equal(out, 'stopped');
  assert.equal(h.calls.length, 0, 'ما ضغطش أي حاجة بعد الإيقاف');
});

test('الحل التلقائي: محاولة واحدة بس لما captchaAutoRetries = 1', async () => {
  const h = hooks({ checkbox: 1, buster: 1, results: ['still', 'still', 'still'] });
  const out = await autoSolveCaptcha({ cfg: { captchaAutoRetries: 1 }, hooks: h });
  assert.equal(out, 'needs-human');
  assert.equal(h.calls.filter((c) => c === 'buster').length, 1);
});

test('المسح العميق بيوصل لمربع التحقق جوه إطار بنفس الأصل', async () => {
  // runScripts مطلوب عشان window.eval يشتغل في نطاق الصفحة (زي Runtime.evaluate)
  const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>',
    { url: 'https://www.google.com/sorry/index', runScripts: 'outside-only' });
  const doc = dom.window.document;
  const iframe = doc.createElement('iframe');
  doc.getElementById('host').appendChild(iframe);
  const inner = iframe.contentDocument;
  inner.body.innerHTML = '<div id="recaptcha-anchor" role="checkbox"></div>';
  const anchor = inner.getElementById('recaptcha-anchor');
  // jsdom مابيحسبش تخطيط — بنحاكي عنصر ظاهر
  anchor.getBoundingClientRect = () => ({ width: 30, height: 30, top: 0, left: 0 });
  let clicked = false;
  anchor.addEventListener('click', () => { clicked = true; });

  const page = {
    click: async () => false, // الصفحة الرئيسية مافيهاش العنصر
    eval: async (expr) => dom.window.eval(expr)
  };
  const n = await clickEverywhere(page, null, SELECTORS.CHECKBOX);
  assert.equal(n, 1, 'لازم يلاقيه جوه الإطار');
  assert.equal(clicked, true, 'ولازم يضغطه فعلًا');
});

test('المسح العميق بيتجاهل العناصر المخفية', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="recaptcha-anchor" style="display:none"></div></body></html>',
    { url: 'https://www.google.com/sorry/index', runScripts: 'outside-only' });
  const page = { click: async () => false, eval: async (expr) => dom.window.eval(expr) };
  const n = await clickEverywhere(page, null, SELECTORS.CHECKBOX);
  assert.equal(n, 0, 'العنصر المخفي ما يتضغطش');
});
