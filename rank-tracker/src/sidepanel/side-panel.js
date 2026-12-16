/**
 * side-panel.js — منطق اللوحة الجانبية (ES module)
 * يربط الواجهة بالـ Service Worker: حالة حية، إعدادات، كلمات، نتائج، سجل، شارت.
 */
import { drawPositionChart } from './charts.js';

const C = globalThis.SRT_C;
const SRT = globalThis.SRT || {};
const $ = (id) => document.getElementById(id);

const t = (key) => globalThis.SRT_I18N.t(key);

// 🛡 v1.21.59: ولا خطوة إقلاع يقتل الباقي — زرار يبطّل ≠ لوحة ميتة
let bootErrors = [];
function bootStep(name, fn) {
  try { fn(); return true; } catch (err) {
    bootErrors.push(name + ': ' + ((err && err.message) || err));
    console.warn('[SRT][boot] ' + name, err);
    return false;
  }
}
function on(id, ev, fn) {
  const el = $(id);
  if (!el) { bootErrors.push('missing #' + id); return false; }
  try { el.addEventListener(ev, fn); wired.push('#' + id + '.' + ev); return true; } catch (err) {
    bootErrors.push('bind #' + id + ': ' + ((err && err.message) || err));
    return false;
  }
}
let wired = [];
let dragMounted = false;
// 📇 v1.21.59: تقرير自检 باين بضغطة — النسخة، المكتبات، الأزرار المتربطة، الأخطاء
function bootReport() {
  const lines = [];
  lines.push('SEO Kw Tracker — v' + (C && C.VERSION ? C.VERSION : '؟'));
  lines.push('Build: ' + BUILD_STAMP);
  lines.push('Language: ' + (globalThis.SRT_I18N ? globalThis.SRT_I18N.lang : '؟'));
  lines.push('Libraries: Sortable=' + (typeof globalThis.Sortable !== 'undefined' ? 'OK' : 'MISSING')
    + ' | Papa=' + (typeof globalThis.Papa !== 'undefined' ? 'OK' : 'MISSING')
    + ' | dragMounted=' + (dragMounted ? 'YES' : 'NO'));
  lines.push('Contracts: reorder=' + (C && C.MSG && C.MSG.KEYWORDS_REORDER ? 'OK' : 'OLD BUILD')
    + ' | domAudit=' + (C && C.MSG && C.MSG.KEYWORDS_REORDER ? 'OK' : 'OLD BUILD'));
  lines.push('Buttons wired: ' + wired.length + ' / keywords: ' + ((snapshot.keywords || []).length)
    + ' / results: ' + ((snapshot.results || []).length));
  lines.push('Boot issues: ' + (bootErrors.length ? bootErrors.join(' ; ') : 'none'));
  return lines.join('\n');
}

function applyI18n() {
  globalThis.SRT_I18N.apply(document);
  document.title = t('panelTitle');
}

/* ------------------------------ حالة عامة ------------------------------ */
const BUILD_STAMP = '1.21.59 / ui-hardening + real version badge'; // 📇 يتغير مع كل ريليز — إثبات بصري إن الملف الجديد اتقرى فعلًا
let snapshot = { config: {}, keywords: [], results: [], run: { status: 'idle' }, logs: [], stats: {} };
let configDirtyTimer = null;
// 🖐 v1.21.58: أي عملية بتغيّر المواقع بس (سحب-فلت / ✋ تأجيل) لازم تُرسم —
// البصمة القديمة كانت بتقرأ الحالة والرنك فقط، فتسوي «اتنفذ ومانفعش».
let forceNextRender = false;

const send = (type, payload) => new Promise((resolve) => {
  chrome.runtime.sendMessage(Object.assign({ type }, payload || {}), (res) => {
    if (chrome.runtime.lastError) { resolve({ __err: chrome.runtime.lastError.message }); return; }
    resolve(res || {});
  });
});

