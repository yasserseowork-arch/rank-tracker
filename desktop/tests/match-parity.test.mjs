/**
 * اختبار التطابق مع الإضافة: نفس عين المطابقة بالظبط.
 * لو أي نسخة اتعدلت لوحدها، الاختبار ده بيقع فورًا (حماية من الانحراف).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ext from '../../rank-tracker/src/background/core/match.js';
import * as app from '../app/engine/cmatch.js';

const FMTS = ['normalizeArabic', 'normalizeHost', 'registrable', 'hostMatches', 'nameMatches'];

test('الدوال المشتركة موجودة في النسختين', () => {
  for (const f of FMTS) {
    assert.equal(typeof ext[f], 'function', 'الإضافة ناقصة ' + f);
    assert.equal(typeof app[f], 'function', 'التطبيق ناقص ' + f);
  }
});

const HOSTS = [
  'www.mystore.com.sa', 'shop.mystore.com.sa', 'mystore.com.sa', 'MYSTORE.COM.SA',
  'notmystore.com', 'mystores.com', 'mystore.com', 'noon.com', 'www.noon.com',
  'm.mystore.com.sa', 'store.mystore.com.sa', 'blog.mystore.com.sa', 'aetherion.com.sa',
  'atherion.com.sa', 'sub.domain.co.uk', 'x.co.uk', '', 'example'
];

const TARGETS = ['mystore.com.sa', 'noon.com', 'com.sa', 'mystore', 'aetherion.com.sa', '', 'example'];

test('hostMatches: 126 حالة — صفر فرق عن الإضافة', () => {
  let n = 0;
  for (const h of HOSTS) {
    for (const t of TARGETS) {
      assert.equal(app.hostMatches(h, t), ext.hostMatches(h, t), `hostMatches(${h}, ${t})`);
      n++;
    }
  }
  assert.equal(n, HOSTS.length * TARGETS.length);
});

test('normalizeArabic: تطبيع عربي متطابق (تشكيل/همزات/تاء/أرقام)', () => {
  const samples = [
    'مُتجَري للأزياء', 'أزياء نسائية', 'إلكترونيات', 'آيفون ١٥', 'عبايات',
    'MY STORE', '  مسافات   زيادة  ', '', 'لا شيء', 'ة ى آ أ إ ٱ'
  ];
  for (const s of samples) {
    assert.equal(app.normalizeArabic(s), ext.normalizeArabic(s), 'normalizeArabic(' + s + ')');
  }
});

test('normalizeHost / registrable متطابقين', () => {
  for (const h of HOSTS) {
    assert.equal(app.normalizeHost(h), ext.normalizeHost(h));
    assert.equal(app.registrable(h), ext.registrable(h));
  }
});

test('nameMatches: 40 حالة أسماء عربية/إنجليزية', () => {
  const names = ['متجري', 'متجر الأزياء', 'My Store', 'أزياء البر', 'فساتين البر'];
  const hays = [
    'متجري — أفضل عبايات', 'متجر الازياء النسائية', 'my store online', 'متجر تاني',
    'فساتين البر | أزياء نسائية', 'لا علاقة', '', 'متجر'
  ];
  for (const nm of names) {
    for (const hay of hays) {
      assert.equal(app.nameMatches(hay, nm), ext.nameMatches(hay, nm), `nameMatches(${hay.slice(0, 20)}, ${nm})`);
    }
  }
});

test('matchResults: نفس النتيجة على قوائم نتايج متنوعة', () => {
  const lists = [
    [
      { url: 'https://a.com/1', host: 'a.com', title: 'أ', snippet: '' },
      { url: 'https://shop.mystore.com.sa/p', host: 'shop.mystore.com.sa', title: 'متجري', snippet: '' }
    ],
    [
      { url: 'https://noon.com/x', host: 'noon.com', title: 'نون', snippet: '', text: 'https://noon.com/store-name' }
    ],
    [
      { url: 'https://b.com', host: 'b.com', title: 'عنوان فيه متجري', snippet: '' }
    ],
    []
  ];
  const cfgs = [
    { storeDomain: 'mystore.com.sa', matchMode: 'domain' },
    { storeDomain: 'mystore.com.sa', matchMode: 'both' },
    { storeName: 'متجري', matchMode: 'name' },
    { storeName: 'متجري', storeNameEn: 'My Store', matchMode: 'both' },
    { storeDomain: 'noon.com', storeDomainPath: 'store-name', matchMode: 'domain' },
    { storeDomain: 'noon.com', storeDomainPath: 'other', matchMode: 'domain' },
    {}
  ];
  for (const items of lists) {
    for (const cfg of cfgs) {
      const a = app.matchResults(items.map((x) => ({ ...x })), cfg);
      const e = ext.matchResults(items.map((x) => ({ ...x })), cfg);
      assert.equal(a.found, e.found, 'found للـ' + JSON.stringify(cfg));
      assert.equal(a.position, e.position, 'position للـ' + JSON.stringify(cfg));
      assert.equal((a.matched && a.matched.url) || null, (e.matched && e.matched.url) || null);
    }
  }
});
