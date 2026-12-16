/**
 * اختبارات سلامة الواجهة: كل عنصر الواجهة بيدوّر عليه الكود موجود فعلًا،
 * وكل مسار API بينده عليه الواجهة موجود في السيرفر. (ده اللي بيمنع
 * «الصفحة فتحت بس الأزرار ميتة».)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const uiDir = path.resolve(process.cwd(), 'ui');
const html = fs.readFileSync(path.join(uiDir, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(uiDir, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(uiDir, 'app.css'), 'utf8');
const server = fs.readFileSync(path.resolve(process.cwd(), 'app', 'server.js'), 'utf8');

test('كل id بيدوّر عليه app.js موجود في index.html', () => {
  const ids = new Set();
  const re = /\$\('#([A-Za-z0-9_-]+)'\)/g;
  let m;
  while ((m = re.exec(js))) { ids.add(m[1]); }
  assert.ok(ids.size > 25, 'عدد العناصر قليل — يمكن الـregex مش شغال: ' + ids.size);
  const missing = [];
  for (const id of ids) {
    if (!new RegExp('id="' + id + '"').test(html)) { missing.push(id); }
  }
  assert.deepEqual(missing, [], 'عناصر ناقصة في HTML');
});

test('كل مسار API بينده عليه الواجهة موجود في السيرفر', () => {
  const paths = new Set();
  const re = /api\('(\/api\/[a-z/-]+)'/g;
  let m;
  while ((m = re.exec(js))) { paths.add(m[1]); }
  assert.ok(paths.size >= 8, 'مسارات API قليلة: ' + paths.size);
  const missing = [];
  for (const p of paths) {
    const bare = p.split('?')[0];
    if (!server.includes("'" + bare + "'")) { missing.push(bare); }
  }
  assert.deepEqual(missing, [], 'مسارات مش موجودة في السيرفر');
});

test('الواجهة RTL وبخط عربي محلي', () => {
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.match(css, /@font-face/);
  assert.match(css, /cairo-arabic-wght-normal\.woff2/);
  assert.ok(fs.existsSync(path.join(uiDir, 'fonts', 'cairo-arabic-wght-normal.woff2')));
});

test('مفيش سكربتات مضمّنة ولا eval في الواجهة (أمان + CSP)', () => {
  // سكربت واحد خارجي فقط
  const scripts = html.match(/<script/g) || [];
  assert.equal(scripts.length, 1, 'لازم سكربت واحد بس');
  assert.ok(!/<script>[\s\S]*?<\/script>/.test(html), 'مفيش كود مضمّن');
  assert.ok(!/\beval\s*\(/.test(js), 'مفيش eval');
  assert.ok(!/new Function/.test(js), 'مفيش new Function');
});

test('🐞 [hidden] لازم يتغلب على display:flex/grid (وإلا البانر والمودال يفضلوا ظاهرين)', () => {
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/, 'قاعدة [hidden] ناقصة');
  // الحاويات اللي بتحدد display وبتستخدم hidden
  assert.match(css, /\.modal\s*\{[^}]*display:\s*grid/);
  assert.match(css, /\.captcha-banner\s*\{[^}]*display:\s*flex/);
});

test('مفاتيح «تلقائي» موجودة ومربوطة بالإعدادات', () => {
  assert.ok(html.includes('id="autoCaptcha"'), 'مفتاح الحل التلقائي ناقص');
  assert.ok(js.includes("$('#autoCaptcha').checked"), 'المفتاح مش مربوط بالحالة');
  assert.ok(js.includes('autoCaptcha:'), 'المفتاح مش بيتحفظ في الإعدادات');
  assert.ok(html.includes('id="btnBuster"'), 'زرار تثبيت Buster ناقص');
});

test('كل زر في الشريط العلوي ليه معالج', () => {
  for (const id of ['btnStart', 'btnPause', 'btnStop', 'btnBrowser', 'btnSolved', 'btnCsv', 'btnTsv', 'btnOneShot', 'btnBuster']) {
    assert.ok(html.includes('id="' + id + '"'), 'الزر ناقص: ' + id);
    assert.ok(js.includes("$('#" + id + "').addEventListener"), 'مفيش معالج للزر: ' + id);
  }
});
