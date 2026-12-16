import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { pageRead } from '../app/engine/page-reader.js';
import { matchResults } from '../app/engine/cmatch.js';
import {
  buildSerpHtml, captchaHtml, consentHtml, errorHtml, noResultsHtml, linkWallHtml, items
} from './helpers/serp-fixtures.mjs';

const FIXTURE = path.resolve(process.cwd(), '..', 'rank-tracker', 'tests', 'fixtures', 'serp-sample.html');

function dom(html, url = 'https://www.google.com/search?q=test') {
  return new JSDOM(html, { url });
}

/* --------------------------- العينة الواقعية --------------------------- */

test('العينة الواقعية: الترتيب #4 محسوب صح + الإعلانات/PAA مستبعدة', () => {
  const html = fs.readFileSync(FIXTURE, 'utf8');
  const d = dom(html);
  const r = pageRead(d.window.document, { domain: 'mystore.com.sa', mode: 'structured' });
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'serp');
  assert.equal(r.total, 8, 'المتوقع 8 نتايج عضوية (بلوك PAA مش نتيجة)');
  const res = matchResults(r.items, { storeDomain: 'mystore.com.sa', matchMode: 'domain' });
  assert.equal(res.found, true);
  assert.equal(res.position, 4);
  // التدقيق الخام: الدومين موجود مرتين (الصفحة + المدونة)
  assert.equal(r.audit.hits, 2);
  assert.deepEqual(r.items.map((i) => i.pos), [1, 2, 3, 4, 5, 6, 7, 8]);
});

/* --------------------------- الإعلانات --------------------------- */

test('إعلانات جوجل اللي فيها h3 مش بتاخد ترتيب عضوي', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com', 'shop.mystore.com.sa', 'c.com']), ads: 3 });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.total, 4);
  assert.equal(r.items[0].host, 'a.com');
  assert.ok(!r.items.some((i) => /ads-example/.test(i.host)), 'لازم صفر إعلانات في القائمة');
  const res = matchResults(r.items, { storeDomain: 'mystore.com.sa', matchMode: 'domain' });
  assert.equal(res.position, 3, 'الترتيب العضوي هو اللي بيتحسب مش ترتيب الكارت على الشاشة');
});

/* --------------------------- التطبيع والمطابقة --------------------------- */

test('سوبدومين ملكنا بيتحسب، ومنافس باسم قريب ما بيتحسبش', () => {
  const html = buildSerpHtml({ items: items(['mystore.com.sa', 'notmystore.com', 'mystores.com', 'x.com']) });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  const res = matchResults(r.items, { storeDomain: 'mystore.com.sa', matchMode: 'domain' });
  assert.equal(res.position, 1);
  const res2 = matchResults(r.items.slice(1), { storeDomain: 'mystore.com.sa', matchMode: 'domain' });
  assert.equal(res2.found, false, 'notmystore.com و mystores.com مش ملكنا');
});

test('مسار داخل الدومين (متاجر المنصات) بيقفل الحكم', () => {
  const html = buildSerpHtml({ items: [
    { host: 'noon.com', path: '/other-shop', title: 'متجر تاني' },
    { host: 'noon.com', path: '/mystore-x/item', title: 'منتج بتاعنا' }
  ] });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  const res = matchResults(r.items, { storeDomain: 'noon.com', storeDomainPath: 'mystore-x', matchMode: 'domain' });
  assert.equal(res.position, 2);
});

test('الاسم العربي: تطبيع الهمزات والتاء المربوطة بيشتغل', () => {
  const html = buildSerpHtml({ items: [
    { host: 'a.com', title: 'متجر ازياء' },
    { host: 'b.com', title: 'أزياء نسائية فاخرة | متجري' }
  ] });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  const res = matchResults(r.items, { storeName: 'مُتجَري', matchMode: 'name' });
  assert.equal(res.position, 2);
});

/* --------------------------- فك الروابط --------------------------- */

