/**
 * اختبار من الآخر للآخر: عميل CDP → تاب → قارئ → محرك، فوق متصفح Chrome وهمي
 * بيتكلم بروتوكول DevTools الحقيقي. بيثبت إن التطبيق «بيشتغل» مش بس «بيتحسب».
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MockChrome } from './helpers/mock-cdp.mjs';
import { openBrowser } from '../app/engine/browser.js';
import { checkKeyword } from '../app/engine/reader.js';
import { Runner, STATUS } from '../app/engine/queue.js';
import { buildSerpHtml, items, captchaHtml } from './helpers/serp-fixtures.mjs';

function siteRouter(map) {
  return (url) => {
    const u = new URL(url);
    const q = u.searchParams.get('q') || '';
    const start = Number(u.searchParams.get('start') || 0) / 10;
    const entry = map[q];
    if (!entry) { return { html: buildSerpHtml({ items: [] }) }; }
    if (entry.captchaTimes > 0) {
      entry.captchaTimes--;
      return { html: captchaHtml(), url: 'https://www.google.com/sorry/index' };
    }
    const pages = entry.pages || [];
    const html = pages[start] || pages[0] || buildSerpHtml({ items: [] });
    return { html };
  };
}

const CFG = {
  storeDomain: 'mystore.com.sa',
  matchMode: 'domain',
  depth: 30,
  earlyExit: true,
  verify: true,
  pollMs: 5,
  settleTicks: 1,
  pageTimeoutMs: 3000,
  stabilityReads: 2,
  navTimeoutMs: 5000
};

async function withBrowser(site, fn) {
  const mock = await new MockChrome({ serve: siteRouter(site) }).start();
  const { session } = await openBrowser({ cdpWsUrl: mock.wsUrl });
  try {
    await fn({ session, mock });
  } finally {
    await session.close();
    await mock.stop();
  }
}

test('الاتصال بالبروتوكول: Browser.getVersion بيرد', async () => {
  await withBrowser({}, async ({ session }) => {
    assert.equal(session.alive, true);
    assert.match(String(session.version.product), /MockChrome/);
  });
});

test('تاب حقيقي: تنقّل → قراءة → ترتيب (الرحلة كاملة فوق CDP)', async () => {
  const site = {
    'عبايات': { pages: [buildSerpHtml({ items: items(['a.com', 'b.com', 'shop.mystore.com.sa', 'c.com']) })] }
  };
  await withBrowser(site, async ({ session }) => {
    const page = await session.newPage();
    const nav = await page.goto('https://www.google.com/search?q=' + encodeURIComponent('عبايات'));
    assert.equal(nav.ok, true);
    const r = await page.read({ domain: 'mystore.com.sa' });
    assert.equal(r.ok, true);
    assert.equal(r.total, 4);
    assert.equal(r.items[2].host, 'shop.mystore.com.sa');
    // التمرير والعداد الخفيف شغالين
    assert.equal(typeof (await page.scrollToBottom()), 'number');
    assert.ok((await page.quickCount()) >= 4);
    assert.match(await page.url(), /google\.com\/search/);
    await session.closePage(page);
  });
});

test('checkKeyword فوق CDP: ترتيب + تحقق مزدوج', async () => {
  const site = {
    'كلمة': { pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa', 'b.com']) })] }
  };
  await withBrowser(site, async ({ session }) => {
    const page = await session.newPage();
    const res = await checkKeyword(page, 'كلمة', CFG, {});
    assert.equal(res.kind, 'ok');
    assert.equal(res.found, true);
    assert.equal(res.rank, 2);
    assert.equal(res.verify.agree, true);
    assert.equal(res.pages, 1);
  });
});

test('التقليب فوق CDP: #12 في الصفحة التانية', async () => {
  const site = {
    'بعيدة': {
      pages: [
        buildSerpHtml({ q: 'بعيدة', items: items(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com', 'h.com', 'i.com', 'j.com']), hasNext: true }),
        buildSerpHtml({ q: 'بعيدة', items: items(['k.com', 'mystore.com.sa', 'l.com']) })
      ]
    }
  };
  await withBrowser(site, async ({ session }) => {
    const page = await session.newPage();
    const res = await checkKeyword(page, 'بعيدة', Object.assign({}, CFG, { depth: 20 }), {});
    assert.equal(res.rank, 12);
    assert.equal(res.pages, 2);
  });
});

test('كابتشا فوق CDP: المحرك بيرفض الحكم ويرجّع نوع التحقق', async () => {
  const site = { 'محجوبة': { captchaTimes: 5, pages: [buildSerpHtml({ items: items(['a.com']) })] } };
  await withBrowser(site, async ({ session }) => {
    const page = await session.newPage();
    const res = await checkKeyword(page, 'محجوبة', Object.assign({}, CFG, { earlyExit: false }), {});
    assert.equal(res.kind, 'captcha');
    assert.equal(res.rank, null, 'مستحيل نسجل ترتيب من صفحة تحقق');
  });
});

test('المحرك كامل فوق CDP: كلمتين + تسجيل النتايج', async () => {
  const site = {
    'أ': { pages: [buildSerpHtml({ items: items(['a.com', 'mystore.com.sa']) })] },
    'ب': { pages: [buildSerpHtml({ items: items(['x.com', 'y.com']) })] }
  };
  await withBrowser(site, async ({ session }) => {
    const runner = new Runner({
      cfg: Object.assign({}, CFG, { delayMs: 200, delayJitter: 0 }),
      pageFactory: () => session.newPage()
    });
    const ended = new Promise((res) => runner.once('run:end', res));
    await runner.start([{ text: 'أ' }, { text: 'ب' }]);
    await ended;
    assert.equal(runner.status, STATUS.DONE);
    assert.equal(runner.results.length, 2);
    assert.equal(runner.results[0].rank, 2);
    assert.equal(runner.results[1].found, false);
    assert.equal(runner.results[1].scanned, 2);
  });
});

test('التاب بيتقفل من غير ما يوقع الاتصال', async () => {
  await withBrowser({}, async ({ session, mock }) => {
    const p1 = await session.newPage();
    const p2 = await session.newPage();
    assert.equal(mock.targets.size, 2);
    await session.closePage(p1);
    assert.equal(session.alive, true);
    const r = await p2.eval('1+1');
    assert.equal(r, 2);
  });
});