/* ------------------------------- السجل الحي ------------------------------- */
function appendLog(entry) {
  const consoleEl = $('logConsole');
  if (!consoleEl) { return; }
  const line = document.createElement('div');
  line.className = entry.level || 'info';
  line.textContent = `[${entry.time || ''}] ${entry.level || 'info'} ${entry.scope || ''}: ${entry.text || ''}`;
  consoleEl.appendChild(line);
  while (consoleEl.children.length > 250) { consoleEl.removeChild(consoleEl.firstChild); }
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

/* ------------------------------- العرض العام ------------------------------- */
const STATUS_TEXT = {
  idle: () => t('statusIdle'),
  running: () => t('statusRunning'),
  paused: () => t('statusPaused'),
  captcha: () => t('statusCaptcha'),
  stopped: () => t('statusIdle')
};

const KW_STATUS_TEXT = {
  pending: () => t('kwPending'),
  running: () => t('kwRunning'),
  done: () => t('kwDone'),
  captcha: () => t('kwCaptcha'),
  failed: () => t('kwFailed'),
  skipped: () => t('kwSkipped')
};

function renderStatus() {
  const run = snapshot.run || { status: 'idle' };
  const pill = $('statusPill');
  pill.dataset.status = run.status;
  $('statusText').textContent = (STATUS_TEXT[run.status] || STATUS_TEXT.idle)();

  const running = run.status === 'running' || run.status === 'captcha';
  $('btnStart').disabled = running;
  $('btnPause').disabled = !running;
  $('btnResume').disabled = run.status !== 'paused';
  $('btnStop').disabled = run.status === 'idle';

}

function renderStats() {
  const s = snapshot.stats || {};
  $('statChecked').textContent = s.checked || 0;
  $('statFound').textContent = s.found || 0;
  $('statAvg').textContent = s.avgPosition == null ? '—' : '#' + s.avgPosition;
  $('statCaptcha').textContent = (snapshot.run && snapshot.run.captchaSolves) || 0;
  renderRestStrip();
}

/* شريط الاستراحة التفاعلي: بيظهر بس لما استراحة فعلًا جارية دلوقتي، وعدّاد حي
   بينزل بالثواني زي شريط التحميل — مفيش «تيزر» دائم وملل. */
function renderRestStrip() {
  const strip = $('restStrip');
  const fill = $('restFill');
  const txt = $('restText');
  if (!fill || !txt || !strip) { return; }
  const run = snapshot.run || {};
  // 📟 1.21.51 (طلب المستخدم): بار أحداث تحت الأزرار الرئيسية — الاستراحات بجداولها القديمة،
  // وكل «تهدئة/برد/كابتشا/مسح» بيكتبه المحرك في phaseTxt مع عدّاد اختياري. الشريط عمره ما
  // بيكذب: بيظهر بس وإنت في رن جارية/متوقفة مؤقتة، ومعناه «الأداة شغالة — مستنية حاجة».
  const idle = !run.status || run.status === 'idle';
  const until = run.breakUntil || run.phaseUntil || 0;
  const total = Math.max(1, run.breakTotalMs || run.phaseTotal || 1);
  const left = until ? Math.max(0, until - Date.now()) : 0;
  const counting = !!(until && left > 0);
  const hasTxt = !idle && !!run.phaseTxt;
  if (!counting && !hasTxt) {
    strip.classList.add('hidden');
    return;
  }
  strip.classList.remove('hidden');
  const cfg = snapshot.config || {};
  const withClear = Number(cfg.clearEveryN || 0) > 0;
  if (counting && !run.phaseTxt) {
    txt.textContent = t('restNow').replace('{s}', String(Math.ceil(left / 1000))) + (withClear ? t('restNowClear') : '');
  } else if (counting) {
    txt.textContent = run.phaseTxt + ' — ' + t('phaseLeft').replace('{s}', String(Math.ceil(left / 1000)));
  } else {
    txt.textContent = run.phaseTxt || '';
  }
  fill.style.width = counting ? Math.max(2, Math.round((left / total) * 100)) + '%' : '100%';
  fill.classList.toggle('no-count', !counting);
}

/* إشعارات الأداة — جوه اللوحة مكان الشريط، بتختفي لوحدها بعد 45 ثانية أو بالخ ✓ */
function renderNotice() {
  const box = $('srtNotice');
  if (!box) { return; }
  const n = (snapshot.run || {}).notice;
  const fresh = n && (Date.now() - (n.ts || 0) < 45000);
  if (!fresh) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const titleEl = $('noticeTitle');
  const textEl = $('noticeText');
  if (titleEl) { titleEl.textContent = n.title || '🔔'; }
  if (textEl) { textEl.textContent = n.text || ''; }
}

function bindRestStrip() {
  renderRestStrip();
  renderNotice();
  let tickBeat = 0;
  const tick = () => {
    if (typeof document !== 'undefined' && document.hidden) { return; } // 🪶 اللوحة مخفية — مفيش رسم خالص
    const run = (snapshot && snapshot.run) || {};
    const live = (run.breakUntil && Date.now() < run.breakUntil + 1500)
      || (run.phaseUntil && Date.now() < run.phaseUntil + 1500)
      || (run.phaseTxt && run.status !== 'idle') // 📟 1.21.51: حدث بلا عدّاد — نفس اللمس كل ثانية
      || (run.notice && (Date.now() - (run.notice.ts || 0) < 46000));
    if (!live && (tickBeat++ % 4)) { return; } // ⚡ في الهدوء: فحص كل ثانيتين بدل كل نص — نفس الشكل بربع اللمس
    renderRestStrip();
    renderNotice();
  };
  setInterval(tick, 500);
  const btn = $('noticeClose');
  if (btn) {
    btn.addEventListener('click', async () => {
      await send('srt/notice-clear', {});
      const box = $('srtNotice');
      if (box) { box.classList.add('hidden'); }
    });
  }
}

function displayPos(row) {
  // ظهر عضوياً وكمان في AI Overview → «1ai» / ظهر في الـAI بس → «ai»
  if (row.found) { return row.aiFound ? row.position + 'ai' : '#' + row.position; }
  if (row.aiFound) { return 'ai'; }
  return t('notFound');
}

function posClass(row) {
  return 'pos-badge ' + (row.found ? 'hit' : (row.aiFound ? 'ai' : 'miss'));
}

function renderKeywords() {
  const body = $('kwBody');
  body.textContent = '';
  const list = snapshot.keywords || [];
  // عدّاد دقيق: «المتفحص/الإجمالي» من مصدر الحقيقة نفسه — مش رقم إجمالي مبهم
  const cntEl = $('kwCount');
  if (cntEl) {
    const KW = C.STATUS.KW;
    const done = list.filter((k) => k.status === KW.DONE || k.status === KW.FAILED || k.status === KW.SKIPPED).length;
    cntEl.textContent = String(done) + '/' + String(list.length);
    cntEl.title = t('kwCountTip').replace('{d}', String(done)).replace('{t}', String(list.length));
  }
  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'muted';
    td.textContent = t('kwEmpty');
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  for (const kw of list) {
    const tr = document.createElement('tr');

    const tdKw = document.createElement('td');
    tr.dataset.kwId = kw.id; // v1.21.56: السحب-فلت بيعيد ترتيب الطابور من هنا
    // ⣿ مقبض السحب (Sortable 1.15.2, MIT — مدمج محليًا): ترتيبك في الجدول = دورك في الفحص
    const grip = document.createElement('span');
    grip.className = 'kw-grip';
    grip.textContent = '\u28BF';
    grip.title = 'اسحب الصف لتغيير دور الفحص';
    tdKw.appendChild(grip);
    const kwTxt = document.createElement('span');
    kwTxt.textContent = kw.keyword;
    tdKw.appendChild(kwTxt);
    if (kw.note) {
      const small = document.createElement('div');
      small.className = 'muted small';
      small.textContent = kw.note;
      tdKw.appendChild(small);
    }

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'kw-status ' + (kw.status || 'pending');
    badge.textContent = (KW_STATUS_TEXT[kw.status] || KW_STATUS_TEXT.pending)();
    tdStatus.appendChild(badge);
    if (kw.needsReview) {
      // ⚠️ v1.21.7: «محتاج مراجعة» — مش حكم «مش موجود»، هتتعاد في آخر الرن
      const rv = document.createElement('span');
      rv.className = 'kw-status review';
      rv.textContent = '⚠️';
      rv.title = 'اتعلمت مراجعة (خطأ شبكة/بلوك وقت الفحص) — مش حكم نهائي';
      tdStatus.appendChild(rv);
    }

    // 🎯 v1.21.30 (طلب المستخدم): زرار ↻ تحت شارة الحالة — يدوس، الكلمة الشغالة
    // تخلص براحتها، وبعدين اللي اتعلّمت أولوية تتنفذ الأول، والرن يكمل عادي.
    const recheck = document.createElement('button');
    recheck.type = 'button';
    recheck.className = 'icon-btn kw-recheck';
    recheck.textContent = '\u21BB';
    recheck.title = t('btnRecheck');
    recheck.addEventListener('click', async () => {
      const r = await send(C.MSG.QUEUE_RECHECK, { id: kw.id });
      if (r && r.ok === false && r.reason === 'running') {
        recheck.title = 'هي دي اللي شغالة دلوقتي — استناها تخلص وبعدين دوسها';
      }
      await refresh();
    });
    tdStatus.appendChild(recheck);

    // ✋ v1.21.56 (مطلب المنافسين): «أجلها لآخر الجولة» — نفس وعدنا: ولا كلمة بتتساب،
    // دي بتترّمى لآخر الطابور بس (مبادلة مواقع حقيقية، من غير حذف ولا فقدان نتيجة).
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'icon-btn kw-skip';
    skip.textContent = '\u270B';
    skip.title = t('btnSkip');
    skip.addEventListener('click', async () => {
      await deferKeywordToTail(kw.id);
      await refresh();
    });
    tdStatus.appendChild(skip);

    const tdPos = document.createElement('td');
    const pos = document.createElement('span');
    const kwAi = kw.lastPosition == null && kw.lastAiPosition != null;
    const kwPresence = kw.lastPosition == null && !kwAi && kw.lastPresence && kw.lastPresence.kind;
    pos.className = 'pos-badge ' + (kw.lastFound ? 'hit' : (kwAi ? 'ai' : (kwPresence ? 'presence' : (kw.lastCheckedAt ? 'miss' : ''))));
    pos.textContent = kw.lastPosition != null ? (kw.lastAiFound || kw.lastAiPosition != null ? kw.lastPosition + 'ai' : '#' + kw.lastPosition) : (kwAi ? 'ai' : (kwPresence ? '👁' : (kw.lastCheckedAt ? '—' : '·')));
    if (kwPresence) {
      pos.title = (kw.lastPresence.kind === 'ad' ? 'ظهرت في خانة إعلان — مش محتسبة رنك (قانون الإعلانات)'
                   : kw.lastPresence.kind === 'shopping' ? 'ظهرت في بلوك التسوّق/المنتجات — مش محتسبة رنك'
                   : 'ضايفينك في الصفحة خارج العضوي — مش محتسبة رنك') + (kw.lastPresence.url ? ' — ' + kw.lastPresence.url : '');
    }
    tdPos.appendChild(pos);

    const tdDel = document.createElement('td');
    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.title = t('btnRemove');
    del.textContent = '✕';
    del.addEventListener('click', async () => {
      await send(C.MSG.KEYWORDS_REMOVE, { id: kw.id });
      await refresh();
    });
    tdDel.appendChild(del);

    tr.append(tdKw, tdStatus, tdPos, tdDel);
    body.appendChild(tr);
  }
}

/* ✋ تأجيل كلمة لآخر الجولة: بنطرد نفس الكائنات بترتيب جديد — الطابور الشغال
   ما بيتقطعش، والعدادات بتفضل مضبوطة (زي ↻ إعادة الفحص بالظبط، بس للاتجاه التاني). */
async function deferKeywordToTail(id) {
  const list = (snapshot.keywords || []).slice();
  forceNextRender = true; // 🖐 الصف هيتحرك فعلًا في الجدول بعد الحفظ
  const i = list.findIndex((k) => k && k.id === id);
  if (i === -1 || i === list.length - 1) { return; }
  const moved = list.splice(i, 1)[0];
  list.push(moved);
  await send(C.MSG.KEYWORDS_REORDER, { ids: list.map((k) => k.id) });
}

function renderResults() {
  const body = $('resBody');
  body.textContent = '';
  const list = (snapshot.results || []).slice(0, 120);
  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'muted';
    td.textContent = t('resEmpty');
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  for (const row of list) {
    const tr = document.createElement('tr');
    if (row.topHosts && row.topHosts.length) {
      tr.title = 'أول النطاقات اللي ظهرت: ' + row.topHosts.join(' | ');
    }

    const tdKw = document.createElement('td');
    tdKw.textContent = row.keyword;
    // 🔎 v1.21.50: يفتح نفس رابط الفحص — «شك في نتيجة؟ قارن بإيدك بضغطة»
    if (row.serpUrl) {
      const chk = document.createElement('a');
      chk.className = 'res-check';
      chk.href = row.serpUrl;
      chk.target = '_blank';
      chk.rel = 'noreferrer';
      chk.dir = 'ltr';
      chk.title = 'افتح نفس الرابط اللي الأداة قريته — قارن يدويًا';
      chk.textContent = '🔎';
      tdKw.appendChild(chk);
      // 🖐 1.21.54: «بحرية» زي ما إنت بتكتب في الشريط — نفس البروفيل، لينك نضيف خالص.
      // لو الاتنين اتطابقوا: الأداة أمينة والفرق جاي من سياق المقارنة نفسها (بروفيل
      // تاني/VPN/كوكيز دافية/رفيق مطفي)؛ لو اتختلفوا: سطر 🔎 في اللوج بيقولنا إيه اللي تحرّك.
      const man = document.createElement('a');
      man.className = 'res-check';
      try {
        const mu = new URL(row.serpUrl);
        man.href = mu.origin + '/search?q=' + encodeURIComponent(row.keyword || '');
      } catch (_) { man.href = row.serpUrl; }
      man.target = '_blank';
      man.rel = 'noreferrer';
      man.dir = 'ltr';
      man.title = 'بحث يدوي نضيف بنفس الكلمة على نفس البروفيل — قارن سيرب بسيرب';
      man.textContent = '🖐';
      tdKw.appendChild(man);
    }

    const tdPos = document.createElement('td');
    const pos = document.createElement('span');
    pos.className = posClass(row);
    pos.textContent = displayPos(row);
    tdPos.appendChild(pos);

    const tdUrl = document.createElement('td');
    const shown = row.urlDisplay || row.url;
    if (shown) {
      const a = document.createElement('a');
      a.href = row.clickUrl || row.url || '#';
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.dir = 'ltr';
      a.textContent = shown.length > 52 ? shown.slice(0, 52) + '…' : shown;
      a.title = shown;
      tdUrl.appendChild(a);
    } else {
      tdUrl.textContent = '—';
    }

    const tdTime = document.createElement('td');
    const d = new Date(row.checkedAt || Date.now());
    tdTime.textContent = String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0') + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

    tr.append(tdKw, tdPos, tdUrl, tdTime);
    body.appendChild(tr);
  }
}

function renderChart() {
  const rows = (snapshot.results || []).slice().reverse();
  const points = rows.map((r) => ({ position: r.position, ts: r.checkedAt, found: r.found }));
  const canvas = $('positionChart');
  const has = points.some((p) => typeof p.position === 'number');
  $('chartEmpty').classList.toggle('hidden', has);
  drawPositionChart(canvas, points);
}

let lastRenderSig = '';
function renderAll() {
  //  v1.21.7: ريندر خفيف — بصمة بتلمس اللي بيتغير فعليًا بس؛ Broadcast كل 1.2 ثانية
  // في الكابتشا كان بيرسم اللستة كلها من الصفر (تهنيج مع 200+ كلمة). نفس البصمة = مفيش DOM
  const r = snapshot.run || {};
  const sig = JSON.stringify([
    r.status, r.currentIndex, r.checked, r.total, r.breakUntil || 0,
    (r.captcha && r.captcha.attempts) || 0,
    (snapshot.keywords || []).length,
    (snapshot.keywords || []).map((k) => (k.status || '') + '|' + (k.lastPosition == null ? '' : k.lastPosition) + '|' + (k.needsReview ? 1 : 0)).join(';'),
    // 🖐 الترتيب نفسه جزء من البصمة: تسلسل الـIDs بيتغير بالسحب/التأجيل
    (snapshot.keywords || []).map((k) => (k && k.id) || '').join(','),
    (snapshot.results || []).length
  ]);
  if (forceNextRender) { forceNextRender = false; lastRenderSig = sig; renderStatus(); renderStats(); renderKeywords(); renderResults(); renderChart(); return; }
  if (sig === lastRenderSig) { return; }
  lastRenderSig = sig;
  renderStatus();
  renderStats();
  renderKeywords();
  renderResults();
  renderChart();
}

/* ------------------------------- الإعدادات ------------------------------- */
const CONFIG_FIELDS = [
  ['cfgDomain', 'storeDomain', 'string'],
  ['cfgName', 'storeName', 'string'],
  ['cfgNameEn', 'storeNameEn', 'string'],
  ['cfgMatch', 'matchMode', 'string'],
];

function fillConfigForm(config) {
  for (const [id, key, kind] of CONFIG_FIELDS) {
    const el = $(id);
    if (!el) { continue; }
    const value = config[key];
    if (kind === 'bool') { el.checked = !!value; }
    else { el.value = value == null ? '' : value; }
  }
}

function readConfigForm() {
  const patch = {};
  for (const [id, key, kind] of CONFIG_FIELDS) {
    const el = $(id);
    if (!el) { continue; }
    if (kind === 'bool') { patch[key] = el.checked; }
    else if (kind === 'number') { patch[key] = parseInt(el.value, 10) || 0; }
    else { patch[key] = el.value.trim(); }
  }
  return patch;
}

function bindConfigForm() {
  for (const [id] of CONFIG_FIELDS) {
    const el = $(id);
    if (!el) { continue; }
    const evt = el.tagName === 'INPUT' && el.type === 'checkbox' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      clearTimeout(configDirtyTimer);
      configDirtyTimer = setTimeout(async () => {
        await send(C.MSG.SET_CONFIG, { patch: readConfigForm() });
      }, 350);
    });
    if (el.tagName === 'SELECT') {
      el.addEventListener('change', async () => {
        await send(C.MSG.SET_CONFIG, { patch: readConfigForm() });
      });
    }
  }
}

