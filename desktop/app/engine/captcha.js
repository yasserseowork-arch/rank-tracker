/**
 * captcha.js — حل التحقق تلقائيًا (نفس أسلوب الإضافة، بس من غير ما تلمس إيدك).
 *
 * سلسلة المحاولات (بنفس ترتيب الإضافة v1.20.x):
 *   1. ضغط مربع التحقق (#recaptcha-anchor) — كتير بيتحل لوحده.
 *   2. ضغط زرار Buster (الإضافة البرتقالية) لو مثبتة في بروفايل التتبع —
 *      هي اللي بتحل التحدي الصوتي محليًا.
 *   3. لو لسه: «تحدي جديد» + محاولة تانية من الأول (جوجل بيدّي كابتشا أسهل).
 *   4. لسه واقف؟ ساعتها بس بنسأل الإنسان (مفيش تحايل ومفيش تخمين أعمى).
 *
 * تقنيًا: عناصر reCAPTCHA بتقعد في إطارات (iframes) مش دايماً في نفس الأصل،
 * فبنحاول ٣ طُرق بالترتيب: ضغط مباشر في الصفحة، ثم مسح عميق للإطارات (نفس
 * الأصل)، ثم جلسات CDP مستقلة لكل إطار (OOPIF) — دي اللي بتوصل لأي إطار.
 */

const CHECKBOX = ['#recaptcha-anchor', '.recaptcha-checkbox', '[role="checkbox"][aria-checked]'];

const BUSTER = [
  'img[src^="chrome-extension://"]',
  'iframe[src^="chrome-extension://"]',
  '[id*="buster" i]',
  '[class*="buster" i]',
  'button[aria-label*="buster" i]',
  'button[title*="buster" i]'
];

const RELOAD = [
  '#recaptcha-reload-button',
  '.rc-button-reload',
  'button[title*="new challenge" i]',
  'button[aria-label*="new challenge" i]',
  'button[title*="تحدي" i]'
];

const AUDIO = [
  '#recaptcha-audio-button',
  'button[title*="audio" i]',
  'button[aria-label*="audio" i]'
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** تعبير جوه الصفحة: مسح عميق (Pages → iframes بنفس الأصل) وضغط أول عنصر ظاهر */
function deepClickExpression(selectors) {
  return '(function(sels){'
    + 'var hits=[];'
    + 'function visible(el){'
    + 'try{var r=el.getBoundingClientRect?el.getBoundingClientRect():null;'
    + 'if(!r||(r.width<=0&&r.height<=0)){return false;}}catch(e){return false;}'
    + 'try{var w=(el.ownerDocument&&el.ownerDocument.defaultView)||window;'
    + 'var cs=w.getComputedStyle?w.getComputedStyle(el):null;'
    + 'if(cs&&(cs.display==="none"||cs.visibility==="hidden")){return false;}}catch(e){}'
    + 'return true;}'
    + 'function scan(doc,depth){'
    + 'if(!doc||depth>3||hits.length)return;'
    + 'for(var i=0;i<sels.length;i++){'
    + 'var el=null;try{el=doc.querySelector(sels[i]);}catch(e){el=null;}'
    + 'if(el&&visible(el)){try{el.click();hits.push(sels[i]);return;}catch(e){}}'
    + '}'
    + 'var frames=[];try{frames=Array.prototype.slice.call(doc.querySelectorAll("iframe,frame"));}catch(e){}'
    + 'for(var f=0;f<frames.length&&!hits.length;f++){'
    + 'var cd=null;try{cd=frames[f].contentDocument;}catch(e){cd=null;}'
    + 'if(cd)scan(cd,depth+1);'
    + '}'
    + '}'
    + 'try{scan(document,0);}catch(e){}'
    + 'return hits;'
    + '})(' + JSON.stringify(selectors) + ')';
}

/** ضغط في إطارات OOPIF عبر جلسة CDP مستقلة لكل إطار */
async function clickInFrameTargets(cdp, selectors, log) {
  if (!cdp) { return 0; }
  let info;
  try { info = await cdp.send('Target.getTargets', {}, null, 8000); } catch (_) { return 0; }
  const frames = (info.targetInfos || []).filter((t) => t.type === 'iframe' || t.type === 'page');
  let clicked = 0;
  for (const f of frames) {
    let sid = '';
    try {
      const att = await cdp.send('Target.attachToTarget', { targetId: f.targetId, flatten: true }, null, 8000);
      sid = att.sessionId;
    } catch (_) { continue; }
    try {
      const res = await cdp.send('Runtime.evaluate', {
        expression: deepClickExpression(selectors), returnByValue: true
      }, sid, 8000);
      const hits = (res && res.result && res.result.value) || [];
      if (Array.isArray(hits) && hits.length) {
        clicked += hits.length;
        log('🖱 ضغطت ' + hits.join(', ') + ' داخل إطار (' + String(f.url || '').slice(0, 60) + ')');
      }
    } catch (_) { /* الإطار مش قابل للتنفيذ */ }
    try { await cdp.send('Target.detachFromTarget', { sessionId: sid }, null, 5000); } catch (_) { /* تجاهل */ }
    if (clicked) { break; }
  }
  return clicked;
}

/**
 * ضغط أول عنصر من قائمة محددات بأي طريقة متاحة.
 * @returns {Promise<number>} عدد الضغطات
 */
export async function clickEverywhere(page, cdp, selectors, log = () => {}) {
  let clicks = 0;

  // 1) أسرع طريق: الصفحة الرئيسية (شغال لما العنصر مش جوه إطار)
  for (const sel of selectors) {
    try {
      if (await page.click(sel)) {
        clicks++;
        log('🖱 ضغطت ' + sel);
        break;
      }
    } catch (_) { /* تجاهل */ }
  }
  if (clicks) { return clicks; }

  // 2) مسح عميق للإطارات اللي بنقدر نوصلها من الصفحة
  try {
    const hits = await page.eval(deepClickExpression(selectors), { timeoutMs: 8000 });
    if (Array.isArray(hits) && hits.length) {
      log('🖱 ضغطت ' + hits.join(', ') + ' داخل إطار');
      return hits.length;
    }
  } catch (_) { /* مش قادر */ }

  // 3) إطارات منفصلة عبر CDP
  const n = await clickInFrameTargets(cdp, selectors, log);
  return n;
}

/** هل الصفحة خرجت من صفحة التحقق؟ */
export async function leftCaptchaPage(page) {
  try {
    const st = await page.read({ domain: '', mode: 'structured' });
    return !!(st && (st.kind === 'serp' || st.kind === 'consent'));
  } catch (_) {
    return false;
  }
}

async function waitUntilLeft(page, ms, shouldStop) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (shouldStop && shouldStop()) { return 'stopped'; }
    await sleep(Math.min(700, ms));
    if (await leftCaptchaPage(page)) { return 'solved'; }
  }
  return 'still';
}

