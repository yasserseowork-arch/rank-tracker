'use strict';
/* واجهة التطبيق — فانيلا JS، مفيش أي مكتبة خارجية ولا CDN. */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));

const PHASES = {
  '': 'جاهز',
  start: 'بدء الكلمة',
  navigate: 'فتح صفحة البحث',
  'next-page': 'تقليب الصفحة',
  reading: 'قراءة النتائج',
  'auto-captcha': 'بحل التحقق تلقائيًا',
  consent: 'صفحة الموافقة',
  cooldown: 'مهلة بشرية',
  done: 'خلص',
  paused: 'متوقف مؤقتًا'
};

const STATUS_AR = {
  idle: 'جاهز',
  running: 'شغّال',
  paused: 'متوقف مؤقتًا',
  'waiting-human': 'مستني حلك',
  stopped: 'متوقف',
  done: 'خلص الفحص'
};

const app = {
  config: {},
  snapshot: { status: 'idle', index: -1, total: 0, results: [] },
  results: [],
  summary: {},
  browser: { connected: false },
  cfgLoaded: false
};

/* ------------------------------ أدوات ------------------------------ */

async function api(path, body, method) {
  const opts = { method: method || (body ? 'POST' : 'GET'), headers: {} };
  if (body) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  let json = {};
  try { json = await res.json(); } catch (_) { json = {}; }
  if (!res.ok || json.ok === false) {
    throw new Error(json.error || ('خطأ ' + res.status));
  }
  return json;
}

function toast(msg, kind) {
  const d = document.createElement('div');
  d.className = 'toast ' + (kind || '');
  d.textContent = msg;
  $('#toastWrap').appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .25s'; }, 3200);
  setTimeout(() => d.remove(), 3600);
}

function fmtSec(ms) {
  const s = Math.max(0, ms) / 1000;
  return s < 60 ? s.toFixed(1) + ' ث' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
}

function clock(ts) {
  try {
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
      + ':' + String(d.getSeconds()).padStart(2, '0');
  } catch (_) { return ''; }
}

/* ------------------------------ الإعدادات ------------------------------ */

function fillConfig(cfg) {
  app.config = cfg || {};
  app.cfgLoaded = true;
  $('#domainInput').value = cfg.storeDomain || '';
  $('#domainPathInput').value = cfg.storeDomainPath || '';
  $('#nameInput').value = cfg.storeName || '';
  $('#nameEnInput').value = cfg.storeNameEn || '';
  $('#modeSelect').value = cfg.matchMode || 'domain';
  $('#depthSelect').value = String(cfg.depth || 100);
  $('#delayInput').value = String((Number(cfg.delayMs) || 2500) / 1000);
  $('#earlyExit').checked = cfg.earlyExit !== false;
  $('#verify').checked = cfg.verify !== false;
  $('#autoCaptcha').checked = cfg.autoCaptcha !== false;
  $('#glInput').value = cfg.gl || '';
  $('#hlInput').value = cfg.hl || '';
  renderChips();
}

function collectConfig() {
  return {
    storeDomain: $('#domainInput').value.trim(),
    storeDomainPath: $('#domainPathInput').value.trim(),
    storeName: $('#nameInput').value.trim(),
    storeNameEn: $('#nameEnInput').value.trim(),
    matchMode: $('#modeSelect').value,
    depth: Number($('#depthSelect').value),
    delayMs: Math.max(500, Number($('#delayInput').value || 2.5) * 1000),
    earlyExit: $('#earlyExit').checked,
    verify: $('#verify').checked,
    autoCaptcha: $('#autoCaptcha').checked,
    gl: $('#glInput').value.trim(),
    hl: $('#hlInput').value.trim()
  };
}

let saveTimer = null;
function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveConfig, 450);
}

async function saveConfig() {
  try {
    const saved = await api('/api/config', collectConfig());
    app.config = saved.config;
    renderChips();
  } catch (err) {
    toast('فشل حفظ الإعدادات: ' + err.message, 'err');
  }
}

/* ------------------------------ العرض ------------------------------ */

