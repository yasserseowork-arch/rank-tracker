import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { Runner, STATUS } from '../app/engine/queue.js';
import { Store } from '../app/engine/store.js';
import { FakePage, once } from './helpers/fake-page.mjs';
import { buildSerpHtml, items } from './helpers/serp-fixtures.mjs';

const CFG = {
  storeDomain: 'mystore.com.sa',
  matchMode: 'domain',
  depth: 100,
  earlyExit: true,
  verify: true,
  delayMs: 300,
  delayJitter: 0,
  maxRetries: 2,
  captchaWaitMs: 2500,
  pollMs: 5,
  settleTicks: 1,
  pageTimeoutMs: 3000,
  stabilityReads: 2
};

function makeRunner(site, cfgOverride = {}, store = null, pageOpts = {}) {
  const page = new FakePage(site, pageOpts);
  const runner = new Runner({
    cfg: Object.assign({}, CFG, cfgOverride),
    store,
    page,
    pageFactory: async () => page
  });
  return { page, runner };
}

function page1(hosts, opts = {}) {
  return buildSerpHtml(Object.assign({ items: items(hosts), hasNext: true }, opts));
}

test('مسار كامل: كلمتين ظاهرين — ترتيب صح وحالة done', async () => {
  const site = {
    'عبايات نسائية': { pages: [buildSerpHtml({ items: items(['a.com', 'b.com', 'shop.mystore.com.sa', 'c.com']) })] },
    'فساتين': { pages: [buildSerpHtml({ items: items(['x.com', 'y.com']) })] }
  };
  const { runner } = makeRunner(site);
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'عبايات نسائية' }, { text: 'فساتين' }]);
  await ended;

  assert.equal(runner.status, STATUS.DONE);
  assert.equal(runner.results.length, 2);
  assert.equal(runner.results[0].rank, 3);
  assert.equal(runner.results[0].found, true);
  assert.equal(runner.results[1].found, false);
  assert.equal(runner.results[1].scanned, 2);
  // تحقق مزدوج اتفعّل
  assert.ok(runner.results[0].verify, 'لازم تقرير تحقق');
  assert.equal(runner.results[0].verify.agree, true);
});

test('غير موجود في أول 10 وموجود في الصفحة 2 → ترتيب 12 (تقليب حقيقي)', async () => {
  const site = {
    'كلمة بعيدة': {
      pages: [
        page1(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com']),
        buildSerpHtml({ items: items(['k.com', 'mystore.com.sa', 'l.com']), hasNext: true })
      ]
    }
  };
  const { runner, page } = makeRunner(site, { depth: 20 });
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'كلمة بعيدة' }]);
  await ended;
  const r = runner.results[0];
  assert.equal(r.rank, 12);
  assert.equal(r.pages, 2);
  assert.ok(page.clicks.some((s) => /pnnext/.test(s)), 'لازم نضغط زرار الصفحة التالية');
  assert.equal(r.verify.agree, true);
});

test('الخروج المبكر: موجود في #2 → صفحة واحدة بس (مفيش تقليب للـ100)', async () => {
  const site = { 'سريعة': { pages: [page1(['a.com', 'mystore.com.sa', 'c.com']), page1(['z.com'])] } };
  const { runner, page } = makeRunner(site, { depth: 100 });
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'سريعة' }]);
  await ended;
  assert.equal(runner.results[0].rank, 2);
  assert.equal(page.gotoCalls.length, 1, 'صفحة واحدة فقط');
  assert.equal(page.clicks.length, 0, 'مفيش تقليب');
});

test('كابتشا: المحرك يستنى الحل ويكرر نفس الكلمة — مفيش تخطي', async () => {
  const site = { 'محجوبة': { captchaTimes: 1, pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa']) })] } };
  const { runner, page } = makeRunner(site, { captchaWaitMs: 3000, autoCaptcha: false });
  const humanNeeded = once(runner, 'human-needed');
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'محجوبة' }]);

  const need = await humanNeeded;
  assert.equal(need.reason, 'captcha');
  assert.equal(runner.status, STATUS.HUMAN);
  // «المستخدم حلّها»
  page.captchaSolved = true;
  await ended;

  assert.equal(runner.results.length, 1, 'الكلمة اتقرأت، ما اتسابتش');
  assert.equal(runner.results[0].rank, 2);
  assert.ok(runner.results[0].kind === 'ok');
});