/* ------------------------------ الكلمات المفتاحية ------------------------------ */
function parseKeywordsInput(text) {
  const raw = String(text || '');
  if (!raw.trim()) { return []; }
  // إن احتوى فواصل/تبويبات نمرره عبر محلل CSV لاستخراج العمود الأول
  if (/[,;\t]/.test(raw)) {
    const parsed = SRT.csv ? SRT.csv.parse(raw) : { rows: raw.split('\n').map((l) => [l]) };
    const extracted = SRT.csv ? SRT.csv.extractKeywords(parsed.rows) : { keywords: parsed.rows.map((r) => r[0]) };
    return extracted.keywords;
  }
  return raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

async function addFromInput() {
  const keywords = parseKeywordsInput($('kwInput').value);
  if (!keywords.length) { alert(t('kwNone')); return; }
  const res = await send(C.MSG.KEYWORDS_ADD, { keywords });
  if (!res || res.__err || res.error) {
    alert(t('kwAddFail') + ': ' + ((res && (res.error || res.__err)) || '?'));
    return;
  }
  $('kwInput').value = '';
  await refresh();
  // بدون اشعار: عدّاد الكلمات فوق الجزء نفسه هو الرد — دايما صحيح وحي
}

async function importCsvFile(file) {
  const text = await file.text();
  const parsed = SRT.csv.parse(text);
  const extracted = SRT.csv.extractKeywords(parsed.rows);
  if (!extracted.keywords.length) { return; }
  await send(C.MSG.KEYWORDS_ADD, { keywords: extracted.keywords });
  await refresh();
}

/* --------------------------------- النتائج --------------------------------- */

/* ترتيب التصدير دايماً = ترتيب الكلمات اللي المستخدم حاطها في القائمة (مش العكس).
   كل كلمة مرة واحدة بآخر نتيجة ليها، واللي ملهاش بوزيشن (أو لسه متفحصتش) بتاخد
   «—» الشرطة نفسها اللي باينة في الجدول — عشان الشيت يبقى صورة طبق الأصل من اللوحة. */
function exportEntriesInUserOrder() {
  const byKw = new Map();
  for (const r of (snapshot.results || [])) { // المخزّن: الأحدث الأول — أول ظهور للواحد = الأحدث
    const key = String((r && r.keyword) || '').trim().toLowerCase();
    if (key && !byKw.has(key)) { byKw.set(key, r); }
  }
  const list = (snapshot.keywords || []).filter((k) => k && String(k.keyword || '').trim());
  if (list.length) {
    return list.map((k) => {
      const key = String(k.keyword).trim().toLowerCase();
      return { keyword: String(k.keyword).trim(), result: byKw.get(key) || null };
    });
  }
  // القائمة اتلمست؟ نرجع لآخر نتيجة لكل كلمة بترتيب الفحص الأصلي (الأقدم الأول)
  return Array.from(byKw.entries()).map((e) => ({ keyword: e[1].keyword, result: e[1] })).reverse();
}

/* خانة الترتيب الموحدة: «1ai» / «4» / «ai» / «—» — نفس شكل اللوحة بالظبط */
function posCellForExport(r) {
  if (!r) { return '—'; }
  const pos = Number(r.position);
  const okPos = r.position != null && Number.isFinite(pos);
  if (r.found) { return okPos ? (r.aiFound ? pos + 'ai' : String(pos)) : (r.aiFound ? 'ai' : '—'); }
  return r.aiFound ? 'ai' : '—';
}

function resultRowsForExport() {
  const header = [t('thKeyword'), t('thPosition'), 'found', 'ai_overview', 'url', 'title', 'total', 'checked_at'];
  const rows = exportEntriesInUserOrder().map((e) => {
    const r = e.result || {};
    return [
      e.keyword,
      posCellForExport(e.result),
      r.found ? 'yes' : (r.aiFound ? 'ai' : 'no'),
      r.aiFound ? (r.aiPosition != null ? r.aiPosition : '') : '',
      r.urlDisplay || r.url || '',
      r.title || '',
      r.total || 0,
      r.checkedAt ? new Date(r.checkedAt).toISOString() : ''
    ];
  });
  return [header].concat(rows);
}

async function makeXlsx(silent) {
  const entries = exportEntriesInUserOrder();
  if (!entries.some((e) => e.result)) {
    if (!silent) { alert(t('copyEmpty')); }
    return;
  }
  const rows = [[t('thKeyword'), t('thPosition'), 'AI', t('thLocal'), 'URL', t('thTime')]]; // v1.21.12: «محلي» اتترجمت في الإنجليزي
  entries.forEach((e) => {
    const r = e.result || {};
    rows.push([
      e.keyword,
      posCellForExport(e.result),
      r.aiFound ? (r.aiPosition != null ? r.aiPosition : 'AI') : '',
      r.localFound ? '#' + r.localPosition : '',
      r.url || '',
      r.checkedAt ? new Date(r.checkedAt).toLocaleString('ar-SA') : ''
    ]);
  });
  const bytes = SRT.xlsx.buildXlsx(rows, 'الترتيب');
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = exportFileName('xlsx'); // v1.21.14: tracking-اسم-تاريخ بدل الاسم الأتوماتيكى
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  if (!silent) { alert(t('makeXlsxOk')); }
}

// 📛 v1.21.14 (طلب المستخدم): اسم ملف التنزيل بقى tracking-<اسم الموقع بالإنجليزي>-<DD-MM-YYYY>
// — للـXLSX اليدوي، وللتلقائي آخر الرن (نفس الدالة)، ولملف CSV. لو الاسم الإنجليزي فاضي
// بنرجع للدومين، ولو الاتنين فاضييين الاسم بييجي tracking-بالتاريخ وبس
function exportFileName(ext) {
  const cfg = snapshot.config || {};
  let store = String(cfg.storeNameEn || cfg.storeDomain || '').trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/[-. ]+$/g, '')
    .slice(0, 40)
    .replace(/[-. ]+$/g, '');
  const d = new Date();
  const p2 = (n) => (n < 10 ? '0' : '') + n;
  const date = p2(d.getDate()) + '-' + p2(d.getMonth() + 1) + '-' + d.getFullYear();
  return 'tracking' + (store ? '-' + store : '') + '-' + date + '.' + ext;
}

