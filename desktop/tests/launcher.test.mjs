/**
 * حماية ملفات التشغيل على ويندوز.
 *
 * الدرس الفعلي (بلاغ المستخدم، أول تشغيل): start.cmd كان فيه عربي + نهايات
 * سطور لينكس (LF)، فـcmd.exe قطّع الملف لأوامر غلط وطلع:
 *   'ö' is not recognized …  'ho' …  'js' …
 * القاعدة الجديدة: أي .cmd أو .ps1 = ASCII صافي + CRLF، وأي كلام للمستخدم
 * بالعربي بيبقى جوه نافذة التطبيق (HTML) مش في الكونسول.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const CMD = path.join(root, 'start.cmd');
const PS1 = path.join(root, 'create-shortcut.ps1');
const SH = path.join(root, 'start.sh');

function bytes(f) { return fs.readFileSync(f); }

test('start.cmd: ASCII صافي (مفيش عربي ولا إيموجي ولا صندوق)', () => {
  const b = bytes(CMD);
  const bad = [];
  for (let i = 0; i < b.length; i++) {
    if (b[i] > 127) { bad.push(i); }
  }
  assert.deepEqual(bad, [], 'أول بايت غير ASCII في الموضع ' + bad[0]);
});

test('start.cmd: نهايات سطور ويندوز (CRLF) ومفيش BOM', () => {
  const b = bytes(CMD);
  assert.notEqual(b.subarray(0, 3).toString('hex'), 'efbbbf', 'BOM بيكسر أول سطر');
  const lf = (b.toString('binary').match(/\n/g) || []).length;
  const crlf = (b.toString('binary').match(/\r\n/g) || []).length;
  assert.equal(lf, crlf, 'كل سطر لازم ينتهي بـ CRLF (' + lf + ' LF مقابل ' + crlf + ' CRLF)');
});

test('start.cmd: مفيش chcp (تغيير صفحة الترميز وسط الملف بيكسر التحليل)', () => {
  assert.ok(!/chcp/i.test(fs.readFileSync(CMD, 'utf8')), 'chcp ممنوع داخل ملف الدفعة');
});

test('start.cmd: بيشتغل من أي مكان وبيشغّل المحرك الصح', () => {
  const s = fs.readFileSync(CMD, 'utf8');
  assert.match(s, /cd \/d "%~dp0"/, 'لازم يثبت مجلد التطبيق');
  assert.match(s, /app\\main\.js/, 'لازم يشغّل app\\main.js');
  assert.match(s, /where node/, 'لازم يفحص Node');
  assert.match(s, /:nonode/, 'لازم فيه مسار واضح لما Node مش مسطّب');
  assert.match(s, /pause/, 'لازم يستنى عشان المستخدم يقرأ الخطأ');
});

test('create-shortcut.ps1: ASCII + CRLF (PowerShell 5.1 بيقرأ غير ASCII كـANSI)', () => {
  const b = bytes(PS1);
  assert.notEqual(b.subarray(0, 3).toString('hex'), 'efbbbf');
  for (let i = 0; i < b.length; i++) {
    assert.ok(b[i] < 128, 'بايت غير ASCII في الموضع ' + i);
  }
  const txt = b.toString('binary');
  assert.equal((txt.match(/\n/g) || []).length, (txt.match(/\r\n/g) || []).length);
});

test('start.sh: نهايات سطور لينكس (CRLF بيكسر bash)', () => {
  const b = bytes(SH);
  assert.ok(!b.includes('\r'), 'start.sh لازم يبقى LF');
  assert.match(b.toString('utf8'), /^#!\/usr\/bin\/env bash/);
});

test('بانر التشغيل في main.js ASCII (كونسول ويندوز مش بيعرض عربي)', () => {
  const s = fs.readFileSync(path.join(root, 'app', 'main.js'), 'utf8');
  const logLines = s.split('\n').filter((l) => /\blog\(/.test(l) && !/console\.log/.test(l));
  const arabic = logLines.filter((l) => /[^\x00-\x7F]/.test(l));
  assert.deepEqual(arabic, [], 'سطور اللوج لازم تبقى ASCII');
  assert.match(s, /NODE_MAJOR < 20/, 'لازم حارس إصدار Node برسالة ASCII');
});