test('روابط /url?q= المشفّرة بتتفك للدومين الحقيقي', () => {
  const html = buildSerpHtml({ items: [
    { host: 'a.com', title: 'أ', redirect: true },
    { host: 'shop.mystore.com.sa', path: '/p', title: 'بتاعنا', redirect: true }
  ] });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.items[1].host, 'shop.mystore.com.sa');
  assert.equal(matchResults(r.items, { storeDomain: 'mystore.com.sa', matchMode: 'domain' }).position, 2);
});

test('بلوك من غير cite: بنقع على الرابط المباشر', () => {
  const html = '<html><body><div id="rso"><div class="g">'
    + '<a href="https://target.com/page"><h3>عنوان</h3></a></div></div></body></html>';
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.total, 1);
  assert.equal(r.items[0].host, 'target.com');
});

/* --------------------------- التكرار والإخفاء --------------------------- */

test('النتيجة المكررة (نفس الرابط + نفس العنوان) بتتحسب مرة واحدة', () => {
  const list = items(['a.com', 'b.com', 'c.com']);
  list[1].dup = true;
  const html = buildSerpHtml({ items: list });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.total, 3);
  assert.deepEqual(r.items.map((i) => i.host), ['a.com', 'b.com', 'c.com']);
});

test('نتيجة مخفية بـ display:none مش بتاخد رقم', () => {
  const list = items(['a.com', 'b.com', 'c.com']);
  list[1].hidden = true;
  const html = buildSerpHtml({ items: list });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.total, 2);
  assert.deepEqual(r.items.map((i) => i.host), ['a.com', 'c.com']);
});

test('حساب الهندسة (layout) بيستبعد أي h3 عرضه صفر', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com', 'c.com']) });
  const d = dom(html);
  const doc = d.window.document;
  const blocks = doc.querySelectorAll('#rso .g');
  // jsdom ما بيحسبش تخطيط: بنحاكي إن كل النتايج ظاهرة ما عدا التانية
  doc.querySelectorAll('#rso h3').forEach((h) => {
    h.getBoundingClientRect = () => ({ width: 300, height: 24, top: 0, left: 0 });
  });
  blocks[1].querySelector('h3').getBoundingClientRect = () => ({ width: 0, height: 0, top: 0, left: 0 });
  const r = pageRead(doc, { mode: 'structured', layout: true });
  assert.equal(r.total, 2);
});

/* --------------------------- قراءتين بعين مختلفة --------------------------- */

test('القارئ الخام بيمسك بلوكات الميزات اللي القارئ المهيكل بينضّفها', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com']), featureBlock: true });
  const d = dom(html);
  const structured = pageRead(d.window.document, { mode: 'structured' });
  const raw = pageRead(d.window.document, { mode: 'raw' });
  assert.equal(structured.total, 2);
  assert.equal(raw.total, 3, 'القارئ الخام بيشوف الخبر كمان — ده بالظبط سبب اختلاف العينين');
  assert.ok(raw.items.some((i) => i.host === 'news-example.com'));
});

/* --------------------------- أنواع الصفحات --------------------------- */

test('كشف الكابتشا / الموافقة / الخطأ / حائط الدخول', () => {
  assert.equal(pageRead(dom(captchaHtml(), 'https://www.google.com/sorry/index').window.document, {}).kind, 'captcha');
  assert.equal(pageRead(dom(consentHtml(), 'https://consent.google.com/x').window.document, {}).kind, 'consent');
  assert.equal(pageRead(dom(errorHtml()).window.document, {}).kind, 'error');
  assert.equal(pageRead(dom(linkWallHtml()).window.document, {}).kind, 'wall');

  const captchaByText = '<html><head><title>بحث</title></head><body>'
    + '<div>Our systems have detected unusual traffic from your computer network.</div></body></html>';
  assert.equal(pageRead(dom(captchaByText).window.document, {}).kind, 'captcha');

  const arCaptcha = '<html><body><div>تم رصد حركة غير طبيعية من جهاز الكمبيوتر الخاص بك</div></body></html>';
  assert.equal(pageRead(dom(arCaptcha).window.document, {}).kind, 'captcha');
});

