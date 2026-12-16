/**
 * reader.js — «قراءة كلمة واحدة»: التنقّل، تثبيت الصفحة، القراءة، التقليب، التحقق.
 *
 * فلسفة الدقة هون (كلها مبنية على دروس الإضافة الميدانية):
 *  1) رابط نضيف مكتوب (typed) — بدون referrer وبدون params بوت.
 *  2) تثبيت ذكي بدل النوم الأعمى: بنقرأ عدّاد النتايج كل ~200ms لحد ما يثبت
 *     3 قراءات متتالية، وبننزل لآخر الصفحة عشان جوجل يحمّل الباقي. مفيش
 *     «استنى 6 ثواني وربنا يسهّل».
 *  3) الخروج المبكر الآمن: أول ما الدومين يظهر، بنأكد موضعه بـ3 قراءات متطابقة
 *     (الموضع اللي بيتغيّر بين قراءة وقراءة مش موضع).
 *  4) التقليب: لو مش ظاهر، بنضغط «الصفحة التالية» زي الإنسان (وكـfallback
 *     رابط start=) — عين الـ10 + التقليب هي نفس عين اللي بيقيس بإيده.
 *  5) التحقق المزدوج: قارئ مهيكل (بينضّف بلوكات ميزات جوجل) + قارئ خام (كل
 *     رابط فيه عنوان). لو اختلفوا بنقول للمستخدم بالأرقام — مفيش «ثقة عمياء».
 */

import { buildSearchUrl, buildPageUrl } from './curl.js';
import { matchResults } from './cmatch.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const READ_DEFAULTS = {
  depth: 100,            // أقصى رقم ترتيب بندوّر عليه (10/20/30/50/100)
  earlyExit: true,       // ظهر؟ اقرأ وامشي (أسرع بكتير للكلمات الناجحة)
  verify: true,          // قراءة تانية بعين مختلفة للتأكيد + تدقيق DOM
  pollMs: 200,           // إيقاع القراءة أثناء التثبيت
  settleTicks: 3,        // عدد القراءات الثابتة المطلوبة
  pageTimeoutMs: 15000,  // سقف انتظار الصفحة الواحدة
  navTimeoutMs: 20000,   // سقف التنقّل
  stabilityReads: 3      // تأكيد الموضع عند الخروج المبكر
};

const CONSENT_BTNS = [
  '#L2AGLb',
  'button[aria-label*="Accept all" i]',
  'button[aria-label*="قبول الكل" i]',
  'button[aria-label*="أوافق على كل شيء" i]',
  'form[action*="consent"] button[type="submit"]',
  '.QS5gu.fbNe3b'
];

const NEXT_SELECTORS = 'a#pnnext, #pnnext';

function cfgOf(cfg) { return Object.assign({}, READ_DEFAULTS, cfg || {}); }

function matchCfg(cfg) {
  return {
    storeDomain: cfg.storeDomain || '',
    storeDomainPath: cfg.storeDomainPath || '',
    storeName: cfg.storeName || '',
    storeNameEn: cfg.storeNameEn || '',
    matchMode: cfg.matchMode || 'both'
  };
}

/** نتيجة المطابقة جوّه قائمة نتايج صفحة */
export function findTarget(items, cfg) {
  const res = matchResults(items || [], matchCfg(cfg));
  return res;
}

function keyOf(it) {
  return String(it.url || '') + '\n' + String(it.title || '').toLowerCase();
}

/** دمج نتايج صفحة في القائمة الكلية (بلا تكرار — جوجل ساعات بيكرر) */
function mergeInto(merged, seen, items) {
  const added = [];
  for (const it of items || []) {
    const k = keyOf(it);
    if (seen.has(k)) { continue; }
    seen.add(k);
    merged.push(it);
    added.push(it);
  }
  return added;
}

async function acceptConsent(page) {
  const hit = await page.clickFirst(CONSENT_BTNS);
  if (hit) {
    await page.waitLoad(8000).catch(() => {});
    await sleep(350);
  }
  return !!hit;
}

/**
 * الانتظار الذكي: قراءة متكررة + تمرير لحد الثبات.
 * @returns {{state:object|null, blocked:string, reads:number, hit:object|null, stablePos:number|null}}
 */