function renderChips() {
  const b = app.browser || {};
  const chip = $('#browserChip');
  if (b.connected) {
    chip.className = 'chip ok';
    chip.textContent = 'المتصفح: جاهز' + (b.reused ? ' (مشغّل)' : '');
  } else {
    chip.className = 'chip err';
    chip.textContent = 'المتصفح: متوقف';
  }
  const cfg = app.config || {};
  const t = $('#targetChip');
  const modeAr = { domain: 'الدومين', name: 'الاسم', both: 'الدومين أو الاسم' };
  if (cfg.storeDomain) {
    t.className = 'chip';
    t.textContent = '🎯 ' + cfg.storeDomain + ' · ' + (modeAr[cfg.matchMode] || 'الدومين')
      + ' · عمق ' + (cfg.depth || 100);
  } else {
    t.className = 'chip warn';
    t.textContent = '🎯 مفيش دومين متسجّل بعد';
  }
}

function renderStatus(snap) {
  const s = snap || {};
  app.snapshot = s;
  const status = s.status || 'idle';
  const dot = $('#statusDot');
  dot.className = 'dot ' + (status === 'waiting-human' ? 'human' : status);
  $('#statusText').textContent = STATUS_AR[status] || status;
  $('#phaseText').textContent = s.message ? '— ' + s.message : (PHASES[s.phase] || '');
  $('#curKw').textContent = s.current || '—';
  const total = s.total || 0;
  const current = Math.max(0, Math.min(total, (s.index || 0) + 1));
  const shown = total && ((s.index || 0) >= 0) ? current : 0;
  const pct = total ? Math.round((shown / total) * 100) : 0;
  $('#progFill').style.width = (status === 'done' ? 100 : pct) + '%';
  $('#progText').textContent = shown + ' / ' + total;
  $('#captchaBanner').hidden = status !== 'waiting-human';

  const active = status === 'running' || status === 'paused' || status === 'waiting-human';
  $('#btnStart').disabled = active;
  $('#btnPause').disabled = !(status === 'running' || status === 'paused');
  $('#btnPause').textContent = status === 'paused' ? '▶ متابعة' : '⏸ إيقاف مؤقت';
  $('#btnStop').disabled = !active;
  const running = active;
  document.title = (running ? '● ' : '') + 'Rank Tracker — متعقّب الترتيب';
}

function rankClass(r) {
  if (r === null || r === undefined) { return 'r0'; }
  if (r <= 3) { return 'r1'; }
  if (r <= 10) { return 'r2'; }
  if (r <= 30) { return 'r3'; }
  return 'r4';
}

function confCell(v) {
  if (!v) { return '<span class="conf na">—</span>'; }
  if (v.agree === true) { return '<span class="conf ok" title="قارئ مهيكل + قارئ خام: نفس الموضع">✓✓ مطابق</span>'; }
  if (v.agree === false) {
    return '<span class="conf warn" title="القارئ المهيكل قال ' + v.structured + ' والقارئ الخام قال ' + v.raw + '">⚠️ ' + v.structured + '/' + v.raw + '</span>';
  }
  return '<span class="conf na" title="الدومين مش ظاهر — ' + (v.domHits || 0) + ' ذكر في DOM الصفحة">—</span>';
}

function resultRow(r, idx) {
  const tr = document.createElement('tr');
  const rankTxt = r.kind === 'ok' ? (r.found ? '#' + r.rank : '—') : '⛔';
  const title = r.title || (r.kind === 'ok' ? '' : 'الكلمة ' + (r.kind === 'captcha' || r.kind === 'wall' ? 'اتقفلت بتحقق' : 'فشلت'));
  const url = r.url || '';
  const conf = r.kind === 'ok' ? confCell(r.verify) : '<span class="conf na">—</span>';
  tr.innerHTML =
    '<td class="w-idx">' + (idx + 1) + '</td>'
    + '<td class="kw-cell"></td>'
    + '<td><span class="rank ' + (r.kind === 'ok' ? rankClass(r.rank) : 'r0') + '">' + rankTxt + '</span></td>'
    + '<td><div class="res-cell"><span class="res-title"></span><span class="res-url"></span></div></td>'
    + '<td class="w-num">' + (r.scanned || 0) + '</td>'
    + '<td class="w-conf">' + conf + '</td>'
    + '<td class="w-tools">'
    + (r.serpUrl ? '<button class="tool" data-act="open" title="افتح صفحة البحث اللي الأداة قرأتها">🔎</button>' : '')
    + '<button class="tool" data-act="hist" title="تاريخ الكلمة">📈</button>'
    + '</td>';
  tr.querySelector('.kw-cell').textContent = r.keyword || '';
  tr.querySelector('.res-title').textContent = title || '';
  tr.querySelector('.res-url').textContent = url || '';
  tr._result = r;
  tr.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.act === 'open' && r.serpUrl) { window.open(r.serpUrl, '_blank'); }
      if (btn.dataset.act === 'hist') { openHistory(r.keyword); }
    });
  });
  return tr;
}

