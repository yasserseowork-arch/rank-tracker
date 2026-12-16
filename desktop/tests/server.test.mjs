import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DesktopApp } from '../app/server.js';
import { Store } from '../app/engine/store.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rt-srv-'));
}

async function bootApp(extra = {}) {
  const dir = tmpDir();
  const store = new Store(dir).init();
  const app = new DesktopApp({ store, host: '127.0.0.1', port: 0, ...extra });
  const info = await app.listen();
  return { app, store, dir, info };
}

test('الواجهة بتتخدم + مفيش أي مورد خارجي (بلا CDN)', async () => {
  const { app, info, dir } = await bootApp();
  try {
    const html = await (await fetch(info.url)).text();
    assert.match(html, /متعقّب الترتيب/);
    assert.match(html, /\/app\.css/);
    assert.match(html, /\/app\.js/);

    const css = await fetch(info.url + 'app.css');
    assert.equal(css.status, 200);
    assert.match(await css.text(), /Cairo/);

    const js = await fetch(info.url + 'app.js');
    assert.equal(js.status, 200);

    const font = await fetch(info.url + 'fonts/cairo-arabic-wght-normal.woff2');
    assert.equal(font.status, 200);
    assert.match(font.headers.get('content-type'), /woff2/);

    // ممنوع أي مورد من الخارج في واجهة التطبيق
    const uiDir = path.resolve(process.cwd(), 'ui');
    for (const f of fs.readdirSync(uiDir)) {
      if (!/\.(html|css|js)$/.test(f)) { continue; }
      const src = fs.readFileSync(path.join(uiDir, f), 'utf8');
      assert.ok(!/https?:\/\/(?!127\.0\.0\.1|localhost|www\.w3\.org)/.test(src), 'مورد خارجي في ' + f + ' — لازم التطبيق يشتغل أوفلاين بالكامل');
    }
  } finally {
    await app.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('API: الحالة الافتراضية + حفظ الإعدادات + الكلمات', async () => {
  const { app, info, dir } = await bootApp();
  try {
    const st = await (await fetch(info.url + 'api/state')).json();
    assert.equal(st.ok, true);
    assert.equal(st.config.depth, 100);
    assert.equal(st.config.matchMode, 'domain');
    assert.equal(st.config.delayMs, 2500);
    assert.equal(st.browser.connected, false);

    const cfgRes = await (await fetch(info.url + 'api/config', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ storeDomain: 'mystore.com.sa', depth: '30', delayMs: '4000' })
    })).json();
    assert.equal(cfgRes.ok, true);
    assert.equal(cfgRes.config.storeDomain, 'mystore.com.sa');
    assert.equal(cfgRes.config.depth, 30, 'الأرقام بتتحول من نص لرقم');
    assert.equal(cfgRes.config.delayMs, 4000);

    const kwRes = await (await fetch(info.url + 'api/keywords', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ keywords: ['عبايات نسائية', '  فستان سواريه  ', ''] })
    })).json();
    assert.equal(kwRes.keywords.length, 2, 'السطور الفاضية بتتشال');
    assert.deepEqual(kwRes.keywords.map((k) => k.text), ['عبايات نسائية', 'فستان سواريه']);

    // اتحفظت على القرص فعلًا
    const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'keywords.json'), 'utf8'));
    assert.equal(onDisk.length, 2);
  } finally {
    await app.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('API: حواجز الأمان قبل تشغيل أي حاجة', async () => {
  const { app, info, dir } = await bootApp();
  try {
    const empty = await fetch(info.url + 'api/run/start', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keywords: [] })
    });
    assert.equal(empty.status, 400);
    assert.match((await empty.json()).error, /كلمات/);

    // فيه كلمات بس مفيش دومين والمطابقة بالدومين
    const noDomain = await (await fetch(info.url + 'api/run/start', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ keywords: ['كلمة'] })
    })).json();
    assert.equal(noDomain.ok, false);
    assert.match(noDomain.error, /دومين/);

    const notFound = await fetch(info.url + 'api/nope-does-not-exist');
    assert.equal(notFound.status, 404);

    // محاولة اختراق المسار
    const trav = await fetch(info.url + '..%2F..%2Fpackage.json');
    assert.ok([403, 404].includes(trav.status), 'لازم يرفض الخروج من مجلد الواجهة');
  } finally {
    await app.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('API: تصدير CSV فيه BOM وترويسة عربية', async () => {
  const { app, info, dir } = await bootApp();
  try {
    const res = await fetch(info.url + 'api/export/csv');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/csv/);
    assert.match(res.headers.get('content-disposition'), /rank-tracker\.csv/);
    // لازم نتأكد من الـBOM على مستوى البايتات (fetch.text() بيشيله في فك الترميز)
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf[0], 0xEF, 'BOM byte 1');
    assert.equal(buf[1], 0xBB, 'BOM byte 2');
    assert.equal(buf[2], 0xBF, 'BOM byte 3');
    const txt = buf.toString('utf8');
    assert.match(txt, /الكلمة المفتاحية,الترتيب/);
  } finally {
    await app.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SSE: قناة الأحداث الحية بتفتح وبتبعت أول رسالة', async () => {
  const { app, info, dir } = await bootApp();
  const ctrl = new AbortController();
  try {
    const res = await fetch(info.url + 'events', { signal: ctrl.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/event-stream/);
    const reader = res.body.getReader();
    const { value } = await reader.read();
    const first = Buffer.from(value || []).toString('utf8');
    assert.match(first, /"type":"hello"|retry:/);
    ctrl.abort();
  } finally {
    ctrl.abort();
    await app.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('نقطة التشغيل main.js: السيرفر بيقوم ويخدم الواجهة (بلا متصفح)', async () => {
  const dir = tmpDir();
  const port = 7900 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ['app/main.js', '--no-browser', '--port', String(port), '--data-dir', dir], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  child.stdout.on('data', (d) => { out += String(d); });
  child.stderr.on('data', (d) => { out += String(d); });

  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 15000;
  let ok = false;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const res = await fetch(url + 'api/state');
      if (res.ok) { ok = true; break; }
    } catch (_) { /* لسه بيقوم */ }
  }
  child.kill('SIGTERM');
  try {
    assert.equal(ok, true, 'السيرفر ما قامش. اللوج:\n' + out);
    // البانر بقى ASCII صافي عشان كونسول ويندوز يعرضه صح
    assert.match(out, /UI   : http:\/\/127\.0\.0\.1:/);
    assert.match(out, /Rank Tracker Desktop/);
    assert.match(out, /Data : /);
  } finally {
    try { child.kill('SIGKILL'); } catch (_) { /* تجاهل */ }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('بعد إعادة التشغيل: آخر تشغيل محفوظ بيظهر في الجدول (مش جدول فاضي)', async () => {
  const dir = tmpDir();
  try {
    // تشغيل أول: نحفظ نتيجة
    const s1 = new Store(dir).init();
    s1.updateConfig({ storeDomain: 'mystore.com.sa' });
    const run = s1.startRun(s1.config);
    s1.addResult(run.id, {
      kind: 'ok', keyword: 'عبايات', found: true, rank: 3, url: 'https://mystore.com.sa/a',
      title: 'عبايات | متجري', scanned: 10, pages: 1, at: Date.now()
    });
    s1.finishRun(run.id);

    // تطبيق جديد على نفس البيانات
    const s2 = new Store(dir).init();
    const app = new DesktopApp({ store: s2, host: '127.0.0.1', port: 0 });
    const info = await app.listen();
    const st = await (await fetch(info.url + 'api/state')).json();
    assert.equal(st.snapshot.results.length, 1);
    assert.equal(st.snapshot.results[0].rank, 3);
    assert.equal(st.snapshot.status, 'done');
    assert.equal(st.summary.found, 1);
    await app.dispose();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