async function settlePage(page, cfg, hooks, opts = {}) {
  const t0 = Date.now();
  const cap = opts.capMs || cfg.pageTimeoutMs;
  const onPhase = hooks.onPhase || (() => {});
  let prevCount = -1;
  let stableTicks = 0;
  let reads = 0;
  let state = null;
  let posHistory = [];
  let hitInfo = null;

  while (Date.now() - t0 < cap) {
    if (hooks.shouldStop && hooks.shouldStop()) { return { state, blocked: 'stopped', reads }; }

    state = await page.read({ domain: cfg.storeDomain, mode: 'structured' });
    reads++;

    if (!state || state.ok === false) {
      await sleep(cfg.pollMs);
      continue;
    }
    if (state.kind === 'captcha' || state.kind === 'wall') {
      return { state, blocked: state.kind, reads };
    }
    if (state.kind === 'consent') {
      onPhase('consent');
      const clicked = await acceptConsent(page);
      if (!clicked) { await sleep(500); }
      prevCount = -1; stableTicks = 0;
      continue;
    }
    if (state.kind === 'error') {
      return { state, blocked: 'error', reads };
    }

    const count = state.total || 0;
    if (count === prevCount) { stableTicks++; } else { stableTicks = 0; }
    prevCount = count;

    if (hooks.onProgress) {
      hooks.onProgress({ phase: 'reading', page: opts.pageIndex || 0, total: count, reads });
    }

    // هل ظهر الهدف؟ (خروج مبكر آمن مع تأكيد الموضع)
    if (cfg.earlyExit && count > 0) {
      const hit = findTarget(state.items, cfg);
      if (hit.found) {
        posHistory.push(hit.position);
        if (posHistory.length >= (cfg.stabilityReads || 3)) {
          const last = posHistory.slice(-(cfg.stabilityReads || 3));
          const same = last.every((p) => p === last[0]);
          // عدد النتايج اللي فوق الهدف لازم يبقى ثابت كمان
          const aboveStable = last[0] <= count;
          if (same && aboveStable) {
            return { state, blocked: '', reads, hit, stablePos: last[0] };
          }
          if (!same) { posHistory = []; }
        }
      } else if (posHistory.length) {
        posHistory = [];
      }
    }

    const reachedDepth = count >= (cfg.depth || 100);
    const noMore = !state.hasNext && stableTicks >= (cfg.settleTicks || 3);
    if (stableTicks >= (cfg.settleTicks || 3) && (reachedDepth || noMore || !state.hasNext)) {
      break;
    }
    if (stableTicks >= (cfg.settleTicks || 3) + 3) { break; } // حزام أمان

    // جوجل بيحمّل الباقي مع النزول
    if (!reachedDepth) { await page.scrollToBottom(); }
    await sleep(cfg.pollMs);
  }

  return { state, blocked: '', reads, hit: hitInfo, stablePos: null };
}

/** تحديث الموضع للقائمة الكلية */
function nextPageViaClick(page) {
  return page.click(NEXT_SELECTORS);
}

/**
 * فحص كلمة واحدة كاملة.
 * @param {Page} page
 * @param {string} keyword
 * @param {object} config
 * @param {object} hooks {log, onPhase, onProgress, shouldStop}
 */
