import test from 'node:test';
import assert from 'node:assert/strict';
import * as extUrl from '../../rank-tracker/src/background/core/urlkit.js';
import { buildSearchUrl, buildPageUrl, isSorry, isSearch, queryOf } from '../app/engine/curl.js';

test('رابط البحث = نفس عقيدة الإضافة حرفيًا (بايت-ببايت)', () => {
  const cases = [
    ['عبايات نسائية', {}],
    ['فستان سواريه', { gl: 'sa', hl: 'ar' }],
    ['  مسافات  ', {}],
    ['iphone 15', { googleHost: 'www.google.com.sa' }],
    ['كلمة & رموز؟', {}]
  ];
  for (const [kw, cfg] of cases) {
    assert.equal(buildSearchUrl(kw, cfg), extUrl.buildSearchUrl(kw, cfg), 'رابط مختلف عن الإضافة: ' + kw);
  }
});

test('ممنوعات الرابط: مفيش num ولا pws ولا ie (بصمات بوت)', () => {
  const u = buildSearchUrl('عبايات', {});
  assert.ok(!/[?&]num=/.test(u), 'num=100 ممنوع');
  assert.ok(!/[?&]pws=/.test(u), 'pws=0 ممنوع');
  assert.ok(!/[?&]ie=/.test(u), 'ie=utf-8 مش موجود في لينك إيدي');
  assert.ok(u.startsWith('https://www.google.com/search?q='), u);
});

test('gl/hl بيتثبتوا بس لما المستخدم يكتبهم بنفسه', () => {
  const plain = new URL(buildSearchUrl('test', {}));
  assert.equal(plain.searchParams.get('gl'), null);
  assert.equal(plain.searchParams.get('hl'), null);
  const pinned = new URL(buildSearchUrl('test', { gl: 'SA', hl: 'AR' }));
  assert.equal(pinned.searchParams.get('gl'), 'sa');
  assert.equal(pinned.searchParams.get('hl'), 'ar');
});

test('صفحة تانية: start=10 و start=20 زي زرار «التالي»', () => {
  const p0 = buildPageUrl('kw', {}, 0);
  assert.ok(!/start=/.test(p0));
  const p1 = new URL(buildPageUrl('kw', {}, 1));
  assert.equal(p1.searchParams.get('start'), '10');
  const p3 = new URL(buildPageUrl('kw', { gl: 'sa' }, 3));
  assert.equal(p3.searchParams.get('start'), '30');
  assert.equal(p3.searchParams.get('gl'), 'sa');
});

test('أدوات الروابط: كشف /sorry/ و /search', () => {
  assert.equal(isSorry('https://www.google.com/sorry/index?continue=x'), true);
  assert.equal(isSorry('https://www.google.com/search?q=x'), false);
  assert.equal(isSearch('https://www.google.com/search?q=x'), true);
  assert.equal(isSearch('https://www.google.com/maps'), false);
  assert.equal(queryOf('https://www.google.com/search?q=abc', 'q'), 'abc');
});