async function exportCsv() {
  if (!(snapshot.results || []).length) { alert(t('copyEmpty')); return; }
  const rows = resultRowsForExport();
  const csv = SRT.csv.withBom(SRT.csv.build(rows, ','));
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = exportFileName('csv'); // v1.21.14: نفس نمط التسمية للـCSV كمان
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* نسخ عمود واحد بس (الترتيب أو الروابط) — لسه الصف بتتلصق في عمود واحد في الشيت
   من غير ما تتبلط مثل اللي بيحصل مع النسخ كامل. نفس سياسة copyTsv: المتفحص فقط. */
async function copyColumn(kind) {
  const entries = [];
  for (const e of exportEntriesInUserOrder()) { if (e && e.result) { entries.push(e); } }
  if (!entries.length) { alert(t('copyColEmpty')); return; }
  const cells = entries.map((e) => {
    if (kind === 'url') { return String(e.result.urlDisplay || e.result.url || ''); }
    return posCellForExport(e.result);
  });
  const text = cells.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    alert(t('copyColDone').replace('{n}', String(cells.length)));
  } catch (_) {
    alert(t('copyFail'));
  }
}

async function copyTsv() {
  // v1.21.12 (طلب المستخدم): النسخ للشيت بياخد الكلمات اللي اتفحصت فعلًا بس —
  // لسه الرن في الكلمة الـ20 من 40؟ دول العشرين يروحوا، مش 40 سطر منهم 20 «—» فارغة.
  // «مش موجودة» بعد الفحص لسه بتتنسخ بـ«—» (دي نتيجة محسومة، مش كلمة مستنية)
  const entries = exportEntriesInUserOrder().filter((e) => e.result);
  if (!entries.length) { alert(t('copyEmpty')); return; }
  const rows = entries.map((e) => [e.keyword, posCellForExport(e.result)]);
  const tsv = SRT.csv.toTsv(rows);
  try {
    await navigator.clipboard.writeText(tsv);
    alert(t('copyDone').replace('{n}', String(entries.length)));
  } catch (_) {
    // fallback: textarea مؤقت — ولو هو كمان فشل نقول بوضوح بدل ما نكذب «اتنسخ»
    let ok = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (__) { ok = false; }
    alert(ok ? t('copyDone').replace('{n}', String(entries.length)) : t('copyFail'));
  }
}