/**
 * الحل التلقائي الكامل.
 * @returns {Promise<'solved'|'needs-human'|'stopped'>}
 */
export async function autoSolveCaptcha(opts = {}) {
  const {
    page, cdp = null, cfg = {}, log = () => {}, shouldStop = () => false
  } = opts;

  const tries = Math.max(1, Number(cfg.captchaAutoRetries) || 3);
  const wCheck = Number(cfg.captchaAutoWaitMs) || 3500;
  const wBuster = Number(cfg.captchaBusterWaitMs) || 9000;
  const hooks = opts.hooks || {};

  for (let i = 1; i <= tries; i++) {
    if (shouldStop()) { return 'stopped'; }
    log('🤖 محاولة حل تلقائي ' + i + '/' + tries);

    // (1) مربع التحقق
    const a = hooks.click
      ? await hooks.click(CHECKBOX, 'checkbox')
      : await clickEverywhere(page, cdp, CHECKBOX, log);
    if (a) { log('☑️ ضغطت مربع التحقق'); }
    const r1 = hooks.waitLeft ? await hooks.waitLeft(wCheck) : await waitUntilLeft(page, wCheck, shouldStop);
    if (r1 === 'solved') { return 'solved'; }
    if (r1 === 'stopped') { return 'stopped'; }

    // (2) Buster
    const b = hooks.click
      ? await hooks.click(BUSTER, 'buster')
      : await clickEverywhere(page, cdp, BUSTER, log);
    if (b) { log('🟠 ضغطت Buster — بحل التحدي الصوتي محليًا…'); }
    const r2 = hooks.waitLeft ? await hooks.waitLeft(wBuster) : await waitUntilLeft(page, wBuster, shouldStop);
    if (r2 === 'solved') { return 'solved'; }
    if (r2 === 'stopped') { return 'stopped'; }

    // (3) تحدي جديد + إعادة المحاولة
    const c = hooks.click
      ? await hooks.click(RELOAD, 'reload')
      : await clickEverywhere(page, cdp, RELOAD, log);
    if (c) { log('⟳ تحدي جديد — محاولة تانية'); }
    // لو مفيش Buster خالص، نجرّب نبدّل للنسخة الصوتية (ممكن تكون أسهل)
    if (!b) {
      if (hooks.click) { await hooks.click(AUDIO, 'audio'); } else { await clickEverywhere(page, cdp, AUDIO, log); }
    }
    await sleep(900);
    if (hooks.click) { await hooks.click(CHECKBOX, 'checkbox'); } else { await clickEverywhere(page, cdp, CHECKBOX, log); }
    const r3 = hooks.waitLeft ? await hooks.waitLeft(wBuster) : await waitUntilLeft(page, wBuster, shouldStop);
    if (r3 === 'solved') { return 'solved'; }
    if (r3 === 'stopped') { return 'stopped'; }
  }

  return 'needs-human';
}

export const SELECTORS = { CHECKBOX, BUSTER, RELOAD, AUDIO };

export const BUSTER_STORE_URL =
  'https://chromewebstore.google.com/detail/buster-captcha-solver-for/hddnkoimebgkeflboejfjmnkbohjgkhb';