test('صفحة خطأ: إعادة محاولة تلقائية لحد النجاح', async () => {
  const site = { 'متعثرة': { errorTimes: 1, pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa']) })] } };
  const { runner } = makeRunner(site);
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'متعثرة' }]);
  await ended;
  assert.equal(runner.results.length, 1);
  assert.equal(runner.results[0].kind, 'ok');
  assert.equal(runner.results[0].rank, 2);
});

test('فشل متكرر بعد استنفاد المحاولات → نتيجة failed (مش تعليق)', async () => {
  const site = { 'فاشلة': { errorTimes: 99, pages: [buildSerpHtml({ items: items(['a.com']) })] } };
  const { runner } = makeRunner(site, { maxRetries: 1 });
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'فاشلة' }]);
  await ended;
  assert.equal(runner.results.length, 1);
  assert.ok(['failed', 'error'].includes(runner.results[0].kind));
});

test('الإيقاف الفوري بيوقف الطابور من غير تعليق', async () => {
  const site = {
    'أ': { pages: [buildSerpHtml({ items: items(['a.com']) })] },
    'ب': { pages: [buildSerpHtml({ items: items(['b.com']) })] },
    'ج': { pages: [buildSerpHtml({ items: items(['c.com']) })] }
  };
  const { runner } = makeRunner(site, { delayMs: 1500 });
  const stop = once(runner, 'run:end', 6000);
  await runner.start([{ text: 'أ' }, { text: 'ب' }, { text: 'ج' }]);
  runner.stop();
  await stop;
  assert.ok(runner.status === STATUS.STOPPED || runner.status === STATUS.DONE);
  assert.ok(runner.results.length < 3, 'ما لازمش يكمل كل الكلمات');
});

test('التخزين: النتايج والتاريخ والـ CSV بيتكتبوا على القرص', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-store-'));
  const store = new Store(dir).init();
  store.updateConfig({ storeDomain: 'mystore.com.sa' });
  const site = { 'كلمة': { pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa', 'b.com']) })] } };
  const { runner } = makeRunner(site, {}, store);
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'كلمة' }]);
  await ended;

  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
  assert.equal(onDisk.runs[0].results.length, 1);
  assert.equal(onDisk.runs[0].results[0].rank, 2);
  assert.equal(onDisk.history['كلمة'].length, 1);

  // إعادة تحميل من القرص (استمرارية بعد إغلاق التطبيق)
  const store2 = new Store(dir).init();
  assert.equal(store2.config.storeDomain, 'mystore.com.sa');
  assert.equal(store2.historyOf('كلمة')[0].rank, 2);

  // CSV بتوقيع BOM (إكسل عربي)
  const { toCsv, toTsvTwoCols } = await import('../app/engine/exporter.js');
  const csv = toCsv(store.runs[0].results);
  assert.ok(csv.startsWith('\uFEFF'), 'لازم BOM');
  assert.match(csv, /الكلمة المفتاحية/);
  assert.match(csv, /كلمة/);
  const tsv = toTsvTwoCols(store.runs[0].results);
  assert.equal(tsv, 'كلمة\t2');
  store.dispose();
  store2.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ملخص التشغيل: ظهور/غياب/أول 10/متوسط', () => {
  const s = Store.summarize([
    { kind: 'ok', found: true, rank: 3 },
    { kind: 'ok', found: true, rank: 12 },
    { kind: 'ok', found: false, rank: null },
    { kind: 'failed', found: false, rank: null }
  ]);
  assert.equal(s.done, 3);
  assert.equal(s.found, 2);
  assert.equal(s.missing, 1);
  assert.equal(s.top10, 1);
  assert.equal(s.best, 3);
  assert.equal(s.avg, 7.5);
});