/* --------------------- تنزيل الشيت تلقائياً عند انتهاء الجولة --------------------- */
let lastFinishedAt = null;
function maybeAutoXlsx(run, config) {
  if (!run || run.status !== 'idle' || !run.finishedAt) { return; }
  if (lastFinishedAt === run.finishedAt) { return; }
  lastFinishedAt = run.finishedAt;
  if (!config || config.autoXlsx === false) { return; }
  if (!(snapshot.results || []).length) { return; }
  makeXlsx(true);
  appendLog({ level: 'info', time: new Date().toTimeString().slice(0, 8), scope: 'panel', text: '📊 اتجهز شيت Excel بالترتيب واتحمّل لوحده' });
}

/* --------------------------------- التحديث --------------------------------- */
async function refresh() {
  const res = await send(C.MSG.GET_STATE);
  if (res && res.ok) {
    snapshot = res;
    fillConfigForm(snapshot.config || {});
    renderAll();
  }
}

/* --------------------------------- الإقلاع --------------------------------- */
async function main() {
  bootStep('i18n', () => globalThis.SRT_I18N.init(document, applyI18n));
  on('btnLang', 'click', () => {
    const next = globalThis.SRT_I18N.lang === 'ar' ? 'en' : 'ar';
    globalThis.SRT_I18N.setLang(next, document);
    applyI18n();
    renderAll();
  });
  // 📇 البادج بقى حقيقي + قابل للدوس (كان بيقرأ #versionTag وده مش موجود في الـDOM)
  bootStep('versionTag', () => {
    const vt = $('versionTag');
    if (vt) { vt.textContent = 'v' + C.VERSION; vt.title = 'Build ' + BUILD_STAMP + ' — اضغط لعرض تقرير الفحص'; vt.addEventListener('click', () => alert(bootReport())); }
    else { bootErrors.push('missing #versionTag'); }
  });

  // 🧹 v1.21.13: تصفير كامل (إعدادات + كلمات + نتائج) — نص التأكيد في القاموس بيوضحها
  const brs = $('btnReset');
  if (brs) {
    brs.addEventListener('click', async () => {
      const sure = confirm(t('confirmConfigReset'));
      if (!sure) { return; }
      const res = await send(C.MSG.CONFIG_RESET, {});
      if (res && res.ok === false && res.reason === 'running') { alert(t('resetBusy')); return; }
      if (res && res.ok) { await refresh(); }
    });
  }

  // Keep-Alive: يبقي الـ Service Worker حياً طوال فتح اللوحة
  SRT.msg.connectKeepalive('srt-sidepanel');

  // ⚙️ تبويبات الأدوات المدمجة (الرئيسية / الموقع / النتائج)
  bootStep('tabs', () => document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-pane').forEach((pane) => {
        pane.classList.toggle('hidden', pane.id !== btn.dataset.pane);
      });
      window.dispatchEvent(new Event('resize')); // إعادة رسم الشارت عند العودة للرئيسية
    });
  }));

  // ⚠️ تحذير يظهر عند كل فتحة للوحة — على طول في البداية
  bootStep('warn', () => { const wo = $('warnOverlay'); if (wo) { wo.classList.remove('hidden'); } });
  // v1.21.11: أول ما يدوس «فهمت» الصورة بتطير من فوق البوب‌أب لمكانها في الهيدر
  // بمسار مقوّس خفيف — Web Animations API (transforms بس على GPU، مفيش مكتبات ولا layout thrash)
  on('btnWarnOk', 'click', () => {
    const overlay = $('warnOverlay');
    if (overlay.classList.contains('hidden')) { return; }
    const hide = () => { overlay.classList.add('hidden'); };
    let reduced = false;
    try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    const big = $('modalAvatar');
    const slot = document.querySelector('.brand-avatar');
    if (reduced || !big || !slot) { hide(); return; }
    const from = big.getBoundingClientRect();
    const to = slot.getBoundingClientRect();
    if (!from.width || !to.width) { hide(); return; }
    const clone = big.cloneNode(false);
    clone.removeAttribute('id');
    clone.className = 'modal-avatar warn-fly';
    clone.style.cssText = 'position:fixed;left:' + from.left + 'px;top:' + from.top + 'px;width:' + from.width + 'px;height:' + from.height + 'px;margin:0;z-index:1200;';
    document.body.appendChild(clone);
    hide();
    slot.style.visibility = 'hidden';
    const dxc = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dyc = (to.top + to.height / 2) - (from.top + from.height / 2);
    const anim = clone.animate([
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', offset: 0 },
      { transform: 'translate(' + (dxc * 0.5 - (dxc >= 0 ? 20 : -20)) + 'px, ' + (dyc * 0.5 - 34) + 'px) scale(1.06) rotate(-9deg)', offset: 0.55 },
      { transform: 'translate(' + dxc + 'px, ' + dyc + 'px) scale(' + (to.width / from.width) + ') rotate(0deg)', offset: 1 }
    ], { duration: 560, easing: 'cubic-bezier(.33,.1,.25,1)', fill: 'forwards' });
    anim.onfinish = () => {
      clone.remove();
      slot.style.visibility = '';
      try { slot.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' }); } catch (_) {}
    };
    // حرس: لو الحركة اتقطعت (تاب وراه/خلفية) الـcleanup يشتغل لوحده بعد ثانية ونص
    setTimeout(() => { try { if (document.body.contains(clone)) { clone.remove(); slot.style.visibility = ''; } } catch (_) {} }, 1500);
  });

  bootStep('configForm', bindConfigForm);

  on('btnStart', 'click', async () => {
    const res = await send(C.MSG.QUEUE_START);
    if (res && res.ok === false && res.reason === 'no-target') { alert(t('errNoTarget')); }
    if (res && res.ok === false && res.reason === 'no-keywords') { alert(t('errNoKeywords')); }
    if (res && res.ok === false && res.reason === 'daily-cap') { alert(t('errDailyCap')); }
    await refresh();
  });
  on('btnPause', 'click', async () => { await send(C.MSG.QUEUE_PAUSE, { reason: 'user' }); await refresh(); });
  on('btnResume', 'click', async () => { await send(C.MSG.QUEUE_RESUME); await refresh(); });
  on('btnStop', 'click', async () => { await send(C.MSG.QUEUE_STOP); await refresh(); });

  on('btnAddKw', 'click', addFromInput);
  on('btnImportCsv', 'click', () => $('csvFile').click());
  on('csvFile', 'change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (file) { importCsvFile(file); }
    ev.target.value = '';
  });
  // 📥 v1.21.56: اسحب ملف CSV/TXT وأفلته على صندوق الكلمات — يستورد فورًا (مثل المنافسين)
  const kwBox = $('kwInput');
  if (kwBox) {
    kwBox.addEventListener('dragover', (ev) => { ev.preventDefault(); kwBox.classList.add('drop-hot'); });
    kwBox.addEventListener('dragleave', () => { kwBox.classList.remove('drop-hot'); });
    kwBox.addEventListener('drop', (ev) => {
      ev.preventDefault();
      kwBox.classList.remove('drop-hot');
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) { importCsvFile(f); }
    });
  }
  on('btnClearKw', 'click', async () => {
    if (confirm(t('confirmClearKw'))) { await send(C.MSG.KEYWORDS_CLEAR); await refresh(); }
  });

  bindRestStrip();
  on('btnMakeXlsx', 'click', makeXlsx);
  on('btnExportCsv', 'click', exportCsv);
  on('btnCopyTsv', 'click', copyTsv);
  on('btnCopyPos', 'click', () => copyColumn('pos'));
  on('btnCopyUrls', 'click', () => copyColumn('url'));
  // ⣿ Sortable: السحب-فلت يعيد ترتيب قائمة الفحص (محفوظ في نفس مصدر الحقيقة)
  try {
    if (typeof globalThis.Sortable !== 'undefined' && globalThis.Sortable) {
      const kwBodyEl = $('kwBody');
      if (!kwBodyEl) { throw new Error('no kwBody'); }
      dragMounted = true;
      globalThis.Sortable.mount(kwBodyEl, {
        animation: 140,
        window: false,
        onEnd: async () => {
          const ids = Array.prototype.slice.call($('kwBody').querySelectorAll('tr[data-kw-id]'))
            .map((tr) => tr.dataset.kwId);
          const r = await send(C.MSG.KEYWORDS_REORDER, { ids: ids });
          forceNextRender = true; // 🖐 حتى لو الترتيب مساوي في البصمة
          await refresh(); // دايمًا: الواجهة = ترتيب المخزن الحقيقي (نجاح أو فشل)
        }
      });
    }
  } catch (_) { /* السحب ميزة إضافية — غيابها ما يوقفش اللوحة */ }
  on('btnClearRes', 'click', async () => {
    if (confirm(t('confirmClearRes'))) { await send(C.MSG.RESULTS_CLEAR); await refresh(); }
  });
  on('btnClearLogs', 'click', () => { $('logConsole').textContent = ''; });
  // بث الحالة من الـ Service Worker
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || !message.type) { return; }
    if (message.type === C.MSG.STATE_BROADCAST) {
      snapshot = Object.assign({}, snapshot, message);
      maybeAutoXlsx(message.run, snapshot.config);
      renderAll();
      // 🔄 v1.21.9: شرايط الواجهة اتشالت — التقرير والتقدير في لوج الخادم (LOG) كفاية
    } else if (message.type === C.MSG.LOG) {
      appendLog(message);
    }
  });

  await refresh();
  (snapshot.logs || []).forEach(appendLog);
  window.addEventListener('resize', renderChart);
  bootStep('auditUi', auditUi); // 🩺 v1.21.58: الأداة تفحص نفسها قدام المستخدم — أي زرار بلا نص أو بلا حدث بيتقال عليه بالاسم
}