function renderResults() {
  const body = $('#resultsBody');
  body.innerHTML = '';
  if (!app.results.length) {
    body.innerHTML = '<tr class="empty"><td colspan="7">لسه مفيش نتايج — الصق كلماتك واضغط «بدء الفحص»</td></tr>';
    $('#tableMeta').textContent = '';
    return;
  }
  const frag = document.createDocumentFragment();
  app.results.forEach((r, i) => frag.appendChild(resultRow(r, i)));
  body.appendChild(frag);
  $('#tableMeta').textContent = app.results.length + ' كلمة';
}

function renderStats() {
  const s = app.summary || {};
  $('#stFound').textContent = s.found || 0;
  $('#stMissing').textContent = s.missing || 0;
  $('#stTop10').textContent = s.top10 || 0;
  $('#stBest').textContent = s.best ? '#' + s.best : '—';
  $('#stAvg').textContent = s.avg ? s.avg : '—';
}

function addLog(entry, quiet) {
  const list = $('#logList');
  const d = document.createElement('div');
  d.className = entry.level || 'info';
  const t = document.createElement('span');
  t.className = 't';
  t.textContent = clock(entry.at || Date.now());
  const m = document.createElement('span');
  m.className = 'm';
  m.textContent = entry.text || '';
  d.appendChild(t);
  d.appendChild(m);
  list.appendChild(d);
  while (list.childElementCount > 400) { list.removeChild(list.firstElementChild); }
  if (!quiet) { list.scrollTop = list.scrollHeight; }
}

/* ------------------------------ التاريخ ------------------------------ */

async function openHistory(keyword) {
  try {
    const data = await api('/api/history?keyword=' + encodeURIComponent(keyword));
    $('#histTitle').textContent = '📈 ' + keyword;
    $('#histModal').hidden = false;
    drawHistory(data.history || []);
    $('#histMeta').textContent = (data.history || []).length
      ? (data.history.length + ' قياس محفوظ — الأحدث على اليمين')
      : 'مفيش قياسات سابقة للكلمة دي';
  } catch (err) {
    toast('تعذّر تحميل التاريخ: ' + err.message, 'err');
  }
}