test('🔒 انحدار: نتيجة مكررة بين الصفحتين ما بتزحلقش الترتيب', async () => {
  // الصفحة 2 بتبدأ بتكرار آخر نتيجة من الصفحة 1 (جوجل بيعملها) — الإزاحة لازم
  // تتقري قبل الدمج، وإلا الهدف بيتسجل #10 بدل #11.
  const page1Items = items(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com']);
  const site = {
    'مكررة': {
      pages: [
        buildSerpHtml({ items: page1Items, hasNext: true }),
        buildSerpHtml({ items: [{ host: 'j.com', path: '/p10', title: 'نتيجة 10 — j.com' },
          { host: 'mystore.com.sa', path: '/p', title: 'بتاعنا' },
          { host: 'k.com', path: '/p', title: 'k' }] })
      ]
    }
  };
  const { runner } = makeRunner(site, { depth: 20 });
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'مكررة' }]);
  await ended;
  const r = runner.results[0];
  assert.equal(r.pages, 2);
  assert.equal(r.scanned, 12, 'المكرر بيتحوّد لمرة واحدة');
  assert.equal(r.rank, 11, 'الترتيب الحقيقي مع إزاحة الصفحة الأولى');
});

test('التحقق المزدوج بيكشف اختلاف العينين بدل ما يخدعك', async () => {
  // بلوك ميزات (أخبار) فوق الهدف: القارئ المهيكل بيستبعده (ترتيب 2)،
  // والقارئ الخام بيعدّه (ترتيب 3) → لازم يظهر ⚠️ اختلاف مع اعتماد المهيكل.
  const site = {
    'متضاربة': {
      pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa', 'b.com']), featureBefore: true })]
    }
  };
  const { runner } = makeRunner(site);
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'متضاربة' }]);
  await ended;
  const r = runner.results[0];
  assert.equal(r.rank, 2, 'الترتيب العضوي الصح');
  assert.equal(r.verify.structured, 2);
  assert.equal(r.verify.raw, 3, 'العين الخام شافت الخبر كمان');
  assert.equal(r.verify.agree, false, 'لازم يفصح عن الاختلاف');
});

test('🤖 تلقائي: التحقق بيتحل من غير ما المستخدم يتزعّج', async () => {
  const site = { 'حل_تلقائي': { captchaTimes: 1, pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa']) })] } };
  const { runner } = makeRunner(site, {
    autoCaptcha: true,
    captchaAutoRetries: 2,
    captchaAutoWaitMs: 40,
    captchaBusterWaitMs: 40
  });
  let humanAsked = false;
  runner.on('human-needed', () => { humanAsked = true; });
  const ended = once(runner, 'run:end');
  await runner.start([{ text: 'حل_تلقائي' }]);
  await ended;

  assert.equal(humanAsked, false, 'ما سألش الإنسان — اتحلت لوحدها');
  assert.equal(runner.results[0].rank, 2);
  assert.ok(runner.results[0].kind === 'ok');
});

test('🤖 تلقائي فشل → بيرجع يسأل الإنسان (مفيش تخمين أعمى)', async () => {
  const site = { 'عنيدة': { captchaTimes: 99, pages: [buildSerpHtml({ items: items(['a.com']) })] } };
  // تحقق «عنيد»: الضغط التلقائي ما بيحلوش → لازم يرجع للإنسان في الآخر
  const { runner } = makeRunner(site, {
    autoCaptcha: true,
    captchaAutoRetries: 1,
    captchaAutoWaitMs: 30,
    captchaBusterWaitMs: 30,
    captchaWaitMs: 200,
    captchaMaxLoops: 2
  }, null, { autoSolveCaptcha: false });
  let humanAsked = false;
  runner.on('human-needed', () => { humanAsked = true; });
  const ended = once(runner, 'run:end', 15000);
  await runner.start([{ text: 'عنيدة' }]);
  await ended;
  assert.equal(humanAsked, true, 'لازم يسأل الإنسان في الآخر');
  assert.ok(['blocked', 'captcha'].includes(runner.results[0].kind));
});