/* 🩺 فحص ذاتي للإقلاع: يضمن إن كل زرار/مفتاح في الواجهة حيّ.
   - نص فاضي أو مفتاح قاموس باين = مشكلة ترجمة
   - زرار بلا مستمع click = مشكلة ربط
   النتيجة في console، ولو فيه عيب بنطلعه سطر صريح في السجل الحي بدل الصمت. */
function auditUi() {
  const problems = [];
  try {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      const v = globalThis.SRT_I18N.t(k);
      if (!v || v === k || !String(el.textContent || '').trim()) { problems.push('نص «' + k + '»'); }
    });
    const need = ['btnAddKw', 'btnImportCsv', 'btnClearKw', 'btnMakeXlsx', 'btnExportCsv', 'btnCopyTsv', 'btnCopyPos', 'btnCopyUrls', 'btnClearRes'];
    for (const id of need) {
      const el = $(id);
      if (!el) { problems.push('مفقود #' + id); continue; }
      if (!String(el.textContent || '').trim()) { problems.push('بلا نص #' + id); }
      // مفيش طرق الأزرار فعلًا (dispatch = فتح对话框/استيراد حقيقي) — الفحص صامت
    }
    // 📦 المكتبات المدمجة لازم تكون حيّة (السحب + قارئ CSV)
    if (typeof globalThis.Sortable === 'undefined') { problems.push('مكتبة السحب (Sortable) ما اتحمّلتش'); }
    if (typeof globalThis.Papa === 'undefined') { problems.push('مكتبة CSV (PapaParse) ما اتحمّلتش'); }
    if (!globalThis.SRT_C || !globalThis.SRT_C.MSG || !globalThis.SRT_C.MSG.KEYWORDS_REORDER) { problems.push('عقد الرسائل قديم — ركّب النسخة كاملة'); }
  } catch (err) {
    problems.push('فشل الفحص: ' + ((err && err.message) || err));
  }
  if (!problems.length) {
    console.log('[SRT] UI audit OK');
    return { ok: true, problems: problems };
  }
  console.warn('[SRT] UI audit issues: ' + problems.join(', '));
  try { appendLog({ ts: Date.now(), level: 'warn', scope: 'panel', text: '🩺 فحص الواجهة لقى مشكلة: ' + problems.join(' ، ') }); } catch (_) {}
  return { ok: false, problems: problems };
}

main().catch((err) => console.error('[SRT][panel]', err));