function drawHistory(history) {
  const cv = $('#histCanvas');
  const ctx = cv.getContext('2d');
  const W = cv.width; const H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const pad = { t: 18, r: 16, b: 26, l: 40 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  ctx.font = '11px Cairo, sans-serif';

  const maxRank = Math.max(10, ...history.map((h) => (h.rank || 0)));
  const band = Math.min(50, Math.ceil(maxRank / 10) * 10);
  ctx.strokeStyle = 'rgba(45,59,75,.7)';
  ctx.fillStyle = '#6f8093';
  ctx.lineWidth = 1;
  for (let r = 1; r <= band; r += band <= 20 ? 1 : 10) {
    const y = pad.t + ((r - 1) / (band - 1)) * ih;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + iw, y); ctx.stroke();
    ctx.fillText('#' + r, 6, y + 4);
  }
  if (!history.length) { return; }
  const step = history.length > 1 ? iw / (history.length - 1) : 0;
  let started = false;
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  history.forEach((h, i) => {
    const x = pad.l + i * step;
    if (h.rank === null || h.rank === undefined) { started = false; return; }
    const y = pad.t + ((Math.min(h.rank, band) - 1) / (band - 1)) * ih;
    if (!started) { ctx.moveTo(x, y); started = true; } else { ctx.lineTo(x, y); }
  });
  ctx.stroke();
  history.forEach((h, i) => {
    if (h.rank === null || h.rank === undefined) { return; }
    const x = pad.l + i * step;
    const y = pad.t + ((Math.min(h.rank, band) - 1) / (band - 1)) * ih;
    ctx.beginPath();
    ctx.fillStyle = h.rank <= 3 ? '#4ade80' : h.rank <= 10 ? '#2dd4bf' : h.rank <= 30 ? '#f59e0b' : '#ef4444';
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/* ------------------------------ الأحداث ------------------------------ */

function handleEvent(evt) {
  const d = evt.data || {};
  switch (evt.type) {
    case 'log':
      addLog(d);
      if (d.level === 'warn' && /تحقق|كابتشا/.test(d.text || '')) { toast(d.text, 'err'); }
      break;
    case 'state':
      renderStatus(d);
      break;
    case 'phase':
      if (d.phase) { $('#phaseText').textContent = '— ' + (PHASES[d.phase] || d.phase); }
      break;
    case 'keyword:start':
      $('#curKw').textContent = d.keyword;
      break;
    case 'keyword:done': {
      const r = d.result;
      if (!r) { break; }
      const i = app.results.findIndex((x) => x.keyword === r.keyword && x.at === r.at);
      if (i === -1) { app.results.push(r); } else { app.results[i] = r; }
      app.summary = summarize(app.results);
      renderResults(); renderStats();
      break;
    }
    case 'progress':
      if (d.total !== undefined) { $('#phaseText').textContent = '— قراءة ' + d.total + ' نتيجة'; }
      break;
    case 'human-needed':
      $('#captchaBanner').hidden = false;
      toast('⛔ جوجل طلب تحقق — افتح نافذة المتصفح وحُلّه', 'err');
      break;
    case 'browser':
      app.browser = d;
      renderChips();
      break;
    case 'config':
      app.config = d;
      renderChips();
      break;
    case 'oneshot': {
      const r = d;
      if (r && r.kind === 'ok') {
        app.results.push(r);
        app.summary = summarize(app.results);
        renderResults(); renderStats();
        toast(r.found ? '✅ الترتيب #' + r.rank : '➖ غير موجود في أول ' + r.scanned, 'ok');
      }
      break;
    }
    case 'run:end':
      renderStatus(d);
      app.summary = summarize(app.results);
      renderStats();
      toast('خلص الفحص ✅', 'ok');
      break;
    default:
      break;
  }
}

function summarize(list) {
  const done = list.filter((r) => r.kind === 'ok');
  const found = done.filter((r) => r.found);
  const ranks = found.map((r) => r.rank).filter((n) => typeof n === 'number');
  return {
    total: list.length,
    done: done.length,
    found: found.length,
    missing: done.length - found.length,
    top10: ranks.filter((n) => n <= 10).length,
    best: ranks.length ? Math.min.apply(null, ranks) : null,
    avg: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 10) / 10 : null
  };
}

function connectEvents() {
  const es = new EventSource('/events');
  es.onmessage = (e) => {
    try { handleEvent(JSON.parse(e.data)); } catch (_) { /* تجاهل */ }
  };
  es.onerror = () => { /* EventSource بيعيد الاتصال لوحده */ };
}

/* ------------------------------ التهيئة ------------------------------ */

let elapsedTimer = null;
function startElapsed() {
  clearInterval(elapsedTimer);
  elapsedTimer = setInterval(() => {
    const s = app.snapshot || {};
    if (!s.startedAt) { $('#elapsed').textContent = '0.0 ث'; return; }
    const end = s.finishedAt || (s.status === 'idle' ? s.startedAt : Date.now());
    $('#elapsed').textContent = fmtSec(end - s.startedAt);
  }, 200);
}

async function boot() {
  try {
    const st = await api('/api/state');
    fillConfig(st.config);
    app.browser = st.browser;
    app.results = (st.snapshot && st.snapshot.results) || [];
    app.summary = st.summary || summarize(app.results);
    const kwList = st.keywords || [];
    $('#kwText').value = kwList.map((k) => k.text).join('\n');
    $('#kwCount').textContent = kwList.length;
    renderChips(); renderResults(); renderStats(); renderStatus(st.snapshot);
    if (!st.config.storeDomain) { toast('اكتب دومين موقعك في الإعدادات الأول 🙂'); }
  } catch (err) {
    toast('تعذّر تحميل الحالة: ' + err.message, 'err');
  }
  connectEvents();
  startElapsed();
}

/* ------------------------------ الأزرار ------------------------------ */

function wire() {
  ['#domainInput', '#domainPathInput', '#nameInput', '#nameEnInput', '#modeSelect',
    '#depthSelect', '#delayInput', '#earlyExit', '#verify', '#autoCaptcha', '#glInput', '#hlInput']
    .forEach((sel) => {
      const el = $(sel);
      el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', queueSave);
    });

  $('#btnSaveKw').addEventListener('click', async () => {
    const lines = $('#kwText').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    try {
      const out = await api('/api/keywords', { keywords: lines });
      $('#kwCount').textContent = out.keywords.length;
      toast('اتحفظت ' + out.keywords.length + ' كلمة', 'ok');
    } catch (err) { toast('فشل الحفظ: ' + err.message, 'err'); }
  });

  $('#btnPasteSheets').addEventListener('click', async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (!txt) { return toast('الحافظة فاضية', 'err'); }
      const box = $('#kwText');
      box.value = (box.value ? box.value.replace(/\r?\n+$/, '') + '\n' : '') + txt.trim() + '\n';
      $('#kwCount').textContent = box.value.split(/\r?\n/).filter((s) => s.trim()).length;
      toast('اتلصقت من الحافظة — اضغط «حفظ الكلمات»', 'ok');
    } catch (err) { toast('المتصفح رفض الوصول للحافظة — الصق يدويًا', 'err'); }
  });

  $('#btnClearKw').addEventListener('click', () => {
    $('#kwText').value = '';
    $('#kwCount').textContent = '0';
  });

  $('#btnStart').addEventListener('click', async () => {
    const lines = $('#kwText').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) { return toast('الصق كلماتك الأول', 'err'); }
    try {
      await saveConfig();
      await api('/api/keywords', { keywords: lines });
      $('#kwCount').textContent = lines.length;
      app.results = [];
      app.summary = summarize([]);
      renderResults(); renderStats();
      await api('/api/run/start', { keywords: lines });
      toast('بدأ الفحص ▶', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#btnPause').addEventListener('click', async () => {
    try {
      const status = app.snapshot.status;
      await api(status === 'paused' ? '/api/run/resume' : '/api/run/pause', {});
      if (status !== 'paused') { toast('اتوقف مؤقتًا ⏸'); } else { toast('كمّل ▶', 'ok'); }
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#btnStop').addEventListener('click', async () => {
    try { await api('/api/run/stop', {}); toast('اتوقف ⏹'); } catch (err) { toast(err.message, 'err'); }
  });

  $('#btnSolved').addEventListener('click', async () => {
    try { await api('/api/run/solved', {}); $('#captchaBanner').hidden = true; toast('تمام — بنكمّل', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  });

  $('#btnBrowser').addEventListener('click', async () => {
    try {
      if (app.browser && app.browser.connected) {
        await api('/api/browser/close', {});
        toast('اتقفل المتصفح');
      } else {
        await api('/api/browser/open', {});
        toast('المتصفح جاهز', 'ok');
      }
      renderChips();
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#btnCsv').addEventListener('click', () => { window.location.href = '/api/export/csv'; });

  $('#btnTsv').addEventListener('click', async () => {
    try {
      const out = await api('/api/export/tsv');
      if (!out.tsv) { return toast('مفيش نتايج بعد', 'err'); }
      await navigator.clipboard.writeText(out.tsv);
      toast('اتنسخ عمود (الكلمة + الترتيب) — الصقه في شيتك', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#btnOneShot').addEventListener('click', async () => {
    const kw = $('#oneShotInput').value.trim();
    if (!kw) { return toast('اكتب كلمة', 'err'); }
    try {
      toast('بفحص: ' + kw + ' …');
      const out = await api('/api/check-one', { keyword: kw });
      const r = out.result;
      if (r && r.kind === 'ok') {
        toast(r.found ? '✅ ' + kw + ' → #' + r.rank : '➖ ' + kw + ' مش موجود في أول ' + r.scanned, 'ok');
      }
    } catch (err) { toast(err.message, 'err'); }
  });

  $('#oneShotInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { $('#btnOneShot').click(); }
  });

  $('#btnBuster').addEventListener('click', async () => {
    try {
      await api('/api/buster/open', {});
      toast('اتفتحت صفحة Buster — دوس «أضف إلى Chrome» مرة واحدة وخلاص', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { $('#histModal').hidden = true; }
  });

  $('#btnClearLog').addEventListener('click', () => { $('#logList').innerHTML = ''; });
  $('#btnCloseHist').addEventListener('click', () => { $('#histModal').hidden = true; });
  $('#histModal').addEventListener('click', (e) => {
    if (e.target.id === 'histModal') { $('#histModal').hidden = true; }
  });
}

wire();
boot();