export async function checkKeyword(page, keyword, config, hooks = {}) {
  const cfg = cfgOf(config);
  const t0 = Date.now();
  const onPhase = hooks.onPhase || (() => {});
  const log = hooks.log || (() => {});

  const depth = Math.max(10, Math.min(100, Number(cfg.depth) || 100));
  const maxPages = Math.max(1, Math.ceil(depth / 10));
  const merged = [];
  const seen = new Set();
  const pageReports = [];
  let pagesScanned = 0;
  let adsTotal = 0;
  let lastState = null;
  let lastUrl = '';
  let hitGlobal = null;
  let hitPageIndex = -1;

  for (let pIdx = 0; pIdx < maxPages; pIdx++) {
    if (hooks.shouldStop && hooks.shouldStop()) {
      return { kind: 'stopped', keyword, rank: null, elapsedMs: Date.now() - t0 };
    }

    onPhase(pIdx === 0 ? 'navigate' : 'next-page');
    if (pIdx === 0) {
      const nav = await page.goto(buildSearchUrl(keyword, cfg), { timeoutMs: cfg.navTimeoutMs });
      if (!nav || nav.ok === false) {
        log('⚠️ التنقّل للصفحة الأولى فشل: ' + ((nav && nav.error) || 'غير معروف'));
      }
      await sleep(cfg.firstWaitMs || 120);
    } else {
      const loaded = page.waitLoad(cfg.navTimeoutMs);
      const clicked = await nextPageViaClick(page);
      if (!clicked) {
        // fallback: نفس اللي زرار «التالي» بيعمله بالظبط (start=)
        const nav = await page.goto(buildPageUrl(keyword, cfg, pIdx), { timeoutMs: cfg.navTimeoutMs });
        if (!nav || nav.ok === false) { break; }
      } else {
        await loaded;
      }
      lastUrl = await page.url();
      await sleep(cfg.firstWaitMs || 120);
    }

    const settled = await settlePage(page, cfg, hooks, { pageIndex: pIdx, capMs: cfg.pageTimeoutMs });
    if (settled.blocked && settled.blocked !== 'stopped') {
      return {
        kind: settled.blocked,
        keyword,
        rank: null,
        pagesScanned,
        elapsedMs: Date.now() - t0,
        serpUrl: (settled.state && settled.state.url) || '',
        scanned: merged.length
      };
    }
    const state = settled.state;
    if (!state) { break; }
    lastState = state;
    lastUrl = state.url || lastUrl;
    pagesScanned++;
    adsTotal += state.adsCount || 0;

    // الإزاحة = عدد النتايج الفريدة قبل الصفحة دي (لازم تتقري قبل الدمج)
    const offsetBefore = merged.length;
    const seenBefore = new Set(seen);
    mergeInto(merged, seen, state.items);

    // 🔬 تحقق بعين تانية على نفس الصفحة (قارئ خام بلا تنضيف بلوكات الميزات).
    // المقارنة بتتعمل في نفس الفضاء: إزاحة الصفحة + ترتيب العنصر الفريد جوه الصفحة،
    // عشان التكرار بين الصفحات ما يزوّدش/ينقّص رقم حد.
    let rawGlobal = null;
    let rawTotal = null;
    if (cfg.verify) {
      try {
        const raw = await page.read({ domain: cfg.storeDomain, mode: 'raw' });
        if (raw && raw.ok) {
          rawTotal = raw.total || 0;
          const keys = new Set(seenBefore);
          let idx = offsetBefore;
          for (const it of (raw.items || [])) {
            const k = keyOf(it);
            if (keys.has(k)) { continue; }
            keys.add(k);
            idx++;
            if (findTarget([it], cfg).found) { rawGlobal = idx; break; }
          }
        }
      } catch (_) { /* التحقق مش حرج */ }
    }

    pageReports.push({
      index: pIdx,
      items: state.items.length,
      ads: state.adsCount || 0,
      next: !!state.hasNext,
      rawTotal,
      rawGlobal,
      auditHits: state.audit ? state.audit.hits : null,
      auditScanned: state.audit ? state.audit.scanned : null,
      region: state.region || '',
      aiPresent: !!state.aiPresent,
      aiLinks: state.aiLinks || []
    });

    // ظهر في هذه الصفحة؟ الترتيب النهائي بيتقري من القائمة المدمجة نفسها
    // (مش بجمع حسابي) عشان التكرار بين الصفحات ما يزحلقش الرقم.
    const hitLocal = settled.hit || findTarget(state.items, cfg);
    if (hitLocal && hitLocal.found) {
      const mergedHit = findTarget(merged, cfg);
      hitGlobal = mergedHit.found ? mergedHit.position : (offsetBefore + hitLocal.position);
      hitPageIndex = pIdx;
      if (cfg.earlyExit) {
        return finalize({
          keyword, merged, hitGlobal, hitPageIndex, pagesScanned, adsTotal, lastState,
          lastUrl, pageReports, t0, rawGlobal
        });
      }
      break;
    }

    // مفيش ظهور في الصفحة دي — نكمل لو فيه تالي ولحد العمق المطلوب
    if (!state.hasNext) { break; }
    if (merged.length >= depth) { break; }
  }

  return finalize({
    keyword, merged, hitGlobal, hitPageIndex, pagesScanned, adsTotal, lastState,
    lastUrl, pageReports, t0, rawGlobal: null
  });
}

function finalize(ctx) {
  const {
    keyword, merged, hitGlobal, hitPageIndex, pagesScanned, adsTotal, lastState,
    lastUrl, pageReports, t0, rawGlobal: rawGlobalIn
  } = ctx;

  const found = hitGlobal !== null && hitGlobal !== undefined;
  const items = merged.map((it, i) => Object.assign({}, it, { pos: i + 1 }));
  const matched = found ? items[hitGlobal - 1] : null;

  const rawPage = hitPageIndex >= 0 ? pageReports[hitPageIndex] : pageReports[pageReports.length - 1];
  let verify = null;
  if (rawPage) {
    const rawGlobal = (typeof rawGlobalIn === 'number') ? rawGlobalIn : rawPage.rawGlobal;
    verify = {
      structured: found ? hitGlobal : null,
      raw: rawGlobal,
      agree: found ? (rawGlobal === null ? null : rawGlobal === hitGlobal) : null,
      counterPos: matched && matched.counterPos ? matched.counterPos : null,
      domHits: rawPage.auditHits,
      domScanned: rawPage.auditScanned,
      rawTotal: rawPage.rawTotal,
      itemsOnHitPage: rawPage.items
    };
  }

  return {
    kind: 'ok',
    keyword,
    found,
    rank: found ? hitGlobal : null,
    url: matched ? matched.url : '',
    title: matched ? matched.title : '',
    scanned: items.length,
    pages: pagesScanned,
    ads: adsTotal,
    serpUrl: lastUrl || (lastState && lastState.url) || '',
    region: (lastState && lastState.region) || '',
    aiPresent: !!(lastState && lastState.aiPresent),
    aiLinks: (lastState && lastState.aiLinks) || [],
    audit: lastState && lastState.audit ? lastState.audit : null,
    verify,
    pageReports,
    noResults: merged.length === 0,
    elapsedMs: Date.now() - t0,
    at: Date.now()
  };
}
