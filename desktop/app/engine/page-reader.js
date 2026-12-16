/**
 * page-reader.js — «عين الأداة»: الدالة اللي بتتنفّذ جوّه صفحة جوجل نفسها.
 *
 * بتتحقن عبر CDP كـ Runtime.evaluate: نص الدالة + JSON للإعدادات، وبترجّع
 * الكلام كـ value واحد (returnByValue) — يعني قراءة الصفحة كلها رحلة واحدة
 * على القناة، مش عشرين رحلة زي الإضافة. ده مصدر السرعة الأساسي.
 *
 * ⚠️ الدالة دي SELF-CONTAINED بالكامل (مفيش imports ولا مراجع خارجية) عشان
 *    تقدر تتسلسل وتتنفّذ في الصفحة. أي مساعدة جوه الدالة نفسها.
 *
 * قواعد الاستخراج منسوخة من عين الإضافة (src/content/serp.js) اللي اتبنت
 * على ملاحظات ميدانية:
 *  • النتيجة العضوية = <a> جواه <h3> + رابط حقيقي متقرأ من <cite> المعروض
 *    (جوجل بيدّي روابط /goto? مشفّرة والدومين الحقيقي في سطر الـcite).
 *  • الإعلانات (#tads/#tadsb/[data-text-ad]…) مستبعدة تمامًا.
 *  • تكرار نفس النتيجة (نفس الرابط + نفس العنوان) بيتحوّد مرة واحدة —
 *    من غير ما تضيّع نتيجة تانية على نفس الدومين بمسار مختلف.
 *  • الترتيب = ترتيب الظهور في الـDOM (نفس ترتيب عينك على الشاشة).
 */