test('صفحة بلا نتايج: kind = serp و total = 0 (الحكم بعدين من المحرك)', () => {
  const d = dom(noResultsHtml());
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.kind, 'serp');
  assert.equal(r.total, 0);
  assert.equal(r.hasNext, false);
});

/* --------------------------- بيانات مساعدة --------------------------- */

test('hasNext + منطقة الفوتر + إحصاءات + عدّاد Serp Counter', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com']), hasNext: true, footer: 'المملكة العربية السعودية' });
  const d = dom(html);
  const doc = d.window.document;
  // نحقن شارة عدّاد على أول نتيجة (زي إضافة Serp Counter)
  const badge = doc.createElement('div');
  badge.className = 'countme-serp-counter';
  badge.textContent = '7';
  doc.querySelectorAll('#rso .g')[0].appendChild(badge);
  const r = pageRead(doc, { mode: 'structured' });
  assert.equal(r.hasNext, true);
  assert.match(r.region, /السعودية/);
  assert.equal(r.items[0].counterPos, 7);
  assert.ok(r.stats.h3 >= 2);
});

test('AI Overview: كشف + روابط المصادر (علم ظهور مش ترتيب)', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com']), ai: true });
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.aiPresent, true);
  assert.ok(r.aiLinks.indexOf('ref-example.com') !== -1);
});

test('التدقيق الخام: الدومين مش في DOM خالص = دليل إنه فعلاً مش موجود', () => {
  const html = buildSerpHtml({ items: items(['a.com', 'b.com', 'c.com']) });
  const d = dom(html);
  const r = pageRead(d.window.document, { domain: 'mystore.com.sa', mode: 'structured' });
  assert.equal(r.audit.hits, 0);
  assert.ok(r.audit.scanned >= 3);
  assert.ok(r.audit.hosts.indexOf('a.com') !== -1);
});

test('حدود المطابقة: myshop.com جوه notmyshop.com مش لقيوة', () => {
  const html = buildSerpHtml({ items: items(['notmyshop.com', 'myshop.com']) });
  const d = dom(html);
  const r = pageRead(d.window.document, { domain: 'myshop.com', mode: 'structured' });
  assert.equal(r.audit.hits, 1, 'لازم يلاقي واحد بس (myshop.com نفسه)');
});

test('بانر الكوكيز جوّه SERP سليمة ما يقلبهاش «صفحة موافقة»', () => {
  const html = buildSerpHtml({
    items: items(['a.com', 'shop.mystore.com.sa', 'b.com']),
    footer: 'قبل أن تتابع إلى Google — المملكة العربية السعودية'
  }).replace('<div id="fbar">', '<div id="L2AGLb">Accept all</div><div id="fbar">');
  const d = dom(html);
  const r = pageRead(d.window.document, { mode: 'structured' });
  assert.equal(r.kind, 'serp', 'فيه نتايج عضوية → SERP مهما كان النص');
  assert.equal(r.total, 3);
  assert.equal(matchResults(r.items, { storeDomain: 'mystore.com.sa', matchMode: 'domain' }).position, 2);
});

test('صفحة موافقة حقيقية (بلا نتايج) لسه بتتكشف', () => {
  const d = dom(consentHtml(), 'https://consent.google.com/x');
  assert.equal(pageRead(d.window.document, {}).kind, 'consent');
});

test('صفحة تحقق فيها نص «غياب نتايج» لسه بتتكشف كابتشا', () => {
  const html = '<html><body><form id="captcha-form"></form><div id="rso"></div>'
    + '<div>Our systems have detected unusual traffic</div></body></html>';
  assert.equal(pageRead(dom(html).window.document, {}).kind, 'captcha');
});