export function pageRead(doc, opts) {
  var O = opts || {};
  var d = doc || (typeof document !== 'undefined' ? document : null);
  var out = {
    ok: false, kind: 'unknown', url: '', title: '', items: [], total: 0,
    hasNext: false, adsCount: 0, aiPresent: false, aiLinks: [], audit: null,
    region: '', stats: null, counterBadges: 0, mode: O.mode === 'raw' ? 'raw' : 'structured',
    at: 0
  };
  if (!d) { out.error = 'no-document'; return out; }

  function qsa(sel, root) {
    try { return Array.prototype.slice.call((root || d).querySelectorAll(sel)); } catch (e) { return []; }
  }
  function qs(sel, root) {
    try { return (root || d).querySelector(sel); } catch (e) { return null; }
  }
  function txt(el) {
    if (!el) { return ''; }
    return String(el.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function hostOf(href) {
    try { return String(new URL(String(href)).hostname || '').toLowerCase(); } catch (e) { return ''; }
  }
  function normHost(h) {
    var x = String(h || '').trim().toLowerCase().replace(/\.$/, '');
    var ps = ['www.', 'm.', 'mobile.', 'shop.', 'store.'];
    for (var i = 0; i < ps.length; i++) {
      if (x.indexOf(ps[i]) === 0) { x = x.slice(ps[i].length); break; }
    }
    return x;
  }
  function registrable(h) {
    var c = normHost(h);
    var p = c.split('.');
    if (p.length <= 2) { return c; }
    var sl = ['com', 'net', 'org', 'edu', 'gov', 'co', 'sch', 'ac'];
    var cut = sl.indexOf(p[p.length - 2]) !== -1 ? 3 : 2;
    return p.slice(-cut).join('.');
  }
  function hostMatches(urlHost, target) {
    var t = normHost(target);
    var h = normHost(urlHost);
    if (!t || !h) { return false; }
    if (t.indexOf('.') === -1) { return (registrable(h).split('.')[0] || '') === t; }
    if (h === t) { return true; }
    if (h.length > t.length && h.slice(-(t.length + 1)) === '.' + t) { return true; }
    return registrable(h) === registrable(t);
  }

  var href = '';
  try { href = String((d.location && d.location.href) || ''); } catch (e) { href = ''; }
  var title = String(d.title || '');
  var bodyEl = d.body || d.documentElement;
  var body = '';
  try { body = String((bodyEl && (bodyEl.innerText || bodyEl.textContent)) || '').slice(0, 6000); } catch (e) { body = ''; }

  out.url = href;
  out.title = title;

  /* ---------------- نوع الصفحة (قبل أي قراءة) ---------------- */
  function detectKind() {
    // 🧷 قاعدة الحسم: لو الصفحة فيها نتايج عضوية حقيقية (#rso h3) فهي SERP —
    // ممنوع أي نص في الصفحة (بانر كوكيز، مقتطف نتيجة، فوتر) يقلبها «تحقق».
    var hasResults = false;
    try { hasResults = qsa('#rso h3, #search h3').length > 0; } catch (e) { hasResults = false; }
    if (/\/sorry\//i.test(href)) { return 'captcha'; }
    if (qs('#captcha-form') || qs('#captcha')) { return 'captcha'; }
    if (hasResults) { return 'serp'; }
    // حائط «تسجيل الدخول للمتابعة» (اتشخّص في الإضافة v1.21.51) — قبل نص الكابتشا
    if (/تسجيل الدخول للمتابعة|sign in to continue|يُرجى تسجيل الدخول لإثبات/i.test(body)) { return 'wall'; }
    if (/unusual traffic|automated queries|not a robot|حركة غير طبيعية|حركة البحث غير المعتادة|استعلامات آلية/i.test(body)) {
      return 'captcha';
    }
    if (/consent\.google\./i.test(href) || qs('#L2AGLb') || qs('form[action*="consent"]')) { return 'consent'; }
    if (/قبل أن تتابع|قبل المتابعة إلى Google|before you continue/i.test(body)) { return 'consent'; }
    if (/error 5\d\d|server error|مشكلة في الوصول|this site can.t be reached|ERR_[A-Z_]+/i.test(title + ' ' + body)) {
      return 'error';
    }
    return 'serp';
  }
  var kind = detectKind();
  out.kind = kind;
  if (kind !== 'serp') { out.ok = true; out.at = Date.now(); return out; }

  /* ---------------- استبعادات ---------------- */
  var ADS = '#tads, #tadsb, #bads, #topads, #bottomads, [data-text-ad], .ads-visurl,'
    + '.commercial-unit-desktop-top, .commercial-unit-desktop-rhs, .cu-container, .uEierd';
  // بلوكات ميزات جوجل (أخبار/فيديو/صور) — مش نتايج ويب عضوية، ومش بتاخد رقم ترتيب
  var FEATURE = 'g-section-with-header, .related-question-pair, div[jsname="CpkPjb"],'
    + '#imagebox_bigimages, #imagebox_bigimages2';
  var GOOGLE_HOST = /(^|\.)google\.([a-z]{2,3}|com\.[a-z]{2}|co\.[a-z]{2})$/i;

  function closestSel(el, sel) {
    if (!el) { return null; }
    try { return el.closest ? el.closest(sel) : null; } catch (e) { return null; }
  }
  function isHidden(el, useLayout) {
    if (!el) { return true; }
    // ملاحظة: display:none على الأب بيخفي الابن — لازم نطلع لفوق مش نقرأ الابن بس
    var node = el;
    for (var up = 0; up < 7 && node; up++) {
      try {
        var view = d.defaultView;
        var cs = view && view.getComputedStyle ? view.getComputedStyle(node) : null;
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) { return true; }
      } catch (e) { /* تجاهل */ }
      node = node.parentElement;
    }
    if (useLayout !== false && O.layout === true && typeof el.getBoundingClientRect === 'function') {
      try {
        var r = el.getBoundingClientRect();
        if (r && r.width === 0 && r.height === 0) { return true; }
      } catch (e) { /* تجاهل */ }
    }
    return false;
  }

  /** فك رابط النتيجة: الـcite المعروض أولاً، وأخيرًا a.href أو /url?q= */
  function citeInfo(block, a) {
    var url = '';
    var display = '';
    var cite = qs('cite', block) || qs('[class*="VuuXrf"]', block);
    if (cite) {
      display = txt(cite);
      var m = display.match(/https?:\/\/[^\s\u203a>"]+/i);
      if (m) {
        url = m[0];
      } else {
        m = display.match(/(?:[a-z0-9\u0660-\u0669-]+\.)+[a-z]{2,}(?:\/[^\s\u203a]*)?/i);
        if (m) { url = 'https://' + m[0]; }
      }
    }
    if (!url && a && a.href && /^https?:/i.test(a.href) && !/\/(goto|url)\?/i.test(a.href)) { url = a.href; }
    if (!url && a && a.href && /\/goto\/?\?|\/url\/?\?/i.test(a.href)) {
      try {
        var uu = new URL(a.href);
        var q = uu.searchParams.get('q') || uu.searchParams.get('url');
        if (q && /^https?:/i.test(q)) { url = q; }
      } catch (e) { /* تجاهل */ }
    }
    if (!url && block) {
      var cands = qsa('a[href]', block);
      for (var i = 0; i < cands.length; i++) {
        var h2 = String(cands[i].href || '');
        if (!/^https?:/i.test(h2)) { continue; }
        if (/\/(goto|url)\?/i.test(h2)) {
          try {
            var u2 = new URL(h2);
            var q2 = u2.searchParams.get('q') || u2.searchParams.get('url');
            if (q2 && /^https?:/i.test(q2)) { url = q2; break; }
          } catch (e2) { /* تجاهل */ }
          continue;
        }
        if (GOOGLE_HOST.test(hostOf(h2))) { continue; }
        url = h2; break;
      }
    }
    return { url: url, display: display || url };
  }

  /** رقم عدّاد Serp Counter لو الإضافة دي مثبتة في بروفايل المتصفح (رقم جوجل الرسمي) */
  function readCounterPos(node) {
    var el = node;
    for (var up = 0; up < 4 && el; up++) {
      if (el.querySelector) {
        var cc = el.querySelector('.countme-serp-counter');
        if (cc) {
          var mm = String(cc.textContent || '').match(/\d+/);
          if (mm) { return parseInt(mm[0], 10); }
        }
      }
      el = el.parentElement;
    }
    return null;
  }

  function blockText(blk) {
    try { return String(blk.innerText || blk.textContent || '').replace(/\s+/g, ' ').slice(0, 600); } catch (e) { return ''; }
  }

  /* ---------------- القراءة ---------------- */
  var scope = qs('#rso') || qs('#search') || qs('main') || d.body;
  var anchors = qsa('a[href]', scope);
  var items = [];
  var seenKey = {};
  var seenBlock = [];
  var adsCount = 0;

  function alreadySeenBlock(blk) {
    for (var i = 0; i < seenBlock.length; i++) { if (seenBlock[i] === blk) { return true; } }
    return false;
  }

  for (var ai = 0; ai < anchors.length; ai++) {
    var a = anchors[ai];
    var h3 = null;
    try { h3 = a.querySelector('h3'); } catch (e) { h3 = null; }
    if (!h3) { continue; }

    var isAd = closestSel(a, ADS);
    if (isAd) { adsCount++; continue; }
    if (out.mode === 'structured' && closestSel(a, FEATURE)) { continue; }

    var blk = closestSel(a, 'div.g') || closestSel(a, 'div[data-hveid]')
      || closestSel(a, 'div.MjjYud') || closestSel(a, '.yuRUbf')
      || (a.parentElement || a);
    if (alreadySeenBlock(blk)) { continue; }

    // هندسة العنوان هي المقياس (زي عين الإضافة) — الرابط بيتقاس بالـCSS بس
    if (isHidden(h3, true) || isHidden(a, false)) { continue; }

    var info = citeInfo(blk, a);
    if (!info.url || !/^https?:/i.test(info.url)) { continue; }
    var host = hostOf(info.url);
    if (!host || GOOGLE_HOST.test(host) || /gstatic|googleusercontent|doubleclick|googlesyndication/i.test(host)) {
      continue;
    }

    var titleTxt = txt(h3);
    var key = info.url + '\n' + titleTxt.toLowerCase();
    if (seenKey[key]) { continue; }
    seenKey[key] = 1;
    seenBlock.push(blk);

    var sn = qs('.VwiC3b', blk) || qs('[data-sncf]', blk) || qs('.IsZvec', blk) || qs('.MUxGbd', blk) || qs('.lEBKkf', blk);
    items.push({
      url: info.url,
      host: host,
      title: titleTxt,
      snippet: txt(sn),
      text: blockText(blk),
      counterPos: readCounterPos(a)
    });
  }

  for (var ii = 0; ii < items.length; ii++) { items[ii].pos = ii + 1; }
  out.items = items;
  out.ok = true;
  out.total = items.length;
  out.adsCount = adsCount;
  out.counterBadges = qsa('.countme-serp-counter').length;

  /* ---------------- هل فيه صفحة تالية؟ ---------------- */
  out.hasNext = !!qs('a#pnnext') || !!qs('#pnnext') || !!qs('a[aria-label="الصفحة التالية"]');

  /* ---------------- AI Overview (علم ظهور فقط، مش ترتيب) ---------------- */
  var aiSel = 'ai-overview, #aiOverview, [data-attrid="aiOverview"],'
    + '[data-async-type="aiOverview"], div[jsname="VZbeH"], .w34xwb, .YhCVmd';
  var aiRoot = qs(aiSel);
  if (!aiRoot) {
    var heads = qsa('div[role="heading"], h2, h1, span');
    for (var hi = 0; hi < heads.length && hi < 200; hi++) {
      var ht = txt(heads[hi]);
      if (/^(نبذة الذكاء الاصطناعي|نبذة باستخدام الذكاء الاصطناعي|لمحة الذكاء الاصطناعي|AI Overview|نظرة عامة بالذكاء الاصطناعي|Overview from AI)$/i.test(ht)) {
        aiRoot = heads[hi].parentElement; break;
      }
    }
  }
  if (aiRoot) {
    // حرس: أي جذر جواه نتايج عضوية حقيقية (yuRUbf + h3) = مش بلوك AI
    var asOrganic = false;
    try { asOrganic = !!aiRoot.querySelector('div.g .yuRUbf h3, .yuRUbf h3'); } catch (e) { asOrganic = false; }
    if (!asOrganic && String(aiRoot.textContent || '').length > 40) {
      out.aiPresent = true;
      var aLinks = qsa('a[href^="http"]', aiRoot);
      for (var li = 0; li < aLinks.length && li < 40; li++) {
        var ah = hostOf(aLinks[li].href);
        if (ah && !GOOGLE_HOST.test(ah) && out.aiLinks.indexOf(ah) === -1) { out.aiLinks.push(ah); }
      }
    }
  }

  /* ---------------- تدقيق DOM الخام (v1.21.57 doctrine) ---------------- */
  var target = String(O.domain || '').trim();
  var all = qsa('a[href]');
  var hits = 0;
  var scanned = 0;
  var hostList = [];
  var seenHost = {};
  for (var xi = 0; xi < all.length && xi < 900; xi++) {
    var hh = String(all[xi].href || '');
    if (!/^https?:\/\//i.test(hh)) { continue; }
    var host2 = hostOf(hh);
    if (!host2 || GOOGLE_HOST.test(host2) || /gstatic|googleusercontent|googlesyndication|doubleclick/i.test(host2)) { continue; }
    scanned++;
    if (target && hostMatches(host2, target)) {
      hits++;
      if (!seenHost[host2]) { seenHost[host2] = 1; hostList.push(host2); }
    } else if (hostList.length < 40 && !seenHost[host2]) {
      seenHost[host2] = 1; hostList.push(host2);
    }
  }
  out.audit = { hits: hits, hosts: hostList.slice(0, 24), scanned: scanned };

  /* ---------------- بصمة المنطقة من فوتر جوجل ---------------- */
  try {
    var fb = qs('#fbar') || qs('#botbar') || qs('.tbos') || qs('footer');
    out.region = fb ? String(fb.textContent || '').replace(/\s+/g, ' ').slice(0, 200) : '';
  } catch (e) { out.region = ''; }

  out.stats = {
    h3: qsa('h3').length,
    yu: qsa('.yuRUbf').length,
    blocks: qsa('div.g').length,
    anchors: all.length
  };
  out.at = Date.now();
  return out;
}

/** تعبير CDP جاهز للتنفيذ في الصفحة */
export function readerExpression(opts) {
  return '(' + pageRead.toString() + ')(document, ' + JSON.stringify(opts || {}) + ')';
}
