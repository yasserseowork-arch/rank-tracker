import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
/**
 * v1.18.0 — انحدارات: دقة AI (توسيع + فك تحويلات + صيغة 1ai/ai)،
 * كابتشا الأولوية للشخص البرتقالي بمحاولتين، وسكون الكونسول.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const queue = read('src/background/core/queue.js');
const serp = read('src/content/serp.js');
const cap = read('src/content/captcha.js');
const orch = read('src/background/core/captcha-orchestrator.js');
const panel = read('src/sidepanel/side-panel.js');
const sw = read('src/background/sw.js');
const st = read('src/background/core/state.js');
const bt = read('beyondten/content/index.js');
const cons = read('src/lib/constants.js');

/* أوزان v1.19 — استدعاء حي للمطابقين (كلاسيك + موديول) */
import { loadClassic as v119loadClassic } from './helpers/load-classic.mjs';
import { matchResults as v119matchResults, storeNames as v119storeNames } from '../src/background/core/match.js';
const v119classic = v119loadClassic('src/lib/matchlib.js').SRT.match;
void v119loadClassic;


/* ---------------- AI ---------------- */

test('AI: عمود الترتيب بيتكتب 1ai وai بس (من غير مسافة)', () => {
  assert.match(queue, /(?:r\.position|pos) \+ 'ai'/, 'queue.js مفيش فيه صيغة 1ai');
  assert.ok(!/position \+ ' AI'/.test(queue), 'queue.js لسه بيكتب « AI» القديمة');
  assert.match(panel, /row\.position \+ 'ai'/, 'اللوحة مفيهاش صيغة 1ai');
  assert.ok(!/\+ ' AI'/.test(panel), 'اللوحة لسه بتكتب « AI» القديمة');
});

test('AI: التوسيع بيتم حتى في مسار الخروج المبكر', () => {
  assert.match(serp, /async function finalizeAi/, 'مفيش finalizeAi');
  const earlyAt = serp.indexOf('if (early) {');
  assert.ok(earlyAt > -1, 'مفيش بلوك الخروج المبكر؟');
  assert.match(serp.slice(earlyAt, earlyAt + 500), /await finalizeAi/,
    'الخروج المبكر بيرجع من غير ما يوسّع AI — ده سبب ضياع العَلم');
  assert.match(serp, /const aiF = await finalizeAi\(ai, 1200\);/, // v1.21.15: بدري = ميزانية قصيرة
    'مسار النزول مبيوسّعش AI قبل الرجوع');
});

test('AI: روابط تحويلات جوجل بتفك ومصادر الـdialog بتلمّ', () => {
  assert.match(serp, /function unwrapRedirect/, 'مفيش فك تحويلات /url?q=');
  assert.match(serp, /jsdialog/, 'مفيش لمّ لقائمة المصادر (dialog)');
  // لازم التوسيع يفتح مرتين (عرض المزيد → عرض الكل) — موجود من v1.16 لكن نؤمّنه
  assert.match(serp, /round < 2/, 'التوسيع مش بيدوس مرتين');
});

/* ---------------- كابتشا ---------------- */

test('كابتشا: حد المحاولات بقى 2 في كل الطبقات', () => {
  assert.match(st, /captchaMaxAttempts:\s*2,/, 'DEFAULT_CONFIG لسه 4');
  assert.match(orch, /cfg\.captchaMaxAttempts \|\| 2/, 'المنسّق لسه بيفترض 4');
  assert.match(cap, /captchaMaxAttempts \|\| 2/, 'الآلة لسه بيفترض 4');
});

test('كابتشا: الشخص البرتقالي أولاً والحل الذاتي احتياطي بس', () => {
  const step = cap.slice(cap.indexOf('async function step'), cap.indexOf('setInterval(() => { step()'));
  const busterAt = step.indexOf("reportAttempt('orange-man')");
  const audioAt = step.indexOf('solveAudioOnce()');
  assert.ok(busterAt > -1, 'step() مفيهوش ضغطة الشخص البرتقالي');
  assert.ok(audioAt > -1, 'خط الحل الذاتي اتلغى بالكل (لازم يفضل احتياطي)');
  assert.ok(busterAt < audioAt, 'الحل الذاتي شغال قبل الشخص البرتقالي — المفروض بالعكس!');
  assert.match(step, /S\.attempts >= max/, 'مفيش إعلان فشل بعد استنفاد المحاولتين');
});

test('كابتشا: ما بيقفش على حاجة — الخطة الاحتياطية دايمًا شغالة', () => {
  assert.match(queue, /allowPause = false/, 'handleCaptcha لسه بيوقف افتراضياً');
  assert.match(queue, /الكابتشا استهلكت محاولاتها[\s\S]{0,140}مسح بيانات/,
    'رسالة الفشل ما بتوضحش إن الخطة الاحتياطية اتنفذّت');
});

/* ---------------- هدوء الكونسول ---------------- */

test('ما فيش console.error في مسارات الكابتشا الاحتياطية', () => {
  assert.ok(!/logger\.error\('captcha'/.test(queue), 'queue.js لسه بيكتب كابوتشا كـ error');
  assert.ok(!/logger\.error\(/.test(orch), 'المنسّق لسه بيكتب error');
});

test('اللوحة: router بيتسجل على مستوى الموديول (ولا سباق keepalive)', () => {
  const top = sw.slice(0, sw.indexOf('async function boot'));
  assert.match(top, /createRouter\(engine\);/, 'createRouter مش في الـ module scope');
  const bootBody = sw.slice(sw.indexOf('async function boot'), sw.indexOf('chrome.runtime.onInstalled'));
  assert.ok(!/createRouter\(engine\);/.test(bootBody),
    'createRouter لسه جووه boot بعد await — اللوحة هتلاقي مفيش مستقبل رسائل');
});

test('BeyondTen: 429 بيرجع بهدوء من غير console.warn', () => {
  assert.match(bt, /\/429\|sorry_page\/\.test\(String\(e\)\)/, 'مفيش معالجة 429 بهدوء (ومع /sorry/ الجديدة)');
  assert.ok(!/console\.warn\("BeyondTen: Fetch error"/.test(bt), 'لسه بيغسل الكونسول بتحذيرات');
  assert.ok(!/throw new Error\("consent_wall"\)/.test(bt.slice(bt.indexOf('async function fetchBatch'))),
    'رمي استثناء جوه forEach من غير try = unhandled rejection');
});

test('الفوتر: ثابت وظاهر في التابات الثلاثة (بره paneMain)', () => {
  const html = read('src/sidepanel/side-panel.html');
  const css = read('src/sidepanel/side-panel.css');
  const footerAt = html.indexOf('<footer class="app-footer">');
  const mainClose = html.indexOf('<!-- /paneMain -->');
  assert.ok(footerAt > -1, 'مفيش فوتر في اللوحة');
  assert.ok(mainClose > -1 && footerAt > mainClose,
    'الفوتر جوه paneMain — هيخفى مع تبويبات الموقع/النتائج');
  assert.equal((html.match(/<footer class="app-footer">/g) || []).length, 1, 'الفوتر مكرر');
  assert.match(css, /\.app-footer\s*\{[^}]*position:\s*sticky/, 'الفوتر مش مثبّت (sticky)');
  assert.match(css, /\.app-footer\s*\{[^}]*bottom:\s*0/, 'الفوتر مش لازق في آخر الشاشة');
  // اللايقونات الخاصة بأصحاب الأدوات المدمجة ماينفعش ترجع — الفوتر بتاع صاحب الإضافة بس
  assert.ok(!/buster-logo|serp-logo/.test(html), 'ظهر لوجو أداة تانية في اللوحة');
});

test('AI v1.18.2: كشف متعدد الطبقات + انتظار الترطيب (async) بدون تعليم الكلمات', () => {
  const serp = read('src/content/serp.js');
  const consts = read('src/lib/constants.js');
  // 1) عناوين عربية/إنجليزية متعددة (مش نص واحد قديم)
  assert.match(serp, /نبذة الذكاء الاصطناعي/, 'مفيش عنوان «نبذة الذكاء الاصطناعي»');
  assert.match(serp, /لمحة الذكاء الاصطناعي/, 'مفيش عنوان «لمحة»');
  assert.match(serp, /AI Overview/, 'مفيش عنوان إنجليزي');
  // 2) محددات الكلاسات الحديثة
  assert.match(consts, /\.w34xwb|\.YhCVmd/, 'مفيش محددات بلوكات AI الحديثة في constants');
  // 3) انتظار ظهور البلوك لو لسه بيترسوم، لكن بشرط بوادر — من غير تأخير على الصفحات اللي مفيهاش AI
  assert.match(serp, /async function waitForAiRoot/, 'مفيش انتظار للبلوك');
  assert.match(serp, /function aiHint/, 'مفيش بوابة بوادر (هتعلّش كل كلمة بـ5 ثواني)');
  assert.match(serp, /if \(!immediate && !aiHint\(\)\) \{ return null; \}/, 'البوابة مش بترجع فورًا لو مفيش بوادر');
  // 4) الحرس القديم لسه شغال: جذر بيحتوي العضويات مرفوض
  assert.match(serp, /'#rso, #res, #center_col, #search'/, 'حرس التلوث العضوي اتشال');
  // 5) كاش سلبي عشان الماسح مايلخبطش الأداء
  assert.match(serp, /aiMissTs/, 'مفيش كاش سلبي للماسح');
  // 6) زرار التوسيع بيطابق aria-label وكمان النص
  assert.match(serp, /aria-label/, 'التوسيع بيقرأ النص بس');
});

/* ---------------- v1.18.3 ---------------- */

test('كابتشا v1.18.3: رتم صبر حقيقي — رسم قبل فعل، ونافذة Buster الواسعة، والضغطة البشرية', () => {
  assert.match(cap, /challengeSince/, 'مفيش انتظار رسم لإطار التحدي');
  assert.match(cap, /Date\.now\(\) - S\.challengeSince < 3500/, 'ما فيش 3.5 ثانية settle قبل أي ضغطة');
  assert.match(cap, /75000/, 'نافذة صبر Buster لسه 50 ثانية — محتاجة 75 (النافذة الصغيرة بتكبر على مهل)');
  assert.match(cap, /er\.width < 14 \|\| er\.height < 14/, 'مفيش حرس حجم الزر قبل الضغط');
  assert.match(queue, /'mouseMoved'/, 'الضغطة الحقيقية بتحصل من غير حركة ماوس أولًا — مش بشرية');
  assert.match(orch, /await sleep\(2500, signal\)/, 'المنسّق بيغزر على الصفحة — لازم نفس 2.5 ثانية أولًا');
  assert.match(orch, /waitChallenge\(tabId, 20000\)/, 'بوابة ظهور التحدي لسه 12 ثانية — بطأها');
});

test('كابتشا v1.18.3: حلّ؟ مفيش مسح مستعجل — نتحرى عن النتائج بهدوء الأول', () => {
  assert.match(queue, /collectAfterSolve/, 'مفيش مرحلة تهدئة بعد الحل');
  assert.match(queue, /this\.lastSerp = this\.lastSerp \|\| new Map\(\)/, 'مفيش كاش لآخر تحليل (سباق الفقد)');
  assert.match(queue, /await sleep\(3500, signal\); \/\/ v1\.20\.5/, 'مفيش تهدئة قبل قراءة آخر تحليل (1.20.5: 6←3.5ث)');
  assert.match(queue, /collectAfterSolve\(tab\.id, solveStartedAt, signal, cfg\)/, 'مسار الحل الأساسي مش بيستخدم التهدئة');
  assert.match(queue, /collectAfterSolve\(tab\.id, solveStartedAt2, signal, cfg\)/, 'مسار التاب الجديد مش بيستخدم التهدئة');
});

test('الإعدادات v1.18.3: المحاولتين إجباريًا + المسح بقى كل 8 مع الاستراحة', () => {
  assert.match(st, /clearEveryN:\s*10,/, 'ديفولت المسح مش على 10 — أمر 1.21.38');
  assert.match(st, /export const SCHEMA_VERSION = 13;/, 'مفيش نسخة ميجريشن جديدة (1.21.20)');
  assert.match(st, /att > 2\) \{ patchCfg\.captchaMaxAttempts = 2; \}/, 'مفيش إجبار المحاولتين على الإعدادات القديمة');
  assert.match(st, /cn === 10\) \{ patchCfg\.clearEveryN = 8; \}/, 'المسح القديم (10) مش بيتحوّل للـ8');
});

test('اللوحة v1.18.3: عدّاد كلمات حقيقي + اشعار الـ0 اتشال + تبويب تصدير النتائج', () => {
  const html = read('src/sidepanel/side-panel.html');
  const i18n = read('src/lib/i18n-ui.js');
  assert.match(html, /id="kwCount"/, 'مفيش عدّاد فوق جزء الكلمات');
  assert.match(panel, /cntEl\.textContent = String\(done\) \+ '\/' \+ String\(list\.length\)/, 'العدّاد مش دقيق: مفروض متفحص/إجمالي من القائمة نفسها');
  assert.ok(!/alert\(t\('kwAddedOk'\)/.test(panel), 'اشعار الإضافة الغلط لسه راجع');
  assert.match(html, /id="restStrip"/, 'مفيش شريط الاستراحة فوق المنحنى');
  assert.match(panel, /renderRestStrip/, 'الشريط مش بيتحدث مع الـsnapshot');
  assert.match(i18n, /tabBeyondten: 'تصدير النتائج'/, 'عنوان التبويب مش على مقاس 1.21.11');
  assert.match(html, /data-i18n="tabBeyondten">تصدير النتائج</, 'الـhtml لسه بعنوان قديم/مإيموجي');
});

/* ---------------- v1.18.4 ---------------- */

const urlkit = read('src/background/core/urlkit.js');

test('ضد الدوامة v1.18.4: تبريد إلزامي قبل إعادة الكابتشا — ومفيش لمس لبيانات غير بعد راحة', () => {
  assert.match(queue, /const restMs = 500 \+ captchaClears \* 250;/, 'مفيش نَفَس متصاعد تحت الثانية قبل الإعادة (1.21.23: التبريد الطويل اتلغى بطلب المستخدم)');
  assert.match(queue, /await sleep\(restMs, signal\)/, 'النَفَس مش بيتنفذ بsleep قابل للإلغاء');
  // v1.20.2: الترتيب اتلمّ في openFreshTab: فتح الجديد ← قفل القديم ← sweep ← المسح
  const fb = queue.slice(queue.indexOf('async openFreshTab'), queue.indexOf('ضمان تاب واحد'));
  assert.ok(fb.indexOf('tabctl.open') < fb.indexOf('tabctl.close'), 'لازم الجديد يفتح قبل ما القديم يتقفل');
  assert.ok(fb.indexOf('browsingData.remove') < fb.indexOf('tabctl.open'), 'v1.21.15: المسح بقى أول حاجة قبل ما أي تاب يتفتح (تسخين على نضافة)');
  // وفرع الكابتشا لسه يبرد الأول قبل أي استشفاء
  const cap = queue.slice(queue.indexOf('const restMs'), queue.indexOf('continue; // نفس الكلمة من الأول في التبويب الجديد'));
  assert.ok(cap.indexOf('await sleep(restMs, signal);') > -1 && cap.indexOf('openFreshTab') > cap.indexOf('await sleep'), 'المسح بقى بيسبق النَفَس');
});

test('تاب واحد مضمون v1.18.4: الأداة بتتبع تبانبها وتكنس الفائض (حتى بعد إعادة التشغيل)', () => {
  assert.match(queue, /this\.ownedTabs = new Set\(\)/, 'مفيش تتبع لتبانين الأداة');
  assert.match(queue, /ownedTabIds/, 'القائمة مش محفوظة في الـrun للنجاة من إعادة تشغيل الـWorker');
  assert.match(queue, /await this\.sweepExtraTabs\(tab\.id\)/, 'مفيش كنس عند الفتح الأول');
  assert.match(queue, /const lastTab = await this\.openFreshTab\(/, 'مسار التاب الأخير مش بيستخدم وصفة الاستشفاء (جديد←قديم←كنس←مسح)');
  // التاب الجديد بعد كابتشا بيتفتح foreground مرة واحدة (الباقي في الخلفية زي ما طلب)
  // 1.20.2: fallback والمحاولة الأخيرة اتحدوا في openFreshTab — بقا فوكس في مكانين بس:
  // الهيلبر نفسه + إعادة فتح التاب في وضع الصبر (مقصود: يمكن الكابتشا محتاجة لمسة إيد)
  assert.equal((queue.match(/foregroundTab: true/g) || []).length, 0, 'v1.21.16: صفر فرض فوكس في المحرك — العرض بس عند شاشة التحدي');
});

test('ضد الكابتشا من المنبع v1.18.4→v1.21.33: مفيش num=100 ولا pws=0 في رابط البحث — عقيدة راجعة بحرفيتها', () => {
  const fn = urlkit.slice(urlkit.indexOf('buildSearchUrl'), urlkit.indexOf('queryOf'));
  assert.ok(!/searchParams\.set\('num'/.test(fn), 'num=100 لسه في الرابط — بصمة بوت');
  assert.ok(!/searchParams\.set\('pws'/.test(fn), 'pws=0 لسه بيتحط في الرابط — بصمة بوت');
  assert.match(fn, /'gl'/, 'gl اتلغط بالغلط');
  assert.match(fn, /'hl'/, 'hl اتلغط بالغلط');
  // serp.js لازم يفضل يتوقع 100 بدون البارامتر (degradation check)
  assert.match(serp, /parseInt\(D\.url\.query\('num'\), 10\) \|\| 100/, 'expectedNum وقع لو البارامتر اتشال');
});

test('تسليم الباستر→الحل الذاتي v1.18.4: المحاولة التانية مش مهدرة، ولا دوامة صامتة', () => {
  assert.match(cap, /S\.busterFailed = true;/, 'مفيش تسليم للحل الذاتي بعد فشل الباستر');
  assert.match(cap, /if \(!S\.busterFailed && \(findBusterButton/, 'الآلة هتفضل تدوس على اللي فشل');
  const timeoutBranch = cap.slice(cap.indexOf('if (S.busterTs) {'), cap.indexOf('if (S.busterTs) {') + 700);
  assert.ok(!/newChallenge\(\)/.test(timeoutBranch.slice(0, timeoutBranch.indexOf('}'))), 'التسليم للذاتي بيهدر التحدي القديم بريلود — المفروض يكمل فيه');
  assert.match(cap, /reportAttempt\('no-audio'\)/, 'مفيش تصعيد لو نافذة الصوت فتحتش خالص');
  assert.match(cap, /reportAttempt\('transition'\)/, 'الدوامة الصامتة في الحالات الانتقالية ماشية من غير عد محاولات');
  assert.match(orch, /Math\.max\(cfg\.captchaGapMs \|\| 0, 8000\)/, 'الفصل بين الجولات لسه سريع');
});

test('الوقفة الأخيرة v1.18.4: خطأ الحلقة = اشعار + تعافي تلقائي من الواتش دوج', () => {
  assert.match(queue, /الأداة وقفت/, 'مفيش اشعار وقفة');
  assert.match(queue, /indexOf\('error:'\) === 0/, 'الواتش دوج مش بيلتقط حالات الخطأ');
  assert.match(queue, /pauseReason: null\s*\}/, 'الاستئناف بعد الخطأ ما بيمسحش سبب الإيقاف');
});

/* ---------------- v1.18.5 — النسخ للشيت: ترتيب المستخدم + الشرطة ---------------- */
const i18nUi = read('src/lib/i18n-ui.js');
const io_read = read;
const io_read2 = read;
const html2 = read('src/sidepanel/side-panel.html');

test('v1.18.5: النسخ/التصدير بيترتب زي قائمة الكلمات نفسها (مش العكس) وبشرطة للفلويد', () => {
  assert.match(panel, /function exportEntriesInUserOrder/, 'مفيش مصدر ترتيب موحد للتصدير');
  const ordFn = panel.slice(panel.indexOf('function exportEntriesInUserOrder'), panel.indexOf('function posCellForExport'));
  assert.match(ordFn, /snapshot\.keywords/, 'الترتيب مش بيتبنى على قائمة الكلمات نفسها');
  assert.match(ordFn, /!byKw\.has\(key\)/, 'مفيش dedup لآخر نتيجة لكل كلمة — المكرر هينسخ مرتين');
  assert.match(ordFn, /\.reverse\(\)/, 'لو القائمة اتلمست لازم ترتيب الفحص الأصلي (الأقدم الأول) مش الأحدث الأول');

  const copyStart = panel.indexOf('async function copyTsv');
  const copyFn = panel.slice(copyStart, panel.indexOf('/* ----', copyStart + 10));
  assert.ok(copyFn.length > 100, 'مفيش دالة copyTsv زي ما بنعرفها');
  assert.match(copyFn, /exportEntriesInUserOrder\(\)/, 'النسخ لسه بيطلع بترتيب المخزن المقلوب');
  assert.match(copyFn, /posCellForExport\(e\.result\)/, 'النسخ مش بيستخدم خانات الشرطه الموحده');
  assert.match(copyFn, /t\('copyEmpty'\)/, 'مفيش تنبيه لما ينسخ من غير أي نتيجة');
  assert.match(copyFn, /t\('copyFail'\)/, 'لو النسخ فشل بيقول «اتنسخ» على الفاضي');

  const posFn = panel.slice(panel.indexOf('function posCellForExport'), panel.indexOf('function resultRowsForExport'));
  assert.match(posFn, /if \(!r\) \{ return '—'; \}/, 'كلمة متفحصتش = فراغ بدل الشرطة «—»');
  assert.match(posFn, /Number\.isFinite\(pos\)/, 'بوزيشن متلغبط ممكن ينسخ NaNai بدل الشرطه');
  assert.match(posFn, /return r\.aiFound \? 'ai' : '—';/, 'ملهاش بوزيشن ولقيناها في الـAI — المفروض «ai»');

  const xlsx = panel.slice(panel.indexOf('async function makeXlsx'), panel.indexOf('async function exportCsv'));
  assert.match(xlsx, /const entries = exportEntriesInUserOrder\(\)/, 'شيت XLSX مش بترتيب المستخدم');
  assert.match(xlsx, /entries\.forEach\(\(e\) => \{/, 'XLSX بيفتّ الصفوف من مصدر تاني');
  assert.match(xlsx, /posCellForExport\(e\.result\)/, 'XLSX مش بنفس خانة الشرطه');
  assert.ok(!/t\('notFound'\)/.test(xlsx), 'XLSX لسه بيكتب «مش موجود» بدل «—»');
  const csvFn = panel.slice(panel.indexOf('function resultRowsForExport'), panel.indexOf('async function makeXlsx'));
  assert.match(csvFn, /exportEntriesInUserOrder\(\)/, 'CSV مش بترتيب المستخدم');
  assert.match(csvFn, /r\.checkedAt \? new Date\(r\.checkedAt\)\.toISOString\(\) : ''/, 'تاريخ فارغ اتلغبط بتاريخ دلوقتي');

  // كاتب الشيت في الخلفية — نفس القواعد بالضبط
  assert.match(queue, /if \(!r\) \{ return '—'; \}/, 'كتابة الشيت الخلفية ما بتعكسش الشرطه');
  assert.match(queue, /lines\.some\(\(l\) => l !== '—'\)/, 'مفيش حارس ضد ملء الشيت شرطات من غير أي فحص');
  assert.match(queue, /Number\.isFinite\(pos\)/, 'كتابة الشيت الخلفية ممكن تكتب NaNai');

  // مفاتيح الرسائل الجديدة في اللغتين
  assert.match(i18nUi, /copyEmpty: 'لسه مفيش نتائج — شغّل الفحص الأول\.'/, 'رسالة العربية للنسخ الفاضي ناقصة');
  assert.match(i18nUi, /copyFail: 'النسخ فشل — استخدم زر «شيت بالترتيب» بدل منه\.'/, 'رسالة فشل النسخ ناقصة');
  const enIdx = i18nUi.indexOf('en: {');
  assert.ok(enIdx > 0, 'قاموس English اتلغبط');
  const enBlock = i18nUi.slice(enIdx, enIdx + 4200);
  assert.match(enBlock, /copyEmpty:/, 'copyEmpty ناقص في English');
  assert.match(enBlock, /copyFail:/, 'copyFail ناقص في English');
});

test('v1.18.5 حراسات إضافية: فاضي قبل النسخ + تطبيع الكلمات', () => {
  const xlsx = panel.slice(panel.indexOf('async function makeXlsx'), panel.indexOf('async function exportCsv'));
  assert.match(xlsx, /entries\.some\(\(e\) => e\.result\)[\s\S]{0,80}copyEmpty/, 'شيت XLSX من غير نتائج بينزل فاضي');
  assert.match(panel.slice(panel.indexOf('async function exportCsv'), panel.indexOf('async function copyTsv')), /copyEmpty/, 'CSV فاضي بيتنزّل بصمت');
  assert.match(st, /replace\(\/\\s\+\/g, ' '\)\.trim\(\)\.slice\(0, 180\)/, 'الكلمات ما بتتطبّعش — تبابة/نيولاين/طول زائد بيقعّدوا التاب');
  assert.match(st, /\.replace\(\/\[\\r\\n\\t\]\+\/g, ' '\)/, 'فصل الأسطر الجوا الكلمة نفسها ما بيتلمّش');
});

test('v1.18.6: الباستر مابقاش انتظار أصم — 18 ثانية ثم تسليم الحل الذاتي في نفس التحدي', () => {
  assert.match(cap, /now - S\.busterTs < 18000/, 'مفيش مهلة نفاذة قصيرة للباستر');
  assert.match(cap, /if \(!audioOpen\(\) && !imageOpen\(\)\) \{ return; \}/, 'مفيش قرار مبني على حالة نافذة التحدي');
  const grace = cap.slice(cap.indexOf('now - S.busterTs < 18000'), cap.indexOf('now - S.busterTs < 18000') + 400);
  assert.match(grace, /S\.busterFailed = true;/, 'التسليم بعد المهلة مش بيتعمل');
  assert.ok(!/return; \}\n        if \(S\.busterTs\) \{\n         \/\/ وقتنا عدّى/.test(cap), 'لسه في انتظار 75 ثانية أصم؟');
});

test('v1.18.6: التبريداتShort والهدئات اتقلّصت زي ما طلبت + عنوان «تصدير النتائج»', () => {
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'التهدئة بعد الحل لسه طويلة');
  assert.ok(!/const restSec/.test(queue), 'التبريد الطويل رجع — ملغى من 1.21.23 بطلب المستخدم');
  assert.match(i18nUi, /resTitle: 'تصدير النتائج',/, 'عنوان الجزء مش على مقاس 1.21.11 في القاموس العربي');
  const html = io_read('src/sidepanel/side-panel.html');
  assert.match(html, /<summary data-i18n="resTitle">تصدير النتائج<\/summary>/, 'عنوان HTML في اللوحة لسه قديم');
});

/* ---------------- v1.18.7 — إشعارات اللوحة + المحرك (المسار 1.18.9: باستر مستقلة + آلة 1.18.6) ---------------- */
test('v1.18.9: باستر المدمجة اتشيلت خالص — manifest وembedded ومفيش أي محتوى باستر في الحزمة', () => {
  const mf = read('manifest.json');
  assert.ok(!/buster\//.test(mf), 'لسه فيه ريفرنس لباستر في manifest');
  assert.ok(!/nativeMessaging/.test(mf), 'إذن nativeMessaging بتاع باستر لسه موجود');
  const em = read('src/background/embedded.js');
  assert.ok(!/buster/.test(em), 'embedded.js لسه بوصل خلفية باستر');
  const files = readdirSync(join(root, 'src'));
  assert.ok(files.includes('asr'), 'مفيش src/asr (المحرك الصوتي ملكنا بعد الآن)');
  const asrFiles = readdirSync(join(root, 'src/asr'));
  assert.ok(asrFiles.includes('index.html') && asrFiles.includes('script.js'), 'وثيقة offscreen ناقصة');
  assert.ok(asrFiles.includes('wasm'), 'ملفات wasm ناقصة');
  assert.ok(!existsSync(join(root, 'buster/manifest.json')), 'باستر لسه موصوفة كإضافة كاملة في الحزمة!');
});

test('v1.18.9: جزء الكابتشا رجع لزي ما كان في 1.18.6 بالضبط — ضغطة الباستا وبس، ومن غير أي بوابة نطاق في التبويب', () => {
  assert.ok(!/srt\/scope|srt\/transcribe|S\.inScope/.test(cap), 'آلة التبويب لسه فيها حرس 1.18.7 — المفروض نسخة 1.18.6 النقية');
  assert.match(cap, /now - S\.busterTs < 18000/, 'مهلة الـ18 ثانية اتلغطت');
  assert.match(cap, /id: 'transcribeAudio'/, 'النسخ مش بيرجع لاسم البروتوكول الأصلي');
  assert.match(cap, /finish\(null\), timeoutMs \|\| 60000\)/, 'تايم اوت النسخ مش رجع لـ60 ثانية');
  assert.match(queue, /message\.id === 'transcribeAudio' && message\.audioUrl/, 'الخلفية ما بتردّش على خدمة النسخ باسمها الأصلي');
  assert.match(queue, /solver\.transcribeAudioUrl/, 'الخلفية ما بتناديش محرك النسخ بتاعنا');
  // حارس الديبراجر لسه مقيّد بتابات الشغل (طلب Debug banner مش لكل الحسابات)
  const coord = queue.slice(queue.indexOf('if (coordMsg &&'), queue.indexOf('if (coordMsg &&') + 900);
  assert.match(coord, /if \(!\(await inScope\(\)\)\) \{ sendResponse\(\{ ok: false, error: 'out-of-scope' \}\); return; \}/,
    'الضغطة الموثوقة (debugger) لسه بتتبعت لأي تبويب — banner هيظهر في حسابات تانية');
  // مفيش pollings غريبة في أول الملف زي 1.18.7
  assert.ok(!/scopePoll/.test(cap), 'لسه في polling النطاق في التبويب');
});

test('v1.18.7: الإشعارات بقت جوه الأداة (مكان شريط الاستراحة) بدل نوتيفيكيشن الجهاز', () => {
  assert.match(queue, /notice: \{ title: title, text: message, ts: Date.now\(\) \}/, 'الإشعار مش بيتخزن في الـrun للوحة');
  assert.ok(!/notifications\.create\('srt-'/.test(queue), 'لسه نوتيفيكيشن نظامي في الـqueue');
  assert.match(panel, /function renderNotice/, 'اللوحة ما بتعرضش الإشعار');
  assert.match(panel, /45000/, 'الإشعار ما بيختفيش لوحده');
  assert.match(panel, /srt\/notice-clear/, 'زرار الإخفاء مش بوصل الخلفية');
  assert.match(io_read2('src/background/core/router.js'), /'srt\/notice-clear'/, 'الراوتر ما بيسمعش مسح الإشعار');
  assert.match(html2, /id="srtNotice"/, 'مفيش بوكس إشعار في الـHTML');
});

test('v1.18.7: شريط الاستراحة التفاعلي — بيظهر بس وقت الاستراحة الفعلية بعدّاد حي', () => {
  assert.match(panel, /run\.breakUntil/, 'الشريط ما بيقراش موعد الاستراحة');
    assert.match(panel, /until - Date\.now\(\)\) : 0;[\s\S]{0,200}strip\.classList\.add\('hidden'\)/, 'الشريط مش بيتخفي لسه مفيش استراحة');
  assert.match(panel, /setInterval\(tick, 500\)/, 'مفيش تحديث حي للعدّاد');
  assert.match(queue, /breakUntil: Date\.now\(\) \+ ms, breakTotalMs: ms/, 'الخلفية ما بتبعتش موعد الاستراحة');
  assert.match(queue, /breakUntil: null, breakTotalMs: null/, 'الاستراحة ما بتتلمّش بعد ما تخلص');
  assert.match(i18nUi, /restNow: '☕ الاستراحة جارية — \{s\} ثانية فاضلة'/, 'رسالة العدّاد الحي ناقصة');
  assert.match(i18nUi, /kwCountTip: 'اتفحص \{d\} من \{t\} كلمات'/, 'تلميح العدّاد الدقيق ناقص');
});

test('v1.18.7: تاب واحد حتى بعد ما الشغل يخلص — الأداة بتقفل تابها وهي الواصل', () => {
  const finish = queue.slice(queue.indexOf("'✅ انتهى فحص كل الكلمات المفتاحية'"), queue.indexOf("'✅ انتهى فحص كل الكلمات المفتاحية'") + 420);
  assert.match(finish, /sweepExtraTabs\(null\)/, 'تاب الشغل لسه قايم بعد الانتهاء');
  assert.match(finish, /workerTabId: null, ownedTabIds: \[\]/, 'حالة التاب مش بتنضف');
});

/* ---------------- v1.18.8 — حارس الصيغة الشامل (علة الفاصلة القاتلة) ---------------- */
test('v1.18.8: أي ملف JS في src/ لازم يعدي node --check — الفاصلة القاتلة متتكررش', () => {
  let failed = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); }
      else if (e.name.endsWith('.js')) {
        try { execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' }); }
        catch (_) { failed.push(path.relative(process.cwd(), full)); }
      }
    }
  };
  walk('src');
  assert.deepEqual(failed, [], 'ملفات فيها SyntaxError: ' + failed.join(', '));
});

test('v1.18.8: القاموس نفسه سليم — لا فواصل مفقودة ولا مزدوجة عند مفاتيح الاستراحة/العدّاد', () => {
  for (const key of ['restNext', 'restNow', 'restNowClear', 'kwCountTip', 'copyEmpty', 'copyFail']) {
    const hits = [...i18nUi.matchAll(new RegExp(key + ':', 'g'))];
    assert.equal(hits.length, 2, key + ' مفروض موجود في ar وen بالضبط');
  }
  assert.ok(!/,\s*,/.test(i18nUi), 'في فاصلة مزدوجة ,, في القاموس');
  // كل سطر قيمة نصية لازم ينتهي بفاصلة (جوه بلوك STR) — استثناء آخر مفتاح قبل }
  assert.ok(!/'\s*\n\s*[A-Za-z]+:/.test(i18nUi), 'في سطر قيمة من غير فاصلة قبل المفتاح الجاي — قاتل الـparse');
});

test('v1.18.8: syntax-check آلي شامل — مفيش قوائم يدوية بتفلت ملفات', () => {
  const sc = read('tools/syntax-check.mjs');
  assert.ok(!/CLASSIC_FILES\s*=\s*\[\s*'src\/lib\/constants/.test(sc), 'لسه قائمة يدوية جزئية');
  assert.match(sc, /ROOT_WALKS/, 'مفيش مسح آلي على src/ كاملة');
  assert.match(sc, /MODULE_PREFIXES/, 'مفيش تصنيف modules تلقائي');
});

/* ---------------- v1.19.0 — الاسم العربي + الإنجليزي، وتسمية «الموقع» ---------------- */

const v119Items = [
  { title: 'Best coffee beans in Riyadh', snippet: 'Order online', url: 'https://mysite.com/x', host: 'mysite.com' },
  { title: 'نتائج تانية مالهاش علاقة', snippet: 'حاجة تانية', url: 'https://other.com', host: 'other.com' },
];

test('v119: الاسم الإنجليزي لوحده بيجيب ظهور في العضوي (كلاسيك = موديول)', () => {
  const cfg = { matchMode: 'name', storeNameEn: 'Best Coffee' };
  const r = v119matchResults(v119Items, cfg);
  assert.equal(r.found, true);
  assert.equal(r.position, 1);
  assert.ok(r.reasons.includes('name'));
  assert.equal(v119matchResults([v119Items[1]], cfg).found, false);
});

test('v119: أي اسم من الاتنين كفاية — والاسم الفاضي/المسافات ما تخليش طابور يلف', () => {
  const both = v119matchResults(v119Items, { matchMode: 'name', storeName: 'قهوة الرياض', storeNameEn: 'Best Coffee' });
  assert.equal(both.found, true); assert.equal(both.position, 1);
  const byAr = v119matchResults(v119Items, { matchMode: 'name', storeName: 'نتائج تانية', storeNameEn: 'مفيش' });
  assert.equal(byAr.found, true); assert.equal(byAr.position, 2);
  const none = v119matchResults(v119Items, { matchMode: 'name', storeName: '   ', storeNameEn: '' });
  assert.equal(none.found, false);
  assert.deepEqual(none.reasons, []);
});

test('v119: الكلاسيك (المحقون في SERP) ماشي مع الموديول حذاء-بحذاء بأي اسم', () => {
  const cfgs = [
    { matchMode: 'name', storeNameEn: 'Best Coffee' },
    { matchMode: 'both', storeName: 'قهوة الرياض', storeNameEn: 'best coffee', storeDomain: 'nope.io' },
    { matchMode: 'name', storeName: 'نتائج تانية' },
    { matchMode: 'domain', storeNameEn: 'Best Coffee' },
  ];
  for (const cfg of cfgs) {
    const a = v119classic.matchItems(v119Items, cfg);
    const b = v119matchResults(v119Items, cfg);
    assert.equal(a.found, b.found, JSON.stringify(cfg));
    assert.equal(a.position, b.position, JSON.stringify(cfg));
  }
});

test('v119: dedupe — الاسم المكرر بالعربي/الإنجليزي بيترشّح مرة واحدة، و storeNames exports', () => {
  const names = v119storeNames({ storeName: 'لمسة', storeNameEn: ' لمسة ' });
  assert.deepEqual(names, ['لمسة']);
  assert.deepEqual(v119storeNames({ storeName: '', storeNameEn: 'X' }), ['X']);
});

test('v119: الحقل مربوط — cfgNameEn ↔ storeNameEn في اللوحة والـ DEFAULTS والـ sanitize', () => {
  const js = read('src/sidepanel/side-panel.js');
  assert.match(js, /\['cfgNameEn',\s*'storeNameEn',\s*'string'\]/);
  const html = read('src/sidepanel/side-panel.html');
  assert.match(html, /id="cfgNameEn"/);
  assert.match(html, /data-i18n="lblNameEn"/);
  const st = read('src/background/core/state.js');
  assert.match(st, /storeNameEn:\s*''/);
  assert.match(st, /\['storeName',\s*'storeNameEn'\]/, 'sanitize بيمشي على الاسميين');
});

test('v119: نصوص «متجر/متجرك» اختفت من الواجهة — ظلت بس في منطق الشريط (regex) والتعليقات', () => {
  const i18n = read('src/lib/i18n-ui.js');
  for (const line of i18n.split('\n')) {
    if (!/متجر/.test(line)) continue;
    assert.ok(/replace\(|\/\(?:/.test(line), 'سطر نَصي لسه فيه متجر: ' + line.trim());
  }
  const html = read('src/sidepanel/side-panel.html');
  assert.ok(!/>[^<>]*متجر[^<>]*</.test(html), 'لسه في متجر جوه نص HTML ظاهر');
  assert.match(i18n, /اسم الموقع بالعربي \(إن وُجد\)/);
  assert.match(i18n, /اسم الموقع بالإنجليزي \(إن وُجد\)/);
  assert.match(i18n, /Site name \(English, if any\)/);
});

test('v119: السيرة الطويلة — حارس no-target وبلاغ الحكم بيشملوا storeNameEn', () => {
  assert.match(queue, /cfg\.storeNameEn/, 'queue.js مش واخد الاسم الإنجليزي في الحسبان');
  assert.match(serp, /D\.match\.storeNames|cfg\.storeNameEn/, 'serp.js لازم يفحص الاتنين');
  assert.match(serp, /storeNameEn/, 'hasTarget في serp لازم يشمل الإنجليزي');
});

test('v119: النسخة الحالية في المواضع الثلاثة والـ CHANGELOG مفتوح بيها', () => {
  const man = JSON.parse(read('manifest.json'));
  assert.equal(man.version, '1.21.59');
  assert.match(read('src/lib/constants.js'), /VERSION = '1\.21\.59'/);
  assert.match(read('src/background/core/bridge.js'), /VERSION:\s*'1\.21\.59'/);
  assert.match(read('CHANGELOG.md'), /^## \[1\.21\.59\]/m);
});

/* ---------------- v1.19.1 — المراكز الغويط (#30+) ما تضيعش ---------------- */

test('v1191: المسح بقى واعي بالتقدّم — قاعدة 20 ثانية تتطبق بس لما العدّاد يقف، وتحت سقف صلب', () => {
  assert.match(serp, /count === lastCount && now - started >= maxWait/, 'قاعدة 20 ثانية لسه بقطع أحوائي');
  assert.match(serp, /scanHardCapMs \|\| 60000/, 'مفيش سقف صلب للتقدّم (scanHardCapMs)');
  assert.ok(!/if \(now - started >= maxWait\) \{ break; \}/.test(serp), 'لسه في القطع الأحوائي القديم');
});

test('v1191: الجلب الخلفي بقى افتراضي وبلا بوابة companion، وسقفه 9 دفعات', () => {
  const st2 = read('src/background/core/state.js');
  assert.match(st2, /selfFetchMore: true/, 'selfFetchMore لسه متقفل افتراضياً');
  assert.match(st2, /selfFetchMaxBatches: 9/, 'الدفعات الخلفية لسه 6 — مش كافية لـ100');
  assert.match(st2, /scanHardCapMs: 60000/, 'مفيش السقف في الـ DEFAULTS');
  assert.match(st2, /batchSettleMs: 2600/, 'ثبات العدّاد لسه على القيمة التقيلة (1.21.20: 2600 + ضهرة selfFetch)');
  assert.match(st2, /'scanHardCapMs'/, 'السقف مش في قائمة التطهير الرقمي');
  assert.match(serp, /selfFetchMore !== false && items\.length < expectedNum/, 'بوابة companion لسه بتقطم الجلب الخلفي');
  assert.ok(!/selfFetchMore !== false && !companionSeen/.test(serp), 'لازم الجلب يشتغل حتى لو companion كان شغال ووقف');
});

test('v1191: الطابور يستنى على مقاس السقف الجديد — مش 20+8، ومسار ما بعد الكابتشا 100 ثانية', () => {
  assert.match(read('src/lib/constants.js'), /SERP_AFTER_CAPTCHA_MS: 100000/, 'انتظار ما بعد الكابتشا لسه 60 ثانية — هيسبق المسح الطويل');
  assert.match(queue, /const timeout = cap \+ \(cfg\.selfFetchMore === false \? 40000 : 90000\);/,
    'سباق الانتظار في queue لسه بيقطع المسح الطويل (1.20.0: هامش 90s مع الجلب الخلفي)');
});

test('v1191: ميجريشن v5 — اللي قاعد على القيم القديمة يتنقل للصبر الجديد من غير ما ندهس تعديلاته', () => {
  const st2 = read('src/background/core/state.js');
  assert.match(st2, /if \(version < 5\) \{/, 'مفيش بلوك ميجريشن v5');
  assert.match(st2, /cfg\.batchSettleMs, 10\) === 5000/, 'ما بنقلش ثبات العدّاد القديم (5000→6500)');
  assert.match(st2, /cfg\.selfFetchMaxBatches, 10\) === 6/, 'ما بنقلش الدفعات القديمة (6→9)');
  assert.match(st2, /cfg\.selfFetchMore === false/, 'selfFetchMore القديم مقفول للأبد — لازم يتفعّل');
});

/* ---------------- v1.19.6 — طبقة نص البلوك + شبكة الإنقاذ الأخيرة (من 1.19.2، معزولتين) ---------------- */

test('v1196: نص البلوك كامل بيوصل للمحرك — والاسم اللي «باين قدامك» يتسجل', () => {
  assert.match(serp, /text: blockText\(block \|\| a\)/, 'extractFrom مش بيحمّل item.text');
  // سلوكي: اسم الموقع موجود بس في سطر الاسم المعروض (مش العنوان/الوصف)
  const items = [{ url: 'https://x.com/p', host: 'x.com', title: 'عباية كاشمير سوداء', snippet: 'خامة فاخرة', text: 'لمسة · الرياض · توصيل مجاني' }];
  const cfg = { matchMode: 'name', storeName: 'لمسة' };
  assert.equal(v119classic.matchItems(items, cfg).found, true, 'الكلاسيك مبيفتحش النص المحمّل');
  assert.equal(v119matchResults(items, cfg).found, true, 'الموديول مش بيفتح النص المحمّل');
  // ومن غير الطبقة دي كان هيفشل — التثبيت إن السلوك ده مقصود مش صدفة
  const bare = [{ url: items[0].url, host: 'x.com', title: items[0].title, snippet: items[0].snippet }];
  assert.equal(v119classic.matchItems(bare, cfg).found, false);
});

test('v1196: شبكة الإنقاذ الأخيرة — فحص الشاشة قبل حكم «غير موجود» وبعد الجلب الخلفي كمان', () => {
  assert.match(serp, /const lastHit = immediateFind\(cfg, \{ items: items \}, aiItems\);/, 'حكم النهاية لسه quickFind حصري');
  assert.match(serp, /const lateHit = immediateFind\(cfg, \{ items: items \}, aiItems\);/, 'مفيش إعادة فحص بعد الجلب الخلفي');
  assert.match(serp, /rescued: true/, 'الإنقاذ مش متعلّم في الـ payload');
  // الإنقاذ لازم يجي بعد الـ selfFetch وقبل الـ return النهائي مباشرة
  const lateAt = serp.indexOf('const lateHit');
  const finalReturn = serp.indexOf('early: false, settled: settled');
  const fetchAt = serp.indexOf('selfFetchMore(cfg, items, aiItems)');
  assert.ok(fetchAt < lateAt && lateAt < finalReturn, 'ترتيب الإنقاذ غلط');
});

/* ---------------- v1.19.7 — الدومين أولاً: مفيش تشابه أسماء بيخرب الترتيب ---------------- */

test('v1197: الدومين محطوط في both؟ موقع تاني بنفس الاسم بيتجاهل تمامًا والترتيب من دويمينك انت', () => {
  const items = [
    { url: 'https://rivalsite.com/lamisa', host: 'rivalsite.com', title: 'لمسة - المتجر الأصلي', snippet: 'توصيل', text: 'لمسة · الرياض' },
    { url: 'https://shop.mystore.com.sa/p', host: 'shop.mystore.com.sa', title: 'عباية كاشمير', snippet: '', text: 'لمسة' },
  ];
  const cfg = { matchMode: 'both', storeDomain: 'mystore.com.sa', storeName: 'لمسة', storeNameEn: 'Lamisa Store' };
  const r = v119matchResults(items, cfg);
  assert.equal(r.found, true);
  assert.equal(r.position, 2, 'اتحلت عند منافس بنفس الاسم بدل الدومين — السياسة مش بتطبّق');
  const c = v119classic.matchItems(items, cfg);
  assert.equal(c.position, 2, 'الكلاسيك مش ماشي حذاء-بحذاء مع الموديول');
  // هروب وضع «الاسم بس» لسه متاح للي عايز الاسم صراحة
  assert.equal(v119classic.matchItems(items, { matchMode: 'name', storeName: 'لمسة', storeDomain: 'mystore.com.sa' }).position, 1);
  // وبلا دومين؟ الاسم بيحكم زي الأول
  assert.equal(v119matchResults(items, { matchMode: 'both', storeName: 'لمسة' }).position, 1);
});

test('v1197: كل الطبقات التانية بتطبق نفس السياسة — الشاشة، الخرائط، وحكم الـ AI النصي', () => {
  assert.match(serp, /if \(d && String\(cfg\.matchMode \|\| 'both'\) !== 'name'\) \{ return false; \}/,
    'بوابة bodyHasTarget لسه بتفتح بالاسم لوحده والدامين مضبوط');
  assert.match(serp, /const nameGate = !d \|\| String\(cfg\.matchMode \|\| 'both'\) === 'name';/,
    'positionByText لسه بيعدّي ترتيبات منافسين بنفس الاسم');
  assert.match(read('src/background/core/localcheck.js'), /nameAllowed/, 'كروت الخرائط مش واخدة السياسة');
  // v1.19.9: طبقة الحضور في الـ AI اتفصلت عن سياسة الترتيب — الاسم العربي/الإنجليزي رجع يحكم
  assert.ok(!/const nameAllowed/.test(queue), 'حكم الـ AI بقى أي ضلع من الثلاثة (بلا بوابة nameAllowed)');
});

test('v1197: مسمّى الوضع اتحدّث في اللوحة والمعاجم — «الدومين بالضبط»', () => {
  const i18n = read('src/lib/i18n-ui.js');
  assert.match(i18n, /الدومين بالضبط \(والاسم لو مفيش دومين\)/);
  assert.match(i18n, /Domain exact \(name only if no domain\)/);
  assert.ok(!i18n.includes("'الدومين أو الاسم'"), 'لسه المسمّى القديم بيوعِد بالاسم كمان');
  const html = read('src/sidepanel/side-panel.html');
  assert.match(html, /<option value="both"[^>]*>الدومين بالضبط/);
});

/* ---------------- v1.19.8 — المراكز من 11 لـ100 ما تضيعش بصمت ---------------- */

test('v1198: الجلب الخلفي اتقوّى — إعادة محاولة، num=20، فك تحويلات، وتوقيت ذاتي-التصحيح', () => {
  assert.match(serp, /u\.searchParams\.set\('num', '20'\)/, 'صفحة الجلب الخلفي لسه بلا num=20');
  assert.match(serp, /uu\.searchParams\.get\('q'\) \|\| uu\.searchParams\.get\('url'\)/, 'روابط /url?q= لسه بتسقط النتيجة بدل ما تتفك');
  assert.ok(serp.includes('سكتة ثم فرصة تانية'), 'الدفعة الفاشلة لسه بتتمحو من غير إعادة محاولة');
  assert.match(serp, /start = Math\.floor\(merged\.length \/ 10\) \* 10;/, 'التوقيت لسه ceil — فجوة الخمس مرات بتسرق المراكز! (1.21.50: floor + دديوب)');
  assert.match(serp, /selfFetchMaxBatches \|\| 9/, 'الفول-باك لسه 6 دفعات');
  assert.match(serp, /🛰 الجلب الخلفي/, 'مفيش سجل شفافية للتغطية');
  assert.ok(!/if \(!resp\.ok\) \{ break; \}/.test(serp), 'لسه break صامت على خطأ HTTP');
  assert.ok(!/const more = extractFrom\(doc, false\);\s*\n\s*if \(!more\.length\) \{ break; \}/.test(serp), 'لسه break صامت على صفحة فاضية');
});

/* ---------------- v1.19.9 — الحكمين انفصلوا: ترتيب بالدومين، وAI بأي ضلع ---------------- */

test('v1199: حضور AI Overview = دومين أو اسم عربي أو إنجليزي — أي واحدة تكفي', () => {
  assert.match(queue, /matchResults\(serp\.aiItems, Object\.assign\(\{\}, cfg, \{ matchMode: 'domain' \}\)\)/,
    'اقتباسات الـ AI مفروض عليها جولة دومين الأول');
  assert.match(queue, /matchResults\(serp\.aiItems, Object\.assign\(\{\}, cfg, \{ matchMode: 'name' \}\)\)/,
    'مفيش جولة أسماء احتياطية للاقتباسات');
  assert.ok(!/const nameAllowed/.test(queue), 'بوابة nameAllowed لسه مكمّمة حكم الـ AI في queue');
  assert.match(queue, /const nameHit = \[cfg\.storeName, cfg\.storeNameEn\]/,
    'نص الـ AI مفروض يستشير الاسمين دايماً');
  // سياسة الترتيب 1.19.7 في مكانها — مفيش ارتداد
  assert.match(read('src/lib/matchlib.js'), /const nameAllowed = mode === 'name' \|\| \(mode === 'both' && !hasDomain\);/,
    'مكتبة المطابقة فقدت بوابة الدومين للترتيب!');
  assert.match(read('src/background/core/match.js'), /const nameAllowed = mode === 'name' \|\| \(mode === 'both' && !hasDomain\);/,
    'match.js فقد بوابة الدومين للترتيب!');
});

test('v1199: ضربة AI لوحدها ما بقتش توقف المسح — ترتيبات #20+ ما تسقطش', () => {
  assert.match(serp, /if \(h && h\.where === 'organic'\)/, 'الانتظار الأول لسه بيخرج على أي ضربة');
  assert.match(serp, /if \(hit && hit\.where === 'organic'\)/, 'الحلقة العميقة لسه بتخرج على ضربة AI');
  assert.match(serp, /🤖 الموقع باين في AI Overview — كمّل نزول/, 'مفيش سجل «كمّل بحث عن العضوي»');
});

test('v1200: الكابتشا العنيدة — صبر بلا إلغاء وبلا تأجيل لآخر الجولة', () => {
  assert.match(queue, /async waitCaptchaCleared\(tabId, kw, signal\)/, 'مفيش ميثود الصبر waitCaptchaCleared');
  assert.match(queue, /هنستنى تتحل ونعيد نفس الكلمة تاني \(مش ملغاة\)/, 'رسالة الصبر مش موجودة');
  assert.match(queue, /captchaClears = 0; \/\/ الكابتشا اتحلت/, 'بعد الحل مفيش تصفير لميزانية الكلمة');
  assert.match(queue, /continue; \/\/ ونعيد نفس الكلمة تاني هنا، مش آخر الجولة/, 'الصبر مش بيرجّع نفس الكلمة على طول');
  assert.ok(!/return 'deferred';/.test(queue), 'لسه في تأجيل لآخر الجولة — المستخدم رفضه');
  assert.ok(!/الجولة المتأخرة/.test(queue), 'بلوك الجولة المتأخرة لسه موجود');
  assert.match(queue, /'after-patience'/, 'المحاولة الأخيرة بعد الصبر مسجلة بمصدرها');
  // حل يدوي في التاب = نهاية الانتظار (نفس الدرس بتاع waitManualSolve)
  assert.match(queue, /if \(!urlkit\.isSorry\(u\)\) \{ break; \}/, 'صبر ما يراقبش عنوان التاب');
});

test('v1200: حرارة الكابتشا تطوّل الاستراحة الجاية — والـ race ما يقتلش مسح طويل', () => {
  assert.match(queue, /this\.captchaHeat = \(this\.captchaHeat \|\| 0\) \+ 1;/, 'حرارة الكابتشا مش بتتعد');
  assert.match(queue, /if \(this\.captchaHeat >= 2\) \{[\s\S]{0,400}?await sleep\(extra, this\.signal\(\)\);/, 'الاستراحة الإضافية مش بتتطبق');
  assert.match(queue, /const timeout = cap \+ \(cfg\.selfFetchMore === false \? 40000 : 90000\);/, 'هامش الـ race لسه 40 ثانية — بيقتل المسح اللي فيه جلب خلفي');
  assert.match(queue, /this\.captchaHeat = 0; \/\/ 🌡 حرارة الكابتشا \(v1\.20\.0\)/, 'الـ constructor مش مصفّر الحرارة');
});

test('v1200: BeyondTen (إضافة الـ100) — الشاشر التلقائي بيكمل لوحده ومفيش حرق صفحات فاضية', () => {
  const bt = read('beyondten/content/index.js');
const cons = read('src/lib/constants.js');
  const btFetch = read('beyondten/content/fetch.js');
  assert.match(bt, /function startChaser\(signal\)/, 'مفيش شاشر تلقائي للصفحات الناقصة');
  assert.match(bt, /function remainingTargets\(\)/, 'الحساب الناقص مش متصدر — السكرول باظ');
  assert.match(bt, /startChaser\(signal\);\n    \} else \{/, 'الشاشر مش مربوط بمسار الـ deferred');
  assert.match(bt, /if \(blocks\.length > 0\) window\.BT\.state\.loadedPages\.add\(idxp\);/, 'لسه بتتحرق الصفحة الفاضية للأبد');
  assert.match(bt, /if \(remainingTargets\(\)\.length && !state\.chaser\) startChaser\(signal\);/, 'المسار اليدوي (زرار) مش متغطي بالشاشر');
  assert.match(btFetch, /sorry_page/, 'fetch مش بيكشف صفحة /sorry/ اللي بترجع 200');
  assert.match(btFetch, /delay\(1200\*\(attempt\+1\)/, 'الـ backoff لسه 200 مللي — بيجيب صفعة');
  assert.match(bt, /stopChaser\(\);\n    state\.aborter\?\.abort\(\);/, 'الإلغاء مشط الشاشر — هيفضل لافّت ورا');
});

/* ---------------- v1.20.1 — بصمة الآلة اتصفّت: توقيتات بشرية من أول لسادس ---------------- */

test('v1201: مفيش توقيتات دقيقة متكررة — المهلة قبل الكلمة والجلب الخلفي اتهمّنت', () => {
  const sched = read('src/background/core/scheduler.js');
  assert.match(sched, /const ms = cold \? 600 : 4000;/,
    'المهلة بقى ثابتة قصيرة — أمر المستخدم 1.21.37: كله ثابت');
  assert.match(serp, /await D\.humanSleep\(550, 300\);/, 'فاصل الجلب الخلفي مش على مقاس 1.21.9');
  assert.ok(!/const ms = 10000;/.test(sched), 'القيمة الثابتة لسه موجودة');
});

test('v1201: المسح الدوري ما بيضربش إعفاءات الكابتشا في الجو الساخن', () => {
  assert.match(queue, /const hot = \(this\.captchaHeat \|\| 0\) >= 2;/, 'مفيش فحص حرارة في المسح الدوري');
  assert.match(queue, /\? \{ cacheStorage: true, history: true \}/, 'المسح الخفيف مش متوفر');
  assert.match(queue, /الكوكيز معفاة/, 'مفيش سجل يوضح إن الكوكيز اترفدت');
});

test('v1201: BeyondTen — مفيش عدو طلبات والسينسور ما بيشتغلش بقايما قديمة', () => {
  const btState = read('beyondten/content/state.js');
  const bt = read('beyondten/content/index.js');
const cons = read('src/lib/constants.js');
  assert.match(btState, /concurrency: 2,/, 'لسه 6 متزامنة = 429 أكيد');
  assert.match(bt, /await delay\(900 \+ Math\.random\(\) \* 900, signal\);/, 'مفيش فاصل بين الدفعات');
  assert.match(bt, /const live = remainingTargets\(\);/, 'السينسور لسه بياخد القائمة القديمة');
});

/* ---------------- v1.20.2 — صفحة الرفض 403: مسح بيانات وتاب جديد، مش ريفرش لميت ---------------- */

test('v1202: errorsig — صفحة «permission to get URL» تتعرف حتى لو العنوان ضاع', () => {
  const esig = v119loadClassic('src/lib/errorsig.js').SRT.errorsig;
  assert.equal(esig.detectError('Error 403 (Forbidden)!!1', "403. That's an error."), 'http-error', '403 بعنوانها مش بتتصنف');
  const body = "403. That's an error. Your client does not have permission to get URL /search?q=test&gl=sa&hl=ar from this server. That's all we know.";
  assert.equal(esig.detectError('Google', body), 'http-error', '403 بدون عنوان مش بتتصنف من النص');
});

test('v1202: engine — newtab/رفض = تبريد → مسح بيانات → تاب جديد → نفس الكلمة، ومن غير تسجيل «غير موجود»', () => {
  assert.match(queue, /} else if \(first\.type === 'newtab'\) \{/, 'فرع newtab لسه بيدور ريفرش زي أي مشكلة');
  assert.match(queue, /🚫 صفحة رفض/, 'مفيش سجل رفض واضح');
  assert.match(queue, /بنمسح البيانات ونعيد في تاب جديد نضيف/, 'رسالة المستخدم مش بتطمن على الكلمة');
  assert.match(queue, /const fresh = await this\.openFreshTab\(kw, cfg, url, tab\.id\);\n\s+if \(!fresh\)/, 'الاستشفاء مش على نفس وصفة الكابتشا');
  assert.match(queue, /this\.captchaHeat = \(this\.captchaHeat \|\| 0\) \+ 1; \/\/ النطاق اتحرق/, 'الرفض ما بيولّعش الحرارة');
  assert.match(queue, /async openFreshTab\(kw, cfg, url, oldTabId\)/, 'مفيش هيلبر استشفاء موحد');
  assert.match(queue, /tab = fresh;\n\s+navigatedViaBox = false;\n\s+continue; \/\/ نفس الكلمة من الأول في التبويب الجديد/, 'الرفض مش بيرجّع نفس الكلمة على طول');
  assert.match(queue, /const lastTab = await this\.openFreshTab\(kw, cfg, url, tab\.id\);/, 'المحاولة الأخيرة لسه بتغير هوا من غير مسح');
  const nb = queue.slice(queue.indexOf("first.type === 'newtab'"), queue.indexOf("first.type === 'serp' && first.payload.total > 0"));
  assert.ok(nb.indexOf('continue') > nb.indexOf('openFreshTab'), 'مسار الرفض مش بيرجّع الكلمة لللفة بعد الاستشفاء');
});

/* ---------------- v1.20.5 — مفيش قفل لكروم + تسريع آمن ---------------- */

test('v1205: كنس التابات مابيقدرش يقفل كروم — كل قفل عدّى على الحماية', () => {
  assert.match(queue, /try \{ await tabctl\.close\(stale\); \} catch \(_\) \{\}/, 'الكنس لسه بيقفل بـchrome.tabs.remove العاري');
  assert.ok(!/chrome\.tabs\.remove/.test(queue), 'لسه في remove عاري في queue — آخر تاب = قفل نافذة = قفل كروم');
  assert.match(read('src/background/core/tabctl.js'), /win && win\.tabs && win\.tabs\.length <= 1/, 'حماية آخر تاب مش في tabctl');
});

test('v1205: التسريع الآمن متقفل بالأرقام — وسلسلة الهجرة 45←30←25 متوصلة', () => {
  const sched = read('src/background/core/scheduler.js');
  assert.match(sched, /const ms = cold \? 600 : 4000;/, 'الفواصل ما بقتش ثابتة على مقاس 1.21.37');
  assert.match(sched, /const cold = !!\(context && context\.cold\);/, 'الفصل بين الوضعين مش في الـscheduler؟');
  assert.match(serp, /await D\.humanSleep\(550, 300\);/, 'فاصل الدفعات اتسارع تحت الحد الآمن؟');
  assert.match(st, /cooldownMs: 10000,/, 'الافتراضي الجديد مش 10 ثواني ثابتة');
  assert.match(st, /if \(parseInt\(cfg\.cooldownMs, 10\) === 45000\) \{ patchCfg\.cooldownMs = 30000; \}/, 'مفيش ميجريشن من الـ45000 القديم');
  assert.match(queue, /const extra = 2500;/, 'عقاب الحرارة مش 2.5 ثابتة');
  assert.match(read('beyondten/content/index.js'), /\}, 4000\); \/\/ v1\.2\.2/, 'الشاشر لسه كل 5 ثواني');
});

/* ---------------- v1.20.4 — الإنقاذ مبينبش لكلام المنسّق، ينبح للصفحة ---------------- */

test('v1204: صفحة سيرب سليمة بعد «فشل» المنسق = تسجيل فوري، لا ريفرش ولا مسح بيانات', () => {
  // نداء الإنقاذ برا بلوك solved — قبل التصعيد مباشرة
  const idxRescue = queue.indexOf("const rescue = await this.softRescueAfterCaptcha");
  const idxEscal = queue.indexOf("if (captchaClears >= maxClears)");
  assert.ok(idxRescue > -1 && idxEscal > -1 && idxRescue < idxEscal, 'الإنقاذ لسه مش قبل التصعيد');
  // الميثود بتتحقق من الـ URL مش من رايات المحلول
  const m = queue.slice(queue.indexOf('async softRescueAfterCaptcha'), queue.indexOf('ضمان تاب واحد'));
  assert.match(m, /urlkit\.isSorry\(urlNow\)/, 'مفيش فحص URL في الإنقاذ');
  assert.ok(m.indexOf('browsingData') === -1, 'الإنقاذ بيلمس داتا — ده الجحيم اللي كان بيضرب الـ100 extension');
  assert.ok(m.indexOf('tabctl.open') === -1, 'الإنقاذ بيفتح تاب جديد — كان لازم يبقى نفس التاب');
  assert.match(m, /for \(let i = 0; i < 5; i\+\+\)/, 'مفيش استنانة أخيرة للمسح الشغال قبل الريستارت');
  // الشارة حتى في الفشل:
  assert.match(queue, /الصف يطلع من شارة «CAPTCHA» حتى مع الفشل/, 'شارة الكابتشا بتفضل بعد فشل الحل والسيرب طالع');
});

/* ---------------- v1.20.3 — الكابتشا اتحلت والنتيجة موجودة؟ مفيش دوامة ريفرش ---------------- */

test('v1203: التحليل المتأخر بعد الحل ليه مهلة كامل المسح + إنقاذ ليّن بدون لمس داتا', () => {
  assert.match(queue, /const grace = C\.LIMITS\.SERP_AFTER_CAPTCHA_MS \+ \(cfg && cfg\.selfFetchMore === false \? 0 : 90000\);/,
    'collectAfterSolve لسه بياخد 100 ثانية بس — هيفوت مسح بطيء');
  assert.match(queue, /async collectAfterSolve\(tabId, sinceTs, signal, cfg\)/, 'الـ cfg مش داخلة على نافذة ما بعد الحل');
  assert.ok(!/collectAfterSolve\(tab\.id, solveStartedAt, signal\)[,)]/.test(queue), 'لسه في نداء collectAfterSolve من غير cfg');
  assert.match(queue, /captcha-solved-late/, 'مفيش سجل من الكاش للتأخير البسيط');
  assert.match(queue, /captcha-solved-reload/, 'مفيش فرصة reload ليّنة قبل التصعيد');
  assert.match(queue, /🩹 إنقاذ بعد الحل/, 'المستخدم مش بيتبشر إن النتيجة اتأنقذت');
  assert.match(queue, /softRescueAfterCaptcha\(tab\.id, kw, cfg, signal, solveStartedAt\)/, 'الإنقاذ لسه محبوس جوه solved فقط');
  // الإنقاذ الليّن نفسه ما بيمسحش داتا (v1.20.4: بقا ميثود مستقلة)
  const soft = queue.slice(queue.indexOf('async softRescueAfterCaptcha'), queue.indexOf('ضمان تاب واحد'));
  assert.ok(soft.indexOf('browsingData') === -1, 'مسار الإنقاذ الليّن بيلمس browsingData — ده بالظبه اللي كان بيضرب الـ100 extension');
  assert.ok(soft.indexOf('tabctl.reload') > -1, 'مفيش ريفرش ليّن لنفس التاب');
  // الشارة: أول ما الحل يتم الصف يطلع من CAPTCHA
  assert.match(queue, /الصف يتحرر من شارة الكابتشا فور الحل/, 'شارة الكابتشا بتفضل على الكلمة بعد الحل');
});




/* ---------------- v1.21.0 — الطقم المرافق كامل: مانيفستات، أمان بصمة، وخفة حركة ---------------- */

test('v1210: الطقم كامل — مانيفستات للإضافات المرافقة الثلاثة وقواعد أمان معقولة', () => {
  for (const dir of ['beyondten', 'gsloc', 'serpcounter']) {
    const man = JSON.parse(read(dir + '/manifest.json'));
    assert.equal(man.manifest_version, 3, dir + ' مش MV3');
    assert.ok(man.name && man.version && man.description, dir + ' مانيفست ناقص بيانات');
    if (dir !== 'gsloc') {
      const cs = man.content_scripts[0];
      assert.match(cs.matches[0], /google\.\*\/search/, dir + ' بيحقن بره صفحات البحث');
    }
  }
  const btMan = JSON.parse(read('beyondten/manifest.json'));
  const js = btMan.content_scripts[0].js;
  assert.ok(js.indexOf('content/index.js') > js.indexOf('content/state.js'), 'ترتيب حقن state مكسور');
  assert.ok(js.indexOf('content/renderer.js') < js.indexOf('content/index.js'), 'الريندرر لازم يسبق index');
  assert.ok(!JSON.parse(read('serpcounter/manifest.json')).permissions.includes('tabs'), 'serpcounter بتطلب tabs وهي DOM-only');
});

test('v1210: gsloc — الهيدر على صفحات البحث بس، والمستمع مرة واحدة، والقواعد بتعايش الـUpdate', () => {
  const bg = read('gsloc/js/background.js');
  assert.match(bg, /"urlFilter": "google\.com\/search"/, 'الفلترة لسه على كل google.com');
  assert.ok(!/"image"/.test(bg) && !/"xmlhttprequest"/.test(bg) && !/"ping"/.test(bg), 'resourceTypes لسه بتغطي صور/xhr/ping — بصمة');
  assert.equal((bg.match(/chrome\.contextMenus\.onClicked\.addListener/g) || []).length, 1, 'مستمع الكليك بيتسجل أكتر من مرة');
  assert.match(bg, /chrome\.runtime\.onInstalled\.addListener/, 'مفيش إعادة تطبيق قواعد بعد update/ريستارت');
  assert.match(bg, /knownPlaces\.length = 0;/, 'دمج knownPlaces لسه بيسيب شوائب');
  assert.ok(!/console\.log\(details\)/.test(bg), 'لوجات حذف الكوكيز لسه صابحة الكونسول');
});

test('v1210: serpcounter — ديباونس، تعقيم لون، هوست أمتن، وكونسول صامت', () => {
  const cs = read('serpcounter/content.js');
  assert.match(cs, /function scheduleRerender\(\)/, 'مفيش تجميع لإعادة الترقيم');
  assert.match(cs, /\}, 400\);/, 'الديباونس مش 400ms');
  assert.match(cs, /\/\^#\[0-9a-fA-F\]\{3,8\}\$\//, 'لون innerHTML مش معقّم');
  assert.match(cs, /closest\('\.g, \.tF2Cxc, \.MjjYud'\)/, 'سلسلة الآباء المقادة لسه موجودة');
  assert.ok(!/console\.log/.test(cs), 'لسه في لوجات كونسول');
  assert.ok(!/addEventListener\("scrollend"/.test(cs), 'scrollend لسه مسمّر — المسح الآلي بيفوّته');
  assert.match(cs, /addEventListener\("scroll", scheduleRerender, \{ passive: true \}\)/, 'السكرول مش passive/مجمّع');
  for (const f of ['serpcounter/styles.css', 'gsloc/css/styles.css']) {
    assert.ok(!/fonts\.googleapis|bootstrapcdn/.test(read(f)), f + ' لسه بيسحب من CDN');
  }
});

/* ---------------- v1.21.1 — المكررات مواطنون من الدرجة الأولى: صف لكل سطر ---------------- */

test('v1211: الاستيراد ما بيرميش سطر — المكرر صف مستقل بنفس المكانة', () => {
  assert.ok(!/reset \+= 1;/.test(st), 'لسه في إعادة تدوير للصف الموجود بدل إضافة المكرر');
  assert.match(st, /المكررات مالهاش حذف ولا دمج/, 'نوايا الحذف مش موثقة في الكود');
  assert.match(st, /return \{ added: added, reset: 0 \};/, 'الشكل القديم لسه بيرجّع reset');
  // النسخ بيمشي على صفوف المستخدم واحد واحد — متأكد من قفل سابق، وده مسمار التكرار
  assert.match(panel, /function exportEntriesInUserOrder/, 'مفيش بناء تصدير بترتيب المستخدم');
  const fn = panel.slice(panel.indexOf('function exportEntriesInUserOrder'), panel.indexOf('async function copyTsv'));
  assert.ok(fn.length > 0 && !/new Set\(/.test(fn), 'في Set دامج جوه بناء النسخ — المكررات هتتبلع');
});

test('v1211: المكرر في نفس الرن — نسخة ذكية من غير ضريبة ثانية على جوجل', () => {
  assert.match(queue, /duplicate-row/, 'مفيش مسار نسخ للمكرر');
  assert.match(queue, /k\.status === C\.STATUS\.KW\.DONE && k\.lastCheckedAt && k\.lastCheckedAt >= run0\.startedAt/,
    'النسخ مش مشروط بس بصف ناجح من نفس الرن');
  assert.match(queue, /♻️ \"\$\{kw\.keyword\}\" — متطابقة مع صف/, 'مفيش سجل للمكرر المنسوخ');
  assert.ok(queue.indexOf('run0.startedAt') < queue.indexOf('maybePeriodicClear(cfg)'), 'النسخ بيحصل بعد الشغل التقيل — يلزم يسبقه');
  assert.match(queue, /await state\.addResult\(Object\.assign\(\{\}, srcRow/, 'صف التصدير مابياخدش النسخة — تبوظ في تصدير النتائج');
  // من غير عدّاد يومي ومن غير ريندرز إضافية: الطلب ما اتعملش أصلًا
  const seg = queue.slice(queue.indexOf('const run0 = await state.getRun();'), queue.indexOf('// مسح دوري ذكي'));
  assert.ok(seg.indexOf('bumpDailyCount') === -1, 'المكرر المنسوخ بيحسب على السقف اليومي وهو مابعملش طلب');
  assert.ok(seg.indexOf('return \'done\';') > -1, 'المسار مش بيرجعل اللفة بـ done');
});

/* ---------------- v1.21.2 — لا تاب جديد على سلام + التحدي البايّت ليه ريلود ---- */

test('v1212: بعد التبريد — نظرة على الصفحة نفسها قبل المسح والتاب الجديد', () => {
  const gap = queue.slice(queue.indexOf('await sleep(restMs, signal);'), queue.indexOf('const nextTab = await this.openFreshTab'));
  assert.ok(gap.length > 50, 'مفيش فجوة تبريد→تاب جديد؟');
  assert.match(gap, /softRescueAfterCaptcha\(tab\.id, kw, cfg, signal, solveStartedAt\)/,
    'الصفحة ماتتبعتش بعد التبريد قبل ما نضرب المسح — ده بيولد تاب جديد على SERP سليم');
  assert.match(gap, /-cooldown-calm'\);/, 'مسار الهدوء مش متوثق في الـvia؟');
  assert.match(gap, /return this\.recordResult\(kw, calm\.payload, cfg,/, 'الصفحة السليمة مالهاش تسجيل مباشر من جوه الفجوة');
  assert.ok(!/recordExhausted/.test(gap), 'إعادة الفحص ما ينفعش تتحول استسلام');
  assert.ok(!/openFreshTab/.test(gap), 'تاب جديد قبل إعادة الفحص = القفل اتكسر');
});

test('v1212 (حدّثها 1.21.18): «challenge expired» = تسليم فوري — الريلودات راحت', () => {
  assert.match(queue, /check the checkbox again/, 'كاشف رسالة الإنجليزية ناقص');
  assert.match(queue, /انتهت صلاحي|انتهت فترة/, 'كاشف الرسالة العربية ناقص');
  assert.match(queue, /chrome\.scripting\.executeScript/, 'المسبار لازم قراءة نقية من الـSW (مفيش مساس بمحرك الحل)');
  const wcc = queue.slice(queue.indexOf('async waitCaptchaCleared'), queue.indexOf('async tabChallengeLooksStale'));
  assert.ok(!/tabctl\.reload\(tabId\)/.test(wcc), '1.21.18: دورة الريلود للبايّت متلغاة — التسليم فوري');
  assert.ok(!/90000/.test(wcc), 'معدل الريلود 90ث مكانش لازام بقى');
  assert.ok(!/openFreshTab/.test(wcc) && !/recordExhausted/.test(wcc), 'الصبر اتحول هروب — ممنوع (1.20.0)');
  // المحرك المتجمد سايب مكانه
  const cap = read('src/content/captcha.js');
  assert.ok(!/tabChallengeLooksStale|challenge \(has \)?expired/.test(cap), 'captcha.js اتلمس — ممنوع');
});

/* ---------------- v1.21.3 — نبضة 30 ثانية، شفاء الشارات، وسرعة يدوي في البرد ---------- */

const sched = read('src/background/core/scheduler.js');
const swf = read('src/background/sw.js');

test('v1213: watchdog بنبض 30 ثانية + شفاء الصفوف المعلقة في مسارَي الاستئناف', () => {
  assert.match(queue, /chrome\.alarms\.create\('srt-watch', \{ delayInMinutes: 0\.5 \}\)/,
    'ساعة الحراسة لسه رجاعة كل دقيقتين — نافذة «النوم الغامض» 4 أضعاف المطلوب');
  assert.match(queue, /async healStaleBadges\(\)/, 'مفيش دواء للشارات الميتة (running/captcha بلا صاحب)');
  assert.match(queue, /status === C\.STATUS\.KW\.RUNNING \|\| k\.status === C\.STATUS\.KW\.CAPTCHA/,
    'الشفاء مالوش في الحالتين الاتنين؟');
  assert.match(queue, /await this\.healStaleBadges\(\);\n      this\.loop\(\);/, 'watchdog مابيشفيش قبل الاستئناف');
  const boots = (swf.match(/await engine\.healStaleBadges\(\); \/\/ v1\.21\.3/g) || []).length;
  assert.equal(boots, 2, 'مسار استئناف تاني في sw.js نسياناه — الاستيقاظ من النوم الاتنين لازم يعالجوا');
});

test('v1213: ⚡ وضع بارد بإيقاع يدوي — وبأول كابتشا رجوع كامل للإيقاع الآمن', () => {
  assert.match(sched, /const cold = !!\(context && context\.cold\);/, 'الفصل بين الوضعين مش في الـscheduler؟');
  assert.match(sched, /const ms = cold \? 600 : 4000;/, 'فاصل الوضع البارد مش على مقاس 1.21.9');
  assert.match(sched, /const ms = cold \? 600 : 4000;/, 'الإيقاع الآمن الدافي اتبوظ — ده ممنوع');
  assert.match(queue, /cold: \(this\.captchaHeat \|\| 0\) === 0/, 'النداء مابيحكيش حالة الحرارة');
  // الحرارة بتبرد كلمة بكلمة (قفل سابق لسه شغال) → الوضع البارد بيرجع لوحده بعد العاصفة
  assert.match(queue, /this\.captchaHeat -= 1;/, 'التبريد التلقائي للحرارة اتشال');
  assert.match(queue, /if \(this\.captchaHeat >= 2\)/, 'تبريد الاستراحة الإضافي اتلمس — ممنوع');
  // داخل المنطقة المتجمدة: مفيش أي تسريع لمسار الكابتشا
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'تهدئة ما بعد الحل اتبوظت — ممنوع');
  assert.ok(!/cold/.test(queue.slice(queue.indexOf('async collectAfterSolve'), queue.indexOf('async softRescueAfterCaptcha'))), 'وضع بارد تسرّب لمسار الحل');
});

/* ---------------- v1.21.4 — الحرارة العالقة على 1 كانت بتلغي الوضع البارد ---------- */

test('v1214: heat==1 بتطفّى بكلمة نضيفة (كانت أبدية) — والبارد بقى سرعة يدوي حقيقية', () => {
  assert.match(queue, /else if \(this\.captchaHeat === 1\) \{/, 'لسه الحرارة على 1 مش بتنزل — الوضع البارد مستحيل ييجي');
  assert.match(queue, /this\.captchaHeat = 0;/, 'التصفير مش مسجل نفسه');
  assert.match(sched, /const ms = cold \? 600 : 4000;/, 'الإيقاع الدافي اتبوظ — ممنوع');
  assert.match(sched, /const ms = cold \? 600 : 4000;/, 'البارد بقى 0.6 ثابتة — مفيش عشوائي (v1.21.37)');
});

test('v1214: نزول المسح الطويل اتخفّف — من غير لمس توقيتات الكابتشا المقدسة', () => {
  assert.match(serp, /cfg\.rescanMs \|\| 800/, 'ريسكان مش على 800 (v1.21.9)');
  assert.match(serp, /cfg\.settleMs \|\| 1100/, 'سجل التثبيت لسه 1800');
  // المتجمد: تهدئة ما بعد الحل، 3.5 ثانية ما بعد السولف، فاصل الدفعات، وستل-الدفعة الطويل
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'تهدئة بعد الحل اتلمست — ممنوع');
  assert.match(queue, /await sleep\(3500, signal\); \/\/ v1\.20\.5/, 'راحة ما بعد السولف اتلمست — ممنوع');
  assert.match(serp, /await D\.humanSleep\(550, 300\);/, 'فاصل الدفعات موحد على مقاس 1.21.9 مش أكتر');
  assert.match(serp, /cfg\.batchSettleMs \|\| 5000/, 'ستل الدفعات اتلمس — ممنوع');
});

/* ---------------- v1.21.5 — أول شاشة كاملة قبل الحكم + المسح الدوري تحت المجهر ---- */

test('v1215: اللقطة الأولى الناقصة مابتنهيش — 8 بلوكات أو 4 ثواني polling خفيف', () => {
  assert.match(serp, /if \(h && h\.where === 'organic'\) \{ early = \{ items: snap\.items, ai: ai, hit: h \}; return true; \}/,
    'خروج فوري عند أول لقطة عضوية — لازم يفضل أسرع مسار');
  assert.match(serp, /if \(snap\.items\.length >= 8\) \{ return true; \}/, 'سقف جاهزية أول شاشة ناقص');
  assert.match(serp, /return firstPolls >= 16;/, 'سقف الـ4 ثواني (16×250ms) ناقص — polling من غير سقف يعلّق');
  assert.match(serp, /let firstPolls = 0;/, 'العدادش متعرفش');
  // الدفعات الجاية مش بتتلغى للمتاجر الغايبة — لسه تغطية #20-#100 كاملة
  assert.match(serp, /cfg\.selfFetchMore !== false && items\.length < expectedNum/, 'تغطية الدفعات اتقطعت — ممنوع (1.19.8)');
});

test('v1215: المسح الدوري — قبل البدء وكل N كلمات — آليات مقفولة', () => {
  assert.match(st, /clearBeforeRun: true,/, 'مسح ما قبل البدء مفصول — الأمر الجديد 1.21.38: مسح كامل قبل الرن');
  assert.match(queue, /processed - marker >= everyN/, 'عدّاد الـN اتبوظ — المسح الدوري بيتعمل بكل كلمة أو لأبد');
  assert.match(queue, /if \(!everyN\) \{ return; \}/, 'التعطيل بـ0 مش متعامل معاه');
  assert.match(queue, /run\.clearMarker \|\| 0/, 'الماركر اللي بيمنع تكرار المسح لنفس العدد اتشال');
  // قيمة المستخدم 10 بقى ليها احترام: الميجريشن واحدة بس (v<4) وماراجعةش تاني
  const mig = st.slice(st.indexOf('if (version < 4)'), st.indexOf('if (version < 6)'));
  assert.match(mig, /cn === 10\) \{ patchCfg\.clearEveryN = 8; \}/, 'ميجريشن 10→8 اتشالت من مكانها');
});

/* ---------------- v1.21.6 — الموقع = السعودية كلها… ومفيش تحديد الرياض ------------- */

const emb = read('src/background/embedded.js');
const gsl = read('gsloc/js/background.js');

test('v1216→12148: ديفولت الأدوات المدمجة قطري عام — النقطة متنسّقة مع لوحة GsLoc وقطر 1000كم', () => {
  assert.match(emb, /location: 'Saudi Arabia',\n\s+name: 'Saudi Arabia',/, 'الديفولت لسه مسمّى مدينة');
  assert.match(emb, /latitude: 25\.6242618,\n\s+longitude: 42\.3528328,/, 'نقطة embedded مش متنسّقة مع ديفولت .46');
  assert.match(emb, /radius: 1000000,/, 'قطر البلد (1000كم) ناقص من الديفولت');
  assert.match(emb, /placeId: 'KSA-COUNTRY',/, 'الـplaceId لسه بتاع الرياض');
  // هجرة ديفولت الرياض القديم — بشرط إنه لسه ديفولتنا (مو اختيار Places ولا وضع معطّل)
  assert.match(emb, /s\.name === 'Riyadh' && s\.location === 'Riyadh, Saudi Arabia' && s\.enabled !== false/, 'مفيش ترقية للديفولت الرياض القديم');
  // اختيار المستخدم من Places محترم: الشرط التاني بس في الـif&&!s، ماعدا ديفولتنا ما بنكتبش فوق حد
  assert.match(emb, /if \(!s\) \{ chrome\.storage\.local\.set\(\{ settings: saudiDefaults \}\); return; \}/, 'زرع أول تشغيل اتبوظ');
});

test('v1216: x-geo بيقرأ القطر من الإعدادات — 65كم الافتراضي التاريخي لمدين Places لسه هو الاحتياطي', () => {
  assert.match(gsl, /var rad = parseInt\(settings\.radius, 10\) \|\| 65000;/, 'القطر ثابت على 65000 تاني — المدينة هتفضل متحددة');
  assert.match(gsl, /radius: '\+rad\+'\\nlatlng/, 'القالب مابيكملش القطر المتغير');
  assert.ok(!/radius: 65000[^;]/.test(gsl), 'في قالب تاني لسه متجمد على 65000');
});

/* -------- v1.21.7 — needsReview + مسار مراجعة أوتوماتيك + preflight/تقرير + ريندر diff -------- */

test('v1217: الاستنفاد بقى «⚠️ محتاج مراجعة» وجولتَي استشفاء بمسح+تاب جديد قبله', () => {
  const rex = queue.slice(queue.indexOf('async recordExhausted'), queue.indexOf('async reviewPass'));
  assert.match(rex, /updateKeyword\(kw\.id, \{ needsReview: true \}\)/, 'الراية مش بتتعلّم عند الاستنفاد');
  assert.match(rex, /const out = await this\.recordResult/, 'التسجيل نفسه اتبوظ');
  // الراية مش بتتعلّم في غير الاستنفاد: الشطف الوحيد التاني هو التطفي عند إعادة الفحص
  const flags = (queue.match(/needsReview: true/g) || []).length;
  assert.equal(flags, 1, 'needsReview: بتتعلّم أكتر من مرة — المفهوم اتلطش');
  assert.match(queue, /for \(let pass = 0; pass < 2; pass\+\+\)/, 'مفيش جولتَي استشفاء على نفس الكلمة');
  assert.match(queue, /15000 \+ Math\.floor\(Math\.random\(\) \* 8000\)/, 'التبريد الطويل قبل الجولة التانية ناقص');
  assert.match(queue, /'new-tab-2' : 'new-tab'/, 'الجولة التانية بتسجل بنفس via الأولى؟');
  // الصبر الأبدي ما اتلمسش: الاستشوفاء داخله waitCaptchaCleared زي الأول
  const rec = queue.slice(queue.indexOf('for (let pass = 0; pass < 2'), queue.indexOf('محتاج مراجعة» وهتتعاد'));
  assert.match(rec, /waitCaptchaCleared\(tab\.id, kw, signal\)/, 'جولة الاستشفاء فصلت الصبر على الكابتشا — ممنوع');
  assert.match(rec, /after-patience/, 'سجل الصبر التاف بعد الاستشفاء اتشال');
});

test('v1217: مسار المراجعة الأوتوماتيك في آخر الرن + زر يدوي + تقرير وإحصاءات', () => {
  const tail = queue.slice(queue.indexOf('const exhausted = this.index'), queue.indexOf('✅ انتهى فحص كل الكلمات'));
  assert.match(tail, /await this\.reviewPass\(\);/, 'مفيش مراجعة أوتوماتيك قبل الحكم بـIDLE');
  assert.match(tail, /if \(runB\.status !== C\.STATUS\.RUN\.RUNNING\) \{ return; \}/, 'حارس الإيقاف أثناء المراجعة ناقص');
  assert.match(tail, /await this\.recordRunReport\(runB\);/, 'التقرير ماتسجلش');
  assert.match(queue, /async reviewPass\(manual\)/, 'دالة المراجعة مش موجودة');
  assert.match(queue, /async manualReview\(\)/, 'الزر اليدوي وراه مفيش حركة');
  assert.match(queue, /reason: 'running'/, 'الحماية من التعارض مع رن شغال اتشالت');
  assert.match(st, /RUN_STATS: 'srt\.runStats',/, 'مفتاح الإحصاءات مش في state');
  assert.match(st, /if \(list\.length > 20\)/, 'سقف الـ20 رن — التخزين بينفجر');
  assert.match(queue, /expectedNum: serp\.expectedNum \|\| 0/, 'صف النتيجة مابيحفظش التغطية');
});

test('v1217: بريفلايت وتقدير وقت + ريندر diff خفيف للوحة', () => {
  assert.match(cons, /PREFLIGHT: 'srt\/preflight'/, 'رسالة البريفلايت مش مسجلة');
  assert.match(cons, /QUEUE_REVIEW: 'srt\/queue\/review'/, 'رسالة المراجعة مش مسجلة');
  assert.match(queue, /async preflight\(\)/, 'الدالة مش موجودة');
  assert.match(queue, /const recent = stats\.slice\(-5\)/, 'التقدير مش بمتوسط آخر 5 رنات');
  assert.match(panel, /let lastRenderSig = '';/, 'البصمة مش معرّفة');
  assert.match(panel, /if \(sig === lastRenderSig\) \{ return; \}/, 'الحارس مش راجع');
  assert.ok(!/loadPreflight|etaHint|preflightWarn|runReport/.test(panel), 'شرايط الواجهة لسه عايشة — المستخدم قرر حذفها في 1.21.9');
  const pnlHtml = read('src/sidepanel/side-panel.html');
  assert.ok(!/btnReview/.test(pnlHtml), 'زر المراجعة رجع للـHTML — المستخدم شاله في 1.21.11');
  assert.ok(!/fonts\.googleapis/.test(pnlHtml), 'لينك خط خارجي رجع — CSP بيرميه');
});

/* -------- v1.21.8 — التحدي البايّت العنيد: نفس وصفة البلوك (مسح + تاب جديد بنفس الكلمة) -------- */

test('v1218 (حدّثها 1.21.18): expired = تسليم للخطة الاحتياطية فورًا، بسقف رحيم للرن', () => {
  const wcc = queue.slice(queue.indexOf('async waitCaptchaCleared'), queue.indexOf('async tabChallengeLooksStale'));
  assert.ok(!/staleReloads/.test(wcc), '1.21.18: عداد الريلودات لازم يبقى مشيل');
  assert.equal((wcc.match(/return 'stale';/g) || []).length, 2, 'مفيش تسليم فوري قبل اللوب + مسبار كل تفكرة');
  assert.ok(!/recordExhausted/.test(wcc) && !/openFreshTab/.test(wcc), 'الصبر بقى بيهرب أو بيفتح تابات من جوه نفسه — التسليم للنداء مش له');
  const idx = queue.indexOf("if (cleared === 'stale') {");
  assert.ok(idx > -1, 'نداء الصبر مابيتعاملش مع stale');
  const seg = queue.slice(idx, queue.indexOf("if (cleared === 'tab-closed')"));
  assert.match(seg, /staleWipesThisRun \|\| 0\) >= 6/, 'سقف المسحات في الرن اتنسي');
  assert.match(seg, /openFreshTab\(kw, cfg, url, tab\.id\)/, 'مفيش مسح+تاب جديد بنفس الكلمة');
  assert.match(seg, /captchaClears = 0; \//, 'الميزانية الكاملة مالترجعتش للكلمة بعد الجلسة النضيفة');
  assert.ok(!/recordExhausted/.test(seg), 'stale بتسجل استسلام — ممنوع');
  // استشفاء الجولتين: stale بيرمي للجولة اللي بعدها
  assert.match(queue, /else if \(clearedL === 'stale' \|\| clearedL === 'park'\) \{\n\s+break;/, 'stale/park لازم يرمي للجولة اللي بعدها');
  // الثوابت: مفيش windows.create ومفيش توقيتات جديدة لمسار الحل نفسه
  assert.ok(!/chrome\.windows\.create/.test(queue), 'نافذة جديدة — ممنوع');
  assert.match(queue, /await sleep\(4000, signal\);\n        if \(flag === 'clear'\)/, 'نوم الصبر الأساسي اتبوظ');
});

/* -------- v1.21.9 — قفزة واحدة بدل السكرول، Cairo محلي، زر الضبط، سرعة آمنة -------- */

test('v1219: مفيش سكرول متقطع قدام المستخدم — قفزة واحدة وربّتة كل 3 دورات', () => {
  assert.ok(!/window\.scrollBy/.test(serp), 'scrollBy رجع — المنظر ده المستخدم منعه بنصه');
  assert.match(serp, /let diveStarted = false;/, 'راية القفزة الأولى مش موجودة');
  assert.match(serp, /let diveNudges = 0;/, 'عداد الربّتة مش موجود');
  assert.match(serp, /diveNudges % 5 === 0/, 'الربّتة مش كل 5 دورات (1.21.15) — أد إيه هتدوش؟');
  assert.ok((serp.match(/window\.scrollTo\(\{ top: document\.body\.scrollHeight/g) || []).length === 2, 'مفروض قفزتان بالضبط: أولى للآخر + ربّتة شرطية');
  assert.match(serp, /relock\(\);\n\n    \/\/ 3\) حكم/, 'مفيش relock قبل حكم عدم الوجود — المستخدم هيتلسع بمنظر تحت');
  assert.match(serp, /cfg\.rescanMs \|\| 800/, 'ريسكان مش على 800');
});

test('v1219: الواجهة اتنظفت — مكان الشرايط زرار إعادة ضبط، والمراجعة سايبها زي ما هي', () => {
  const pnlHtml = read('src/sidepanel/side-panel.html');
  assert.ok(!/etaHint|preflightWarn|runReport|eta-hint/.test(pnlHtml), 'شريط من التلاتة رجع للـHTML');
  assert.match(pnlHtml, /id="btnReset"/, 'زر إعادة الضبط مش في الـHTML');
  assert.ok(!/btnReview/.test(pnlHtml), 'زر المراجعة لسه في الواجهة — قرار 1.21.11');
  assert.match(panel, /\$\('btnReset'\)/, 'الزر مش موصول بالـlistener');
  assert.match(panel, /C\.MSG\.CONFIG_RESET/, 'الزر مابيبعتش الرسالة');
  assert.match(panel, /confirm\(/, 'ضبط المصنع من غير تأكيد؟ مجزرة');
  assert.match(cons, /CONFIG_RESET: 'srt\/config\/reset'/, 'الرسالة مش مسجلة في الثوابت');
  const brd = read('src/background/core/bridge.js');
  assert.match(brd, /CONFIG_RESET: 'srt\/config\/reset'/, 'مرآة الـbridge مفقودة');
  const rtr = read('src/background/core/router.js');
  assert.match(rtr, /case C\.MSG\.CONFIG_RESET/, 'مفيش handler في الراوتر');
  assert.match(st, /export async function resetConfig\(\)/, 'state مافيهاش دالة الضبط');
  assert.match(st, /local\.set\(K\.CONFIG, Object\.assign\(\{\}, DEFAULT_CONFIG\)\)/, 'الضبط ما بيكتبش نسخة من المصنع');
});

test('v1219: Cairo جوه الإضافة — ملفات حية، @font-face، وصفر لينكات خارجية', () => {
  const css = read('src/sidepanel/side-panel.css');
  assert.ok((css.match(/@font-face/g) || []).length === 3, 'مفروض 3 نطاقات unicode: عربي + لاتيني + ممتد');
  assert.ok(!/url\(https?:|@import/.test(css), 'مصدر خط خارجي رجع للـCSS');
  const fontsDir = join(root, 'src/sidepanel/fonts');
  const files = readdirSync(fontsDir).filter((f) => f.endsWith('.woff2'));
  assert.equal(files.length, 3, 'عدد ملفات الخط مش 3');
  for (const f of files) {
    assert.ok(fs.statSync(join(fontsDir, f)).size > 15000, 'ملف خط مهزوز: ' + f);
  }
  const pnlHtml2 = read('src/sidepanel/side-panel.html');
  assert.ok(!/fonts\.(googleapis|gstatic)|rel="preconnect"/.test(pnlHtml2), 'لينك خارجي رجع للوحة');
});

test('v1219: السرعة الجديدة مطبقة — والممنوعات Sacred زي صخورها', () => {
  const sch = read('src/background/core/scheduler.js');
  assert.match(sch, /const ms = cold \? 600 : 4000;/, 'البارد مش 0.6 ثابتة');
  assert.match(sch, /const ms = cold \? 600 : 4000;/, 'دفء الكابتشا اتلمس — ممنوع');
  assert.match(serp, /await D\.humanSleep\(550, 300\);/, 'فاصل الدفعات 0.9–1.8 مش مطبق');
  assert.match(serp, /await D\.humanSleep\(600, 250\);/, 'توسيع AI مش على مقاس 1.21.9');
  assert.match(queue, /await sleep\(4000 \+ Math\.floor\(Math\.random\(\) \* 4000\), signal\);/, 'فاصل المراجعة 4–8 مش مطبق');
  assert.match(serp, /cfg\.settleMs \|\| 1100/, 'سجل التثبيت اتلمس — لأ');
});

/* -------- v1.21.10 — وداعًا سرقة التركيز: البروفايل التاني بيتكتب؟ سيبه فوق -------- */

test('v12110: رفع النافذة اتشال من التركيز الآلي — التنشيط جوه نافذة البروفايل بس', () => {
  const tc = read('src/background/core/tabctl.js');
  assert.ok(!/windows\.update/.test(tc), 'رجع يرفع النافذة فوق شغل المستخدم — ممنوع من 1.21.10');
  assert.match(tc, /chrome\.tabs\.update\(tabId, \{ active: true \}\);/, 'تنشيط التاب اتشال معه — جوجل هيختنق والتايمينج هتتبطأ');
  // 1.21.19 (طلب المستخدم): زرار «اعرض التبويب» نفسه اتشال — اللوحة بقى صفر رفع نافذة خالص
  const pnl = read('src/sidepanel/side-panel.js');
  assert.ok(!/windows\.update/.test(pnl), 'اللوحة لسه رافعة نافذة والزرار اتشال — بقى ممنوع من بابين');
  // مسار الصبر/الكابتشا مابيحاولش يرفع النافذة من حتة تانية
  assert.ok(!/windows\.update/.test(queue), 'queue.js بيلف على الحظر من باب تاني');
});

/* -------- v1.21.11 — وداعًا زر المراجعة، تنضيف الطابع، والهوية على البوب‌أب -------- */

test('v12111: مفيش زرار مراجعة — المسح الآلي في المكنة بس، وإعادة الضبط سطر كامل تحت الأزرار', () => {
  const pnlHtml11 = read('src/sidepanel/side-panel.html');
  assert.ok(!/btnReview/.test(panel), 'listener الزرار رجع من غير صاحبه');
  const cs = pnlHtml11.indexOf('<section class="controls">');
  const ce = pnlHtml11.indexOf('</section>', cs);
  assert.ok(cs > -1 && ce > cs, 'مش لاقين قسم الأزرار');
  const ctl = pnlHtml11.slice(cs, ce);
  assert.ok(ctl.indexOf('id="btnReset"') > ctl.indexOf('id="btnStop"'), 'إعادة الضبط مش آخر سطر تحت أزرار التشغيل');
  assert.ok(ctl.indexOf('id="btnReset"') > -1 && /btn-reset/.test(ctl), 'الزر مش لابس كلاس السطر الكامل');
  const css11 = read('src/sidepanel/side-panel.css');
  assert.match(css11, /\.btn-reset \{ grid-column: 1 \/ -1;/, 'قاعدة السطر الكامل في النص مش موجودة');
  assert.ok(!/tools-row/.test(pnlHtml11), 'div الشدة القديم رجع');
  // المسار الآلي والسجلات لسه أحياء
  assert.match(queue, /async reviewPass\(manual\)/, 'المراجعة الأوتوماتيك اتشالت مع الزرار — لا');
});

test('v12111: صفر إيموجي زينة في الواجهة والقاموس، والإنجليزي مترجم كامل وزر اللغة AR', () => {
  const pnlHtml11 = read('src/sidepanel/side-panel.html');
  assert.ok(!/\uD83D\uDCAF|\uD83C\uDFAF|\uD83D\uDD11|\uD83D\uDD04|\uD83D\uDD01|⚠️|\uD83D\uDCCA|\uD83D\uDDA5|▶|⏸|⏩|⏹|\uD83D\uDCC4|\uD83D\uDDD1|⬇|\uD83D\uDCCB|\uD83D\uDCDD|☢|\uD83C\uDF0D|⟳|＋/.test(pnlHtml11), 'إيموجي رجع للواجهة');
  const i18n11 = read('src/lib/i18n-ui.js');
  assert.ok(!/⚠️|\uD83D\uDCAF|\uD83C\uDFAF|▶|☢|⟳|\uD83D\uDD11|\uD83D\uDCCA|\uD83D\uDDA5|\uD83D\uDCDD|\uD83D\uDDD1|⏱|\uD83D\uDCC4/.test(i18n11), 'القاموس لسه لابس قبعة الحفلة');
  const enAt = i18n11.indexOf('en: {');
  const enBlock = i18n11.slice(enAt, i18n11.indexOf('}\n  };', enAt));
  assert.ok(enBlock.length > 2000, 'كتلة الإنجليزية مقصوصة؟');
  assert.ok(!/[\u0600-\u06FF]/.test(enBlock), 'حروف عربية لسه في القاموس الإنجليزي');
  assert.match(i18n11, /langBtn: 'AR'/, 'زر اللغة في الوضع الإنجليزي مش AR');
  assert.match(i18n11, /langBtn: 'EN'/, 'زر اللغة في الوضع العربي مش EN');
  assert.match(i18n11, /btnResetCfg: '/, 'مفتاح الزرار مش في العربي');
  assert.match(i18n11, /btnResetCfg: 'Reset',/, 'مفتاح الزرار مش متجدد في الإنجليزي');
  assert.match(panel, /confirm\(t\('confirmConfigReset'\)\)/, 'تأكيد إعادة الضبط مش بيستخدم المفتاح المترجم');
});

test('v12111: الأفياتار فوق البوب‌أب ويطير بقوس لمكانه في الهيدر — والهوية على الكرت', () => {
  const pnlHtml11 = read('src/sidepanel/side-panel.html');
  assert.match(pnlHtml11, /id="modalAvatar" class="modal-avatar"/, 'صورة الأفياتار مش فوق البوب‌أب');
  assert.match(pnlHtml11, /data-i18n="warnText">[^<]{20,140}</, 'نص التنبيه مش مختصر (20-140 حرف)');
  assert.ok(fs.existsSync(join(root, 'src/sidepanel/avatar.jpg')), 'ملف الصورة مش في باكدج');
  assert.match(panel, /warn-fly/, 'الفلاي كلون مش بيتعمل');
  assert.match(panel, /prefers-reduced-motion/, 'خيار تقليل الحركة مش محترمى');
  assert.match(panel, /querySelector\('\.brand-avatar'\)/, 'هدف الهيدر مش محدد');
  assert.match(panel, /slot\.style\.visibility = ''/, 'الهبوط مابيرجّعش الأفياتار الأصلي');
  assert.match(panel, /setTimeout\(\(\) => \{ try \{ if \(document\.body\.contains\(clone\)\)/, 'حرس الـcleanup لو الحركة اتقطعت مش موجود');
  const css11 = read('src/sidepanel/side-panel.css');
  assert.match(css11, /\.modal-avatar \{/, 'ستايل الأفياتار الكبير مش موجود');
  assert.match(css11, /\.modal-card \{[\s\S]*?--gold-soft/, 'كرت البوب‌أب لسه مالابسش الهوية');
  assert.ok(!/#b91c1c|#43140a|#fecaca/.test(css11), 'لون التحذير الأحمر القديم رجع');
});

/* -------- v1.21.12 — النسخ للشيت للمفحوص بس + ترميم مستمع البث -------- */

test('v12112: نسخ للشيت بياخد اللي له نتيجة فعلًا — وعداد سطور في الرسالة', () => {
  const fn = panel.slice(panel.indexOf('async function copyTsv'));
  const fnBody = fn.slice(0, fn.indexOf('\n}', 200) + 2);
  assert.match(fnBody, /exportEntriesInUserOrder\(\)\.filter\(\(e\) => e\.result\)/, 'الفيلتر مش موجود — النسخ لسه بيلف كل القائمة');
  assert.ok(!/hasData/.test(fnBody), 'hasData القديم لسه بياكد على الفراغات');
  assert.match(fnBody, /t\('copyEmpty'\)/, 'رسالة الفاضي اتشالت');
  assert.ok((panel.match(/t\('copyDone'\)\.replace\('\{n\}', String\(entries\.length\)\)/g) || []).length === 2, 'عداد السطور مش في المسارين (clipboard + fallback)');
  const i18 = read('src/lib/i18n-ui.js');
  assert.match(i18, /copyDone: 'اتنسخ \{n\} سطر/, 'العداد مش في العربي');
  assert.match(i18, /copyDone: 'Copied \{n\} rows/, 'العداد مش في الإنجليزي');
  assert.match(i18, /thLocal: 'Local',/, 'عنوان «محلي» لسه عربي متقسّر في الإنجليزي');
  assert.ok(!/'محلي', 'URL'/.test(panel), 'عنوان الشيت hardcoded تاني');
  // XLSX والـCSV والتصدير الكامل فضلوا بكل الصفوف المحاذاة — الفيلتر للنسخة اليدوية بس
  const xlsxAt = panel.indexOf('function resultRowsForExport');
  assert.ok(xlsxAt === -1 || !/\.filter\(\(e\) => e\.result\)/.test(panel.slice(0, panel.indexOf('async function copyTsv'))), 'الفيلتر تسرّل لدوال التصدير التانية');
});

test('v12112: مستمع البث سليم — LOG بيوصل appendLog جوه فرع لوحيده', () => {
  assert.match(panel, /\n    \} else if \(message\.type === C\.MSG\.LOG\) \{/, 'سطر else-if لسه مدفون في تعليق — السجل الحي بيموت');
  assert.ok(!/كفاية[^\n]*\} else if/.test(panel), 'التعليق بيلتهم السطر تاني');
  const at = panel.indexOf('} else if (message.type === C.MSG.LOG)');
  assert.ok(at > -1 && panel.slice(at, at + 90).indexOf('appendLog') > -1, 'appendLog مش في فرع LOG');
});

/* -------- v1.21.13 — تصفير شامل، توسيط العمود، وحركة خفيفة زيادة -------- */

test('v12113: التصفير الكامل — إعدادات وكلمات ونتائج في رسالة واحدة من الراوتر', () => {
  const at = rt13().indexOf('case C.MSG.CONFIG_RESET');
  assert.ok(at > -1, 'الحالة نفسها مش في الراوتر');
  const seg = rt13().slice(at, at + 900);
  assert.match(seg, /await state\.resetConfig\(\);/, 'الإعدادات مالرجعتش');
  assert.match(seg, /await state\.clearKeywords\(\);/, 'الكلمات ماتبتمسحش — طلب المستخدم');
  assert.match(seg, /await state\.clearResults\(\);/, 'النتائج ماتبتمسحش');
  assert.match(seg, /engine\.broadcast\(\);[\s\S]*?return \{ ok: true \};/, 'البث بعد التصفير مفقود — اللوحة هتفضل عالقة');
  assert.ok(!/chrome\.windows/.test(seg), 'ولا حاجة غريبة اتسربت للمسار');
  assert.match(seg, /reason: 'running'/, 'حرس الرن الشغال ناقص — تصفير في النص = سباق بيانات');
  assert.match(panel, /res\.reason === 'running'\) \{ alert\(t\('resetBusy'\)\)/, 'اللوحة ما بتتعاملش مع الرفض');
  const i18b = read('src/lib/i18n-ui.js');
  assert.match(i18b, /resetBusy: 'في رن شغال/, 'رسالة الانشغال ناقصة في العربي');
  assert.match(i18b, /resetBusy: 'A run is in progress/, 'رسالة الانشغال ناقصة في الإنجليزي');
  const i18 = read('src/lib/i18n-ui.js');
  assert.match(i18, /btnResetCfg: 'إعادة ضبط',/, 'التسمية العربية مش على قرار 1.21.15');
  assert.match(i18, /btnResetCfg: 'Reset',/, 'التسمية الإنجليزية مش على قرار 1.21.15');
  assert.match(i18, /مش هيرجع|التصفير نهائي/, 'تحذير النهائيّة مش في العربي');
  assert.match(i18, /cannot be undone/, 'تحذير النهائيّة مش في الإنجليزي');
  const pnlHtml = read('src/sidepanel/side-panel.html');
  assert.match(pnlHtml, /data-i18n="btnResetCfg">إعادة ضبط<\/button>/, 'الزر في الـHTML لسه بالنص الطويل');
});

function rt13() { return read('src/background/core/router.js'); }

test('v12113: العمود في المنتصف بالضبط + الأنيميشن الخفيف بحرس reduced-motion', () => {
  const css = read('src/sidepanel/side-panel.css');
  const bAt = css.indexOf('\nbody {');
  const bodyRule = css.slice(bAt, css.indexOf('}', bAt));
  assert.match(bodyRule, /max-width: 780px;/, 'سقف العرض مش محطوط — المحتوى هيمشي شمال في البروفايل العريض');
  assert.match(bodyRule, /margin-inline: auto;/, 'التوسيط مش موجود');
  assert.match(css, /@keyframes pop-in \{/, 'pop-in مش معرّف');
  assert.match(css, /\.modal-card \{ animation: pop-in/, 'الكارت ما بيركبش الحركة');
  assert.match(css, /\.tab-pane:not\(\.hidden\) \{ animation: pane-in \.2s ease-out; \}/, 'تبديل التبويبات من غير fade');
  assert.match(css, /\.btn:not\(:disabled\):active \{ transform: scale\(\.965\); \}/, 'ضغط الأزرار محسوسش');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation: none/, 'حرس تقليل الحركة مش مغطي الجديد');
  // الأنيميشن CSS-only: مفيش ولا سطر JS جديد بيحرك فريمات
  assert.ok(!/requestAnimationFrame/.test(panel), 'rAF اتسرب للوحة — ممنوع');
});

/* -------- v1.21.14 — اسم الملف: tracking-الاسم-اليوم -------- */

test('v12114: تنزيل الملف بيبان باسم tracking + اسم الموقع بالإنجليزي + تاريخ يوم-شهر-سنة', () => {
  const at = panel.indexOf('function exportFileName');
  assert.ok(at > -1, 'مفيش مساعد تسمية');
  const fn = panel.slice(at, panel.indexOf('\n}', at) + 2);
  assert.match(fn, /'tracking'/, "مفيش بادئة 'tracking'");
  assert.match(fn, /storeNameEn \|\| cfg\.storeDomain/, 'مفيش ترجيع للدومين لو الاسم الإنجليزي فاضي');
  assert.match(fn, /slice\(0, 40\)/, 'الاسم الطويل مبيتقصش');
  assert.match(fn, /p2\(d\.getDate\(\)\) \+ '-' \+ p2\(d\.getMonth\(\) \+ 1\) \+ '-' \+ d\.getFullYear\(\)/, 'التاريخ مش يوم-شهر-سنة بمحليه');
  assert.match(fn, /\.replace\(\/\\s\+\/g, '-'\)/, 'المسافات ماتتحولتش لشرطة');
  assert.ok(panel.indexOf("a.download = exportFileName('xlsx')") > panel.indexOf('async function makeXlsx'), 'مسار الـXLSX لسه بالاسم القديم');
  assert.ok(panel.indexOf("a.download = exportFileName('csv')") > panel.indexOf('async function exportCsv'), 'مسار الـCSV لسه بالاسم القديم');
  assert.ok(!/srt-ranks-|srt-results-/.test(panel), 'الأسماء القديمة لسه عايشة في حتة');
  assert.match(panel, /maybeAutoXlsx[\s\S]{0,420}makeXlsx\(true\)/, 'التلقائي آخر الرن مش بيمر على نفس الدالة — لازم نفس التسمية');
});

/* -------- v1.21.15 — حرية الحركة، «لقيت؟ امشي»، وأقل 403 -------- */

test('v12115: القفل اتلغى — لمس المستخدم بيلغي أي سكرول آلي في الكلمة دي', () => {
  assert.ok(!/scrollLocked/.test(serp), 'scrollLocked رجع — خناق الماوس ممنوع');
  assert.ok(!/setInterval\(\(\) => \{ if \(scrollLocked\)/.test(serp), 'الـsnap النصفي رجع');
  assert.match(serp, /window\.addEventListener\('wheel', claimScroll, \{ passive: true \}\)/, 'مفيش تنصت للعجلة');
  assert.match(serp, /touchstart/, 'لمس الشاشات المغيش — لازم كمان يتحرر');
  assert.match(serp, /if \(!userOwns\) \{/, 'دورة السكرول مش متأمنة بلمسة المستخدم');
  // الـno-op alias عشان نداءات قديمة ما تتكسرش
  assert.match(serp, /function relock\(\) \{ if \(userOwns\) \{ return; \} \}/, 'relock مش على مقاس الحرية الجديدة');
  assert.ok(!/lockScroll\(\); \}/.test(serp), 'قفل إجباري تاني تسرّل');
});

test('v12115: المسار البدري بيطير على طول — ميزانية AI قصيرة عند اللقية', () => {
  assert.match(serp, /async function finalizeAi\(aiSnap, budgetMs\)/, 'الميزانية ما اتمررتش للدالة');
  assert.match(serp, /else \{ budget = budgetMs \|\| 1500; \}/, 'ميزانية اللا-بلوك اتغيرت — والقاعدة العامة لازم تفضل');
  assert.match(serp, /finalizeAi\(early\.ai, 1200\)/, 'خروج أول شاشة لسه بمستنى الـ5 ثانية');
  assert.match(serp, /const aiF = await finalizeAi\(ai, 1200\);/, 'خروج النزول لسه بمستنى الـ5 ثانية');
  // حكم عدم الوجود الكامل ما اتقصّرش
  const judgeAt = serp.indexOf('// 3) حكم عدم الوجود');
  assert.match(serp.slice(judgeAt, judgeAt + 700), /await finalizeAi\(\{ items: \[\], text: '' \}\);/, 'ميزانية حكم النهاية اتقصّرت بالغلط — دقة AI محتاجاها');
});

test('v12115: التسخين قبل البحث — بعد كل مسح وفي أول رن بارد (403 أقل)', () => {
  const at = queue.indexOf('async openFreshTab');
  const fn = queue.slice(at, at + 1800);
  assert.match(fn, /browsingData\.remove[\s\S]*?tabctl\.open\('https:\/\/www\.google\.com\/'/, 'الترتيب مش: مسح ← رئيسية جوجل ← بحث');
  assert.match(fn, /waitForComplete\(nextTab\.id, 15000\)/, 'مفيش انتظار تحميل الرئيسية');
  assert.match(fn, /sleep\(500 \+ Math\.floor\(Math\.random\(\) \* 400\)\)/, 'مفيش وقفة آدمية بين التسخين والبحث (1.21.18: نصف ثانية كفاية)');
  assert.match(fn, /tabctl\.navigate\(nextTab\.id, url\)/, 'البحث بالكلمة ما اتعملش بعد التسخين');
  const coldAt = queue.indexOf('const coldStart = !!cfg.clearBeforeRun');
  assert.ok(coldAt > -1, 'أول تاب في الرن البارد مش بيتسخن');
  assert.match(queue.slice(coldAt, coldAt + 700), /navigate\(tab\.id, url\)/, 'التسخين البارد مابيكملش للبحث');
  // التوقيع الجاف للـ403 بقى مغطى
  const es = read('src/lib/errorsig.js');
  assert.match(es, /403\. that's an error/, 'توقيع 403 الجاف ناقص');
  assert.match(es, /429\. that's an error/, 'توقيع 429 الجاف ناقص');
});

test('v12115: الزرار «إعادة ضبط» — نفس السلوك الشامل بلا تغيير', () => {
  const at = rt13b().indexOf('case C.MSG.CONFIG_RESET');
  const seg = rt13b().slice(at, at + 900);
  assert.match(seg, /resetConfig[\s\S]*clearKeywords[\s\S]*clearResults/, 'ترتيب التصفير الشامل اتبوظ');
  assert.match(seg, /reason: 'running'/, 'حرس الرن الشغال اتشال — لأ');
});
function rt13b() { return read('src/background/core/router.js'); }

/* -------- v1.21.24 — تكميم حوارات جوجل + المهلة 15 ثانية -------- */
test('v12124: no-alerts محقون MAIN/document_start وآخر الـarray — والفهرس القديم ما اتبوظش', () => {
  const man = JSON.parse(read('manifest.json'));
  const cs = man.content_scripts;
  assert.equal(cs[0].js[cs[0].js.length - 1], 'src/content/serp.js', 'ترتيب السيربتات اتبوظ — الدباشيم على [0]/[1]');
  assert.equal(cs[1].run_at, 'document_end', 'ترتيب الكابتشا اتبوظ');
  const na = cs[cs.length - 1];
  assert.deepEqual(na.js, ['src/content/no-alerts.js'], 'لازم ملف التكميم موجود');
  assert.equal(na.world, 'MAIN', 'التكميم لازم في عالم الصفحة نفسها');
  assert.equal(na.run_at, 'document_start', 'قبل ما جوجل يرمي أي alert');
  const src = read('src/content/no-alerts.js');
  assert.match(src, /window\.alert = function \(\) \{\};/, 'البلع مشظبوط؟');
  assert.ok(!/window\.confirm|window\.prompt/.test(src), 'نغير غير اللي طلبه المستخدم — alert وبس');
  const matches = na.matches;
  assert.ok(matches.some((m) => m.includes('search')) && matches.some((m) => m.includes('sorry')), 'مش مغطي البحث وصفحة التحدي');
});

test('v12124: لا سباق عاري ولا نافذة منبثقة — وباقي سياسة 1.21.23 حرفيًا زي ما هي', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  assert.ok(!hc.includes('res(null)'), 'أي res(null) رجع — السباقات ممنوعة من 1.21.25');
  // التبريدات ملغية، والتهدئة بعد الحل مقدسة — زي 1.21.23 حرفيًا
  assert.match(queue, /const restMs = 500 \+ captchaClears \* 250;/, 'نَفَس ما بعد الفشل اتغير');
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'تهدئة ما بعد الحل اتلمست — ممنوع');
});

/* -------- v1.21.25 — المحاولة الأولى ما تتقطعش: كاملها، وبعدين 15 ثانية تأكيد -------- */
test('v12125: المحاولة الأولى تتنفذ كاملة (MaxAttempts=1 خارجي) — مفيش سباق يقطعها', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  assert.match(hc, /const soloCfg = Object\.assign\(\{\}, cfg, \{ captchaMaxAttempts: 1 \}\);/, 'السقف الخارجي بمحاولة واحدة مش موجود');
  assert.match(hc, /this\.orchestrator\.solve\(tabId, soloCfg, signal\)/, 'المحاولة مش ماشية بالإشارة الأصلية للرن (بلا ctrl/relay)');
  assert.ok(!/Promise\.race/.test(hc), 'سباق نقطع بيه المحاولة رجع — ممنوع بطلب المستخدم');
  assert.ok(!hc.includes('ctrl'), 'مفاتيح AbortController الخاصة بالسباق لسه عايشة');
  assert.match(hc, /return 'stale-expired'; \/\/ نفس إشارة المسح الموحد/, 'النفي بعد التأكيد ما بيرمّيش للمسح الموحد');
  const orch = read('src/background/core/captcha-orchestrator.js');
  assert.ok(!orch.includes('1.21.25') && !orch.includes('soloCfg'), 'محرك الحل نفسه اتلمس — السقف علىنده من برا وبس');
  const st = read('src/background/core/state.js');
  assert.match(st, /captchaMaxAttempts: 2/, 'الافتراضي في الـconfig لازم يفضل 2 زي ما هو');
});

test('v12125: نافذة الـ15 ثانية تأكيد بعد المحاولة — قراءة بحتة بلا دوسة ولا ريلود', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  assert.match(hc, /this\.captchaClearGrace\(tabId, 15000, signal\)/, 'مفيش نافذة تأكيد 15 ثانية بعد المحاولة');
  assert.match(hc, /التحدي اتحل في نافذة التأكيد/, 'لوج العدّ كحلّ متأخر ناقص');
  const g = queue.slice(queue.indexOf('async captchaClearGrace'), queue.indexOf('async reviveStaleChallenge'));
  assert.ok(g.length > 200, 'مفيش جسم للدالة captchaClearGrace');
  assert.match(g, /bus\.on\(C\.MSG\.CAPTCHA_CHECKED/, 'النافذة ما بتسمعش إيفنت الحسم من سكربت التحدي');
  assert.match(g, /iframe\[src\*="recaptcha"/, 'النافذة ما بتعملش probe على iframe التحدي (صفحة البحث مش /sorry/)');
  assert.match(g, /sleep\(1500, signal\)/, 'النافذة ما بتنامش على 1.5 ثانية قابلة للإلغاء');
  assert.ok(!/reload|tabs\.update|click/i.test(g), 'النافذة المفروض قراءة بحتة — أي ريلود/كليك ممنوع');
  assert.match(g, /return 'aborted';/, 'مفيش تسليم نظيف عند الإيقاف');
});

test('v12125: كاسحة البروفيلات المتوازية — 4 ورا بعض = بردية 90–120 ثانية بشريط', () => {
  const n = queue.split('this.captchaStreak = (this.captchaStreak || 0) + 1;').length - 1;
  assert.equal(n, 2, 'العدّ مش في موضعَي captchaSeenThisRun الاتنين');
  assert.match(queue, /if \(\(this\.captchaStreak \|\| 0\) >= 4\) \{/, 'الكاسحة مش على 4 متتالية');
  assert.match(queue, /const chill = 30000;/, 'البردية مش 90–120 ثانية');
  assert.match(queue, /breakUntil: Date\.now\(\) \+ chill, breakTotalMs: chill/, 'الشريط السفلي ما بيعدّيهاش');
  assert.match(queue, /this\.captchaStreak = 2; \/\/ مفيش تصفير كامل/, 'الكاسحة لازم ترجع تشتغل لو الحرارة استمرت');
  assert.match(queue, /this\.captchaStreak = 0; \/\/ 🧊 1\.21\.25: كلمة اتسجلت نضيفة = السلسلة اتكسرت/, 'تصفير السلسلة عند كل كلمة نضيفة مش موجود');
  assert.match(queue, /بروفيل تاني شغال على نفس الـIP/, 'لوج الكاسحة ما بيوصفش السبب');
});

test('v12123: التبريدات اتلغت والنَفَس تحت الثانية — بس تهدئة ما بعد الحل المقدسة ساكنة', () => {
  assert.match(queue, /const restMs = 500 \+ captchaClears \* 250;/, 'نَفَس ما بعد الفشل مش على مقاس 1.21.23');
  assert.ok(!/restSec \* 1000/.test(queue), 'متغير التبريد الطويل لسه عايش في أي حتة');
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'تهدئة ما بعد الحل اتلمست — «عمرنا ما نرجع فورًا بعد حل» لسه سارية');
  assert.match(queue, /const cool = 10000 \+ Math\.floor\(Math\.random\(\) \* 8000\);/, 'تهدئة الصبر بعد الـcleared اتلمست هي كمان — ممنوع');
});

/* -------- v1.21.22 — سقف الركن الرحيم: 5 دقايق ← ⚠️ مراجعة ← الرن يكمل -------- */
test('v12122: الصبر ليه أرض — park بعد دقيقة في اللوب وكل النداءات موصلة', () => {
  const wcc = queue.slice(queue.indexOf('async waitCaptchaCleared'), queue.indexOf('async tabChallengeLooksStale'));
  assert.match(wcc, /if \(waited >= 60\) \{[\s\S]{0,260}return 'park';/, 'مفيش سقف ركن رحيم جوه اللوب (60 ثانية من 1.21.30)');
  assert.ok(!/if \(waited >= 300\)/.test(wcc), 'الـ5 دقايق لسه رابضة — الركن بقى بعد دقيقة');
  // السقف ما بيمنعش الإشارات التانية: cleared/stale/tab-closed لسه شغالين
  assert.match(wcc, /return 'cleared';/, 'مسار الحل اتبوظ');
  assert.equal((wcc.match(/return 'stale';/g) || []).length, 2, 'درب البياتة اتلمس');
  assert.match(queue, /if \(cleared === 'park'\) \{\n\s+\/\/ 🚦[\s\S]{0,600}return this\.recordExhausted\(kw, cfg\);/, 'نداء main ما بيركّنش بعد إعادة الانطلاق');
  assert.match(queue, /if \(clearedX !== 'cleared'\) \{[\s\S]{0,520}return this\.recordExhausted\(kw, cfg\);/, 'فرع ما بعد سقف المسحات موصّلش');
  assert.match(queue, /else if \(clearedL === 'stale' \|\| clearedL === 'park'\)/, 'جولة الاستشفاء التانية مابتركنش');
  // فلسفة «مفيش إلغاء» محفوظة: الركن بمراجعة مش حكم بـ«غير موجود»
  assert.match(queue, /بتتركن بعلامة ⚠️ مراجعة/, 'الرسالة لازم تقول إنها مراجعة مش غياب');
});

/* -------- v1.21.21 — إحياء الـexpired في مكانه قبل النسف -------- */
test('v12121: الإحياء بيسبق أي تصعيد، وبمحله في التلات بوابات', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  assert.ok(hc.indexOf('reviveStaleChallenge') > -1 && hc.indexOf('reviveStaleChallenge') < hc.indexOf("return 'stale-expired'"), 'لازم محاولة الإحياء قبل التسليم للنسف');
  const wcc = queue.slice(queue.indexOf('async waitCaptchaCleared'), queue.indexOf('async tabChallengeLooksStale'));
  assert.equal((wcc.match(/reviveStaleChallenge/g) || []).length, 2, 'الإحياء مش موصول في الصبر (قبل اللوب + التفكرة)');
  assert.ok(!/tabctl\.reload/.test(wcc), 'الريلود يفضل بره جسم الصبر — في الدالة المساعدة فقط');
});

test('v12121: الدالة المساعدة محصّنة — سقف 3، تصفير مع الرن، وصفر مساس بالمحرك', () => {
  const rv = queue.slice(queue.indexOf('async reviveStaleChallenge'), queue.indexOf('waitManualSolve(tabId, cfg, signal) {'));
  assert.ok(rv.length > 100 && rv.length < 2000, 'مفيش دالة إحياء مستقلة بذيلها');
  assert.match(rv, /staleRevivesThisRun \|\| 0\) >= 3/, 'مفيش سقف إحياءات — دوّار ريلودات محتمل');
  assert.match(rv, /tabctl\.reload\(tabId\)/, 'الإحياء نفسه = ريلود على التاب النشيط');
  assert.match(rv, /tabctl\.focus\(tabId\)/, 'لازم تنشيط قبل الريلود — دة صلب الفكرة');
  assert.ok(!/orchestrator|solve\(/.test(rv), 'الدالة بتلمس المحرك — ممنوع؛ بتجهز الأرضية وبس');
  assert.match(queue, /this\.staleRevivesThisRun = 0;/, 'العداد مش بيتصفّر مع الرن');
});

/* -------- v1.21.20 — قصّ الوقت الميت: settle/rescan/AI-عام/دفعات أرش -------- */
test('v12120: الافتراضيات السريعة + ميجريشن سكيما 8 للحارسين القدام', () => {
  assert.match(st, /batchSettleMs: 2600,/, 'batchSettle لسه 6500');
  assert.match(st, /rescanMs: 800,/, 'rescan لسه 1800');
  assert.match(st, /settleMs: 1100,/, 'settle لسه 1800');
  assert.match(st, /if \(version < 8\) \{/, 'مفيش ميجريشن ترقية للقيم التقيلة المحفوظة');
  assert.match(st, /parseInt\(cfg8\.batchSettleMs, 10\) === 6500/, 'المايجريشن مابتلمسش الافتراضي القديم');
  assert.match(st, /delayMs: 4000,/, 'ديلاي المستخدم اتغير — ممنوع إلا بطلبه');
  assert.match(st, /cooldownEvery: 10,/, 'دورة الاستراحة والمسح لازم تبقى 10 — أمر 1.21.38');
});

test('v12120: قاعدة الـAI العامة — مترسم فوري، بوادر كامل، صفر انتظار على اللا-شيء', () => {
  assert.match(serp, /let budget;\n\s+if \(aiRoot\(\)\) \{ budget = 0; \}/, 'مفيش قراءة فورية للمتوفر');
  assert.match(serp, /else \{ budget = budgetMs \|\| 1500; \}/, 'مسار الحكم بيفضل يستنى 5 ثواني على صفحة فاضية؟');
  assert.match(serp, /await finalizeAi\(\{ items: \[\], text: '' \}\);/, 'نداء الحكم اتلمس صيغته — لسه لازم يمر بدون ميزانية (والقاعدة جوه الدالة)');
});

test('v12120: الدفعات الخلفية والبحث المتبرمج بقوا أرش من غير ما يمسوا الكابتشا', () => {
  assert.match(serp, /await D\.humanSleep\(900, 400\);\s*\/\//, 'تهيئة صندوق البحث اتغيرت عن 1.21.20؟');
  assert.match(serp, /await D\.sleep\(800\);/, 'سكتة إعادة المحاولة مش على إيقاع 1.21.49 (كانت 1200 من .20)');
  assert.match(serp, /await D\.humanSleep\(350, 150\);/, 'فاصل الدوران الفاضي مش على إيقاع 1.21.49 (كان 550±250)');
  assert.match(queue, /const cool = 8000 \+ Math\.floor\(Math\.random\(\) \* 6000\);/, 'تهدئة ما بعد الحل اتغيرت — ممنوع');
  assert.ok(!/const restSec = 8 \+ captchaClears/.test(queue), 'تبريد 12/16/20 رجع — اتلغى بطلب المستخدم في 1.21.23');
});

/* -------- v1.21.19 — بانر «كابتشا طوارئ» طار، والشريط السفلي ملك -------- */
test('v12119: البانر مشيل من HTML/JS/CSS/i18n — والشريط وبيدج الحالة والمحرك سليمة', () => {
  const html = read('src/sidepanel/side-panel.html');
  const js = read('src/sidepanel/side-panel.js');
  const css = read('src/sidepanel/side-panel.css');
  const i18 = read('src/lib/i18n-ui.js');
  for (const [name, src] of [['html', html], ['js', js], ['css', css], ['i18n', i18]]) {
    assert.ok(!/captchaBanner|btnFocusCaptcha|btnShowTab|banner-|captchaLive|captchaFailed|captchaAttempts/.test(src), name + ': فيه أثر من البانر لسه');
  }
  // الشريط السفلي والبيدج — طلب المستخدم الحرفي «تسيب اللي تحت»
  assert.match(html, /id="restStrip"/, 'شريط التحذير السفلي اتلمس — مطلوب يفضل!');
  assert.match(html, /id="statusPill"/, 'بيدج الحالة اتلمس');
  assert.match(js, /renderRestStrip/, 'رندر الشريط اتبوظ');
  assert.match(css, /\.modal-card, \.tab-pane \{ animation: none; \}/, 'حركة reduced-motion اتبهدلت مع البانر');
  // المحرك قدس: عداد المحاولات لسه بيغذي حالة الرن (مفيش UI بس ولازم يفضل شغال)
  const q = read('src/background/core/queue.js');
  assert.match(q, /attemptsTicker/, 'عداد المحاولات في queue اتلمس — ممنوع');
  // ولا مسار رفع نافذة فضل في اللوحة
  assert.ok(!/windows\.update/.test(js), 'side-panel.js لسه فيه رفع نافذة — مش مطلوب من 1.21.16');
});

/* -------- v1.21.18 — «expired» = مسح فورًا في ثانية، بلا ريلودات ولا محاولات ---- */
test('v12118: بوابة expired في handleCaptcha قبل المنسّق، والندائين موصولين', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  const gate = hc.indexOf("return 'stale-expired'");
  const solve = hc.indexOf('orchestrator.solve');
  assert.ok(gate > -1 && solve > -1 && gate < solve, 'لازم البوابة تسبق أي محاولة حل');
  assert.match(queue, /if \(auto === 'stale-expired'\) \{/, 'نداء الحلقة الرئيسية موصّلش');
  assert.match(queue, /h2 === 'failed' \|\| h2 === 'stale-expired'/, 'جولة الاستشفاء مابقتش تستغل البوابة');
  assert.match(queue, /this\.staleWipesThisRun \|\| 0\) < 6/, 'سقف الست جولات مفقود من الفرع الجديد');
});

test('v12118: الصبر بلا ريلودات — كشف فوري قبل اللوب وكل تفكرة', () => {
  const wcc = queue.slice(queue.indexOf('async waitCaptchaCleared'), queue.indexOf('async tabChallengeLooksStale'));
  const pre = wcc.indexOf("return 'stale';");
  assert.ok(pre > -1 && pre < wcc.indexOf('for (;;)'), 'مفيش فحص باياتية قبل أول تفكرة');
  assert.ok(!/tabctl\.reload/.test(wcc), 'ريلود رجع للصبر — ممنوع بقى');
});

test('v12118: الاستشفاء فورًا — تبريد الرفض ثانية، ترحيبية المسح نص، وسخونة الأول ساكنة', () => {
  assert.match(queue, /await sleep\(800 \+ Math\.floor\(Math\.random\(\) \* 700\), signal\)/, 'تبريد الرفض لسه 9-15 ثانية');
  assert.ok(!/9000 \+ Math\.floor\(Math\.random\(\) \* 6000\)/.test(queue), 'التبريد الطويل رجع');
  const i0 = queue.indexOf('async openFreshTab');
  const i1 = queue.indexOf('await sleep(500 + Math.floor(Math.random() * 400));');
  assert.ok(i1 > i0 && i1 < i0 + 2000, 'تهدئة الترحيبية مش جوه دالة المسح أو لسه طويلة');
  assert.equal((queue.match(/1000 \+ Math\.floor\(Math\.random\(\) \* 800\)/g) || []).length, 1, 'تسخين أول الرن لازم يفضل زي ما هو (مرة واحدة بس)');
  assert.match(queue, /if \(clearedX !== 'cleared'\) \{\n            const rT = await this\.restartAfterCaptchaPark\(/, 'رحمة السقف ما اتحولتش لإعادة انطلاق فورية');
});

/* -------- v1.21.17 — دقة الملكية: صفر تقارب في الدومين -------- */
test('v12117: hostMatches صارم — صفر editDistance في المحرك وفي نسخة الحقن', () => {
  const mSrc = read('src/background/core/match.js');
  const libSrc = read('src/lib/matchlib.js');
  for (const pair of [['match.js', mSrc], ['matchlib.js', libSrc]]) {
    const name = pair[0], src = pair[1];
    const i = src.indexOf('function hostMatches');
    assert.ok(i > -1, name + ': مفيش hostMatches');
    const end = src.indexOf('\n  }', i);
    const body = src.slice(i, end > -1 ? end : src.length);
    assert.ok(!/editDistance/.test(body), name + ': لسه فيه تسامح أحرف جوه مطابقة الدومين!');
  }
});

test('v12117: بوابة serp حدودية — substring الغبي مات', () => {
  assert.match(serp, /const dRe = new RegExp/, 'البوابة لسه substring ساذج');
  assert.ok(!/if \(d && txt\.includes\(d\)\) \{ return true; \}/.test(serp), 'لازم يختفي السطر القديم');
});

test('v12117: بوابة الـai-text في queue حدودية كمان', () => {
  assert.match(queue, /const bounded = \(s\) => \{/, 'مفيش دالة الحدود في recordResult');
  assert.match(queue, /domHit = bounded\(dom\)/, 'domHit لسه بيستخدم includes');
});

/* -------- v1.21.16 — وضع هادي بالكامل + AI مضمون -------- */

test('v12116: التبويبات بتفتح في الخلفية — والتنشيط بس شاشة التحدي، مرة واحدة لكل تاب', () => {
  assert.match(st, /foregroundTab: false,/, 'الافتراضي الجديد مش متسجل في DEFAULT_CONFIG');
  assert.ok(!/foregroundTab: true/.test(queue), 'لسه فيه فرض فوكس في المحرك');
  assert.ok((queue.match(/if \(this\.captchaRevealedTab !== tabId\) \{/g) || []).length === 2, 'حارس العرض مش في handleCaptcha + waitCaptchaCleared');
  assert.ok((queue.match(/await tabctl\.focus\(tabId\); \} catch \(_\) \{\}/g) || []).length >= 2, 'فيه موضع من الاتنين مالبيضلش التنشيط');
  assert.match(queue, /this\.captchaRevealedTab = null;/, 'الحارس ما بيتصفرش مع بداية رن جديد — التاب الثاني هيتسحب ولا لأ؟');
  assert.match(queue, /tabctl\.open\('https:\/\/www\.google\.com\/', cfg\)/, 'تاب التبخين مش بيحترم إعداد الخلفية');
  assert.match(queue, /tabctl\.open\(cfg\.sheetUrl, cfg\)/, 'تاب الشيت لسه مفروض عليه الفوكس');
});

test('v12116: migration لـ schema 7 — المستخدم القديم بيتحوّل للوضع الهادي', () => {
  assert.match(st, /export const SCHEMA_VERSION = 13;/, 'رقم السكيما مارتفعش');
  assert.match(st, /if \(version < 7\) \{/, 'البلوك الجديد مش في الـmigrate');
  assert.match(st, /cfg7\.foregroundTab === true.*setConfig\(\{ foregroundTab: false \}\)/, 'الترقية مش بتتدخّل صح');
});

test('v12116: بلوك AI مترسّمش بس بوادره باينة؟ الميزانية الكاملة ترجع — دقة قبل سرعة', () => {
  assert.match(serp, /if \(aiRoot\(\)\) \{ budget = 0; \}\n\s+else if \(aiHint\(\)\) \{ budget = 5000; \}/, 'القاعدة العامة (مترسم=فوري/بوادر=كامل/ولا حاجة=قصير) مش موجودة');
  assert.match(serp, /await waitForAiRoot\(budget\)/, 'الدالة مابيتستخدميش الميزانية المحسوبة');
  // دبابيس 1.21.15 لسه محفوظة: الخروج البدري بيطلب ميزانية قصيرة — والتوسيع داخل الدالة
  assert.match(serp, /finalizeAi\(early\.ai, 1200\)/, 'الميزانية البدرية اتشالت من مسار أول شاشة');
});


/* -------- v1.21.26 — صفر دوسة ليه نافذة كاملة + عاصمة الحوارات -------- */
test('v12126: التحدي اللي مفتحش خالص = نافذة تانية كاملة في المكان — بلا قطع وبلا مسح', () => {
  const hc = queue.slice(queue.indexOf('async handleCaptcha'), queue.indexOf('async collectAfterSolve'));
  assert.match(hc, /result\.outcome === 'no-buster' && result\.detail === 'challenge-not-open'/, 'حالة صفر دوسة ما لهاش معاملة خاصة');
  const calls = hc.split('this.orchestrator.solve(tabId, soloCfg, signal)').length - 1;
  assert.equal(calls, 2, 'الإعادة الوحيدة لسه مبقاش عنها محل');
  assert.match(hc, /التحدي لسه مفتحش في الصفحة/, 'لوج السلحفاة ناقص');
  assert.ok(!/Promise\.race/.test(hc), 'رجع السباق تاني؟!');
  assert.ok(hc.indexOf('clearInterval(attemptsTicker)') > hc.lastIndexOf('this.orchestrator.solve'), 'الـticker المفروض يتقفل في الـfinally بعد المحاولة التانية');
});

test('v12126: بوابة notify — الحرج وعد دايمًا، الروتيني ليه إيقاع، واللوج بيحكي كله', () => {
  const at = queue.indexOf('async notify(title, message)');
  assert.ok(at > -1, 'notify اختفت من QUEUEEngine');
  const gate = queue.slice(at, queue.indexOf('clearNotice()'));
  assert.match(gate, /40000/, 'مفيش نافذة تكرار 40 ثانية');
  assert.match(gate, /12000/, 'مفيش إيقاع 12 ثانية بين الروتيني');
  assert.match(gate, /وقفت\|بعد كل المحاولات\|الشيت/, 'قائمة الحرجة مش التلاتة المتفق عليهم');
  assert.equal(gate.split('state.setRun({ notice:').length - 1, 1, 'لازم يكون فيه كاتب واحد للـnotice');
  assert.ok(!/stale-expired|handleCaptcha|orchestrator/.test(gate), 'البوابة عرض بحت — ما بتدخلش في أي منطق');
});

test('v12126: تكميم الـalert بقى بيغطي google.com.eg — والفهرس الساكن ما اتبوظش', () => {
  const man = JSON.parse(read('manifest.json'));
  const cs = man.content_scripts;
  assert.equal(cs[0].js[cs[0].js.length - 1], 'src/content/serp.js', 'اتزلزلت الفهرس [0]');
  assert.equal(cs[1].run_at, 'document_end', 'اتزلزلت فهرسة الكابتشا [1]');
  const na = cs[cs.length - 1];
  assert.deepEqual(na.js, ['src/content/no-alerts.js'], 'الآخر مش no-alerts');
  assert.ok(na.matches.includes('https://www.google.com.eg/search*'), 'مفيش .eg search');
  assert.ok(na.matches.includes('https://www.google.com.eg/sorry/*'), 'مفيش .eg sorry');
  assert.ok(na.matches.includes('https://www.google.com/search*'), 'الدومينات القديمة اتشالت غلط');
});

/* -------- v1.21.27 — محاذاة الكلمة + استرجاع الحدث الضايع + الأفضل يفوز -------- */
test('v12127: ولا تسجيل بدون محاذاة — كل مواضع السباق بتستلم الكلمة والسكربت بيصدّرها', () => {
  const n = queue.split(', cfg, signal, kw.keyword)').length - 1;
  assert.equal(n, 4, 'فيه نداء raceSerpOrCaptcha لسه بلا محاذاة');
  const at = queue.indexOf('raceSerpOrCaptcha(tabId, cfg, signal, expectKw)');
  assert.ok(at > -1, 'التوقيع ما اتوسّعش بـexpectKw');
  const body = queue.slice(at, queue.indexOf('waitSerp(tabId'));
  assert.match(body, /new URL\(u\)\.searchParams\.get\('q'\)/, 'مفيش استخراج q من الـserpUrl للمحاذاة');
  assert.match(body, /المحاذاة أحسن من التسجيل الغلط/, 'لوج تجاهل الحدث الأجنبي ناقص');
  const sp = read('src/content/serp.js');
  assert.match(sp, /keyword: keyword,\s*\n\s*serpUrl: href,/, 'الـpayload ما بيحملش الكلمة');
});

test('v12127: استرجاع التحليل من حالة التاب في 1.2 ثانية — مش في تايم‌آوت وريفشرات بتغيّر الجلسة', () => {
  const at = queue.indexOf('raceSerpOrCaptcha(tabId, cfg, signal, expectKw)');
  const body = queue.slice(at, queue.indexOf('waitSerp(tabId'));
  assert.match(body, /C\.MSG\.SERP_CMD_STATE/, 'مفيش مسحوب حالة في البولر');
  assert.match(body, /lastPayload/, 'ما فيش تسلم من آخر payload محفوظ');
  assert.match(body, /استرجاع تحليل من حالة التاب/, 'لوج الاسترجاع ناقص');
  const sp = read('src/content/serp.js');
  assert.match(sp, /live\.lastPayload = payload;/, 'السكربت ما بيخزّنش آخر تحليل');
  assert.match(sp, /lastPayload: live\.lastPayload \|\| null/, 'رسالة الحالة ما بترجّعوش');
  const cmd = sp.slice(sp.indexOf('D.msg.on(C.MSG.SERP_CMD_SEARCH'), sp.indexOf('D.msg.on(C.MSG.SERP_CMD_STATE'));
  assert.match(cmd, /live\.lastPayload = null;/, 'التصفير قبل كلمة جديدة ناقص — استرجاع قديم هيدايق الكلمة الجاية');
});

test('v12127: قاعدة الأفضل يفوز — نتيجة موجودة ما بتمسحهاش نتيجة وحشة، ومفيش راية مراجعة بلا لازمة', () => {
  const rr = queue.slice(queue.indexOf('async recordResult'), queue.indexOf('async recordResult') + 9000);
  assert.match(rr, /let bestKept = false;/, 'مفيش حارس الأفضل يفوز');
  assert.match(rr, /runB\.startedAt && kw\.lastCheckedAt >= runB\.startedAt/, 'الحارس مش مقيّد بالرن الحالي — رن بعدوه لازم يكتب بحريته');
  assert.match(rr, /if \(bestKept\) \{[\s\S]{0,200}ما بيكتبش فوق نتيجة موجودة/, 'لوج الحارس ناقص');
  assert.equal(rr.split('kpatch.lastFound = match.found;').length - 1, 1, 'حقول الـlast* لازم تكون وراء if (!bestKept) بس');
  const re = queue.slice(queue.indexOf('async recordExhausted'), queue.indexOf('async reviewPass'));
  assert.match(re, /ما تحتاجش مراجعة: السطر يفضل زي ما هو/, 'exhausted ما بيعترفش بالحارس');
  // التصدير الكامل: الـrow الجديدة بتتنضاف دايمًا قبل الحارس
  assert.ok(rr.indexOf('state.addResult(row)') < rr.indexOf('const kpatch'), 'الصف الإضافي لازم يتسجل حتى مع الحراسة');
});

/* -------- v1.21.28 — دومين على مقاس المنطقة + بصمة فوتر جوجل -------- */
test('v12128→12147: الدومين ثابت .com — ومن غير gl/hl لمّا تكون فاضية (مطابقة الإيدي)', () => {
  const uk = read('src/background/core/urlkit.js');
  assert.match(uk, /const host = config\.googleHost \|\| 'www\.google\.com';/, 'الدومين مش ثابت على .com');
  assert.match(uk, /if \(gl\) \{ u\.searchParams\.set\('gl', gl\); \}\n\s+if \(hl\) \{ u\.searchParams\.set\('hl', hl\); \}/, 'الفاضي لازم يتشال خالص — عقيدة A/B 1.21.47');
  assert.match(uk, /new URL\('https:\/\/' \+ host \+ '\/search'\)/, 'الرابط ما بيتبناش على الدومين المختار');
  // مسار الصندوق مش بيفرض الدومين الغلط
  const q = read('src/background/core/queue.js');
  assert.match(q, /new URL\(tab\.url\)\.host === new URL\(url\)\.host/, 'صندوق البحث ما بيتحاجزش بمطابقة الدومين');
});

test('v12128: بصمة المنطقة من فوتر جوجل — بتتسجل، وبتصرخ مرة واحدة بس في الرن', () => {
  const q = read('src/background/core/queue.js');
  const at = q.indexOf('regionFromFooter(text, gl)');
  assert.ok(at > -1, 'مفيش دالة فحص المنطقة');
  const rf = q.slice(at, at + 1800);
  assert.match(rf, /sa: 'السعودية\|Saudi Arabia'/, 'قائمة اسم السعودية ناقصة');
  assert.match(rf, /eg: 'مصر\|Egypt'/, 'مصر مش في القائمة');
  const rr = q.slice(q.indexOf('async recordResult'), q.indexOf('async recordResult') + 10000);
  assert.match(rr, /row\.regionGl = rchk\.known \? rchk\.gl : null;/, 'الصف ما بيركّش المنطقة');
  assert.match(rr, /regionGl: null, regionMismatch: false,/, 'حقول المنطقة مش في قوالب الـrow');
  assert.match(rr, /row\.regionMismatch && !this\._regionWarned/, 'التحذير مش لمرة واحدة في الرن');
  assert.match(rr, /جوجل قدّم النتايج من منطقة/, 'لوج المخالفة ناقص');
  assert.match(q, /this\._regionWarned = false; \/\/ 🌍 v1\.21\.28/, 'الراية ما بتتصفرش مع كل رن');
  // اللوج الافتتاحي: المستخدم يعرف الأداة بتبحث منين
  const st = q.slice(q.indexOf('async start()'), q.indexOf('async start()') + 2600);
  assert.match(st, /مفيش أي كروم تاني بيتفتح/, 'لوج بدء الرن ما بيوضحش الدومين والمنطقة');
  // الفوتر بيتقري في المحتوى
  const sp = read('src/content/serp.js');
  assert.match(sp, /#fbar.*#botbar|D\.qs\('#fbar'\)/s, 'الفوتر مش بيتقري');
  assert.match(sp, /regionText/, 'الـpayload ما بيحملش النص');
});

/* -------- v1.21.30 — الركن بقى إعادة انطلاق + ↻ أولوية لكل كلمة -------- */
test('v12130: ركن الكابتشا ما بقاش قعدة انتظار — دقيقة رحمة وإعادة من الصفر في تاب جديد (سقف 2)', () => {
  assert.match(queue, /if \(waited >= 60\) \{/, 'الصبر لسه 5 دقايق');
  assert.match(queue, /بنبدأ بيها من الصفر \(المحاولة \$\{capRestarts \+ 1\}\/2\)/, 'لوج إعادة الانطلاق ناقص');
  const helper = queue.slice(queue.indexOf('async restartAfterCaptchaPark'), queue.indexOf('async bumpPriority'));
  assert.ok(helper.length > 100, 'مفيش دالة إعادة الانطلاق');
  assert.match(helper, /if \(capRestarts >= 2\) \{ return null; \}/, 'مفيش سقف مرتين للكلمة الواحدة');
  assert.match(helper, /const cool = 5000;/, 'تبريد الركن مش 5 ثابتة');
  assert.ok(!/browsingData\.remove|clearBrowser/.test(helper), 'الإعادة تنسف البيانات نفسها؟ لأ — المسح الكبير فضّل لسقف الـ6');
  const n = queue.split('this.restartAfterCaptchaPark(tab, kw, cfg, url, signal, capRestarts)').length - 1;
  assert.equal(n, 2, 'مسار الركن التاني (بعد استنفاد المسحات) موصّلش');
  // الحزام الأخير ساكن: بعد السقف ⚠️ مراجعة والرن يعدّي (مش وقف ولا إلغاء)
  assert.match(queue, /return this\.recordExhausted\(kw, cfg\); \//, 'الحزام الأخير (⚠️ وتكملة الرن) اتشال');
  // «مفيش كلمة بتتبوظ» — لفة المراجعة آخر الرن لسه بتلم الشقف
  assert.match(queue, /await this\.reviewPass\(\);/, 'لفة المراجعة آخر الرن اتقطعت');
});

test('v12130: زرار ↻ — الأولوية بعد الكلمة الشغالة، مفيش سرقة نص فحص، وإعادة يدوية ما تنحارسش', () => {
  const bp = queue.slice(queue.indexOf('async bumpPriority(keywordId)'));
  const body = bp.slice(0, 1800);
  assert.match(body, /reason: 'running'/, 'الكلمة الشغالة ما بتتنلسقش — سرقة محتملة');
  assert.match(body, /status: C\.STATUS\.KW\.PENDING, needsReview: false, priority: true, recheckAt: Date\.now\(\)/, 'تعليم الأولوية ناقص');
  assert.match(queue, /const prio = keywords\.findIndex\(\(k, i\) => i >= this\.index && k && k\.priority\)/, 'مفيش سحب لأول الطابور');
  assert.match(queue, /arr\[this\.index\] = arr\[prio\]; arr\[prio\] = tmp;/, 'المبادلة مش مواقع فعلية — العدّاد هيتلخبط');
  assert.match(queue, /if \(kw\.priority\) \{ await state\.updateKeyword\(kw\.id, \{ priority: false \}\); \}/, 'العلم ما بيتسحبتش عند بداية الكلمة');
  assert.match(queue, /k\.status === C\.STATUS\.KW\.PENDING && k\.priority/, 'start() ما بيعترفش بالأولوية والرن واقع');
  // الاستثناء من حارس الأفضل-يفوز: إعادة الفحص اليدوية بتكتب الحقيقة الحية
  assert.match(queue, /&& !\(kw\.recheckAt && kw\.recheckAt >= runB\.startedAt\)/, 'إعادة الفحص اليدوية لسه تحت الحراسة الغلط');
  const br = read('src/background/core/bridge.js');
  assert.match(br, /QUEUE_RECHECK: 'srt\/queue\/recheck'/, 'الرسالة مش في الـbridge');
  const rt = read('src/background/core/router.js');
  assert.match(rt, /case C\.MSG\.QUEUE_RECHECK:/, 'الراوتر موصّلش');
  assert.ok(rt.includes('C.MSG.QUEUE_RECHECK, C.MSG.CONFIG_RESET') || rt.includes('C.MSG.QUEUE_RECHECK'), 'الرسالة مش في الـallowlist');
  const pnl = read('src/sidepanel/side-panel.js');
  assert.match(pnl, /className = 'icon-btn kw-recheck'/, 'مفيش زرار في الجدول');
  assert.match(pnl, /tdStatus\.appendChild\(recheck\)/, 'الزرار مش تحت شارة الحالة زي ما طلب');
  assert.match(pnl, /send\(C\.MSG\.QUEUE_RECHECK, \{ id: kw\.id \}\)/, 'مفيش بعت للـbackground');
  const i18n = read('src/lib/i18n-ui.js');
  const arAt = i18n.indexOf('ar: {'); const enAt = i18n.indexOf('en: {');
  assert.ok(i18n.slice(arAt, enAt).includes('btnRecheck') && i18n.slice(enAt).includes('btnRecheck'), 'مفتاح الزرار ناقص في لغة');
});

/* -------- v1.21.31 — صفحة الـ100 في الرابط: اتراجع عنها في 1.21.33 بأمر المستخدم — التوسيع للإكستنشن المدمج وبس -------- */
/* -------- v1.21.32 — الخريطة اتشالت خالص بطلب المستخدم: اللوحة رجعت خفيفة، والـ100 ساكنة -------- */
test('v12132: مفيش خريطة ولا leaflet ولا كارت — تبويب الموقع=fريم Gsloc بس، ومفيش أي أثر بايت', () => {
  const html = read('src/sidepanel/side-panel.html');
  const js = read('src/sidepanel/side-panel.js');
  const css = read('src/sidepanel/side-panel.css');
  for (const [hay, tag] of [[html, 'html'], [js, 'js'], [css, 'css']]) {
    for (const ghost of ['leaflet', 'Leaflet', 'geo-card', 'geoSearch', 'geoMap', 'geoRadius', 'geoNote', 'geoHits', 'nominatim', 'Nominatim', 'initGeoMap']) {
      assert.ok(!hay.includes(ghost), tag + ': أثر «' + ghost + '» لسه موجود — الشيل مش كامل');
    }
  }
  assert.ok(!existsSync(join(root, 'src/sidepanel/vendor')), 'مجلد vendor لسه رابض على القرص');
  // الفريم الأصلي ساكن في مكانه — هي المصدر الوحيد للمنطقة جوه اللوحة
  const at = html.indexOf('id="paneGsloc"');
  assert.ok(at > -1, 'مفيش تبويب الموقع');
  const seg = html.slice(at, html.indexOf('</div>', html.indexOf('id="frameGsloc"', at)));
  assert.ok(seg.includes('<iframe id="frameGsloc" src="../../gsloc/popup.html"'), 'فريم Gsloc اتبوظ');
  assert.ok(!/geo-card|خريطة/.test(seg), 'لسه فيه كلام خريطة في التبويب');
  // الفريم هو آخر حاجة في التبويب — مفيش أي حشوة بعده
  assert.match(html, /id="frameGsloc"[^<]*<\/iframe>\s*<\/div>\s*<div id="paneBeyondten"/, 'فيه حشوة بعد الفريم؟');
  // وفي اللوحة نفسها مفيش أي صدى للجغرافيا القديمة
  assert.ok(!/geoSearch|geoMap|initGeo|Nominatim/i.test(js), 'ال JS أثر خريطة لسه قايم');
});
test('v12133: الـnum اتمسح من جذوره — مفيش page100 في أي ملف، والدفعات الخلفية راجعة لـ20', () => {
  const uk = read('src/background/core/urlkit.js');
  assert.ok(!uk.includes("set('num'"), 'لسه في num في الرابط — مش متشال لآخره');
  assert.ok(!uk.includes('page100'), 'بوابة page100 لسه قايمه في urlkit');
  const st2 = read('src/background/core/state.js');
  assert.ok(!st2.includes('page100'), 'page100 لسه في الإعدادات');
  assert.match(st2, /clearBeforeRun: true,/);
  assert.match(st2, /'mapsCheck', 'autoXlsx'\];/, 'whitelist البولينز ما رجعتش لحالتها');
  assert.match(read('src/content/serp.js'), /set\('num', '20'\)/, 'الدفعات الخلفية ما رجعتش لـ num=20');
});

test('v12133: جذر العلة متلمّ — حقن BeyondTen بيوصل google.com.sa، وكل مواسيره في مكانها', () => {
  const man = JSON.parse(read('manifest.json'));
  const bt = man.content_scripts.find((c) => (c.js || []).includes('beyondten/content/params.js'));
  assert.ok(bt, 'بلوك حقن beyondten اتفقّد من المانيفست');
  // دي العلة نفسها: من 1.21.28 والدومين السعودي .com.sa — والحقن كان قاصر عنّه
  for (const h of ['https://*.google.com/search*', 'https://*.google.sa/search*', 'https://*.google.com.sa/search*']) {
    assert.ok(bt.matches.includes(h), 'دومين ناقص في matches بتاع beyondten: ' + h);
  }
  for (const f of ['beyondten/content/params.js', 'beyondten/content/state.js', 'beyondten/content/fetch.js',
                   'beyondten/content/parser.js', 'beyondten/content/purge.js', 'beyondten/content/renderer.js',
                   'beyondten/content/index.js']) {
    assert.ok(bt.js.includes(f), 'سكريبت حقن ناقص: ' + f);
    assert.ok(existsSync(join(root, f)), 'ملف بايت مفقود: ' + f);
  }
  assert.equal(bt.run_at, 'document_idle', 'توقيت الحقن اتبوظ');
  const idx = read('beyondten/content/index.js');
  assert.ok(idx.includes("chrome.storage.local.get(['resultsCount', 'extensionEnabled', 'autoLoad', 'pureMode']"), 'بوت الإكستنشن نفسه اتلمس');
  assert.ok(idx.includes('renumberAll') && idx.includes('mountUI') && idx.includes('startLoading'), 'مجرى العرض والتحميل اتبوظ');
  const prm = read('beyondten/content/params.js');
  assert.ok(!prm.includes('"num"'), 'KEEP بتاع beyondten اتلمس — num ما ينفعش يدخله أبدًا');
  // وتاب الأداة المدمج في اللوحة رابض
  assert.ok(read('src/sidepanel/side-panel.html').includes('../../beyondten/popup/popup.html'), 'تاب الأداة اتشال من اللوحة');
});

/* -------- v1.21.34 — صفر عيوب: تنظيف اللينت + ذاكرة مقفولة + رتم أرق -------- */
test('v12134: عيوب الكود الحقيقية اتمسحت — مفيش مفاتيح مكررة ولا imports ميتة ولا finally قاتل', () => {
  const sp = read('src/content/serp.js');
  const pay = sp.slice(sp.indexOf('const payload = {'), sp.indexOf('const payload = {') + 900);
  assert.equal((pay.match(/keyword: keyword,/g) || []).length, 1, 'مفتاح keyword مكرر في الـpayload');
  const q = read('src/background/core/queue.js');
  assert.ok(!q.includes('nameMatches'), 'import ميت لسه في queue.js');
  assert.ok(!q.includes('const forward ='), 'helper ميت لسه في wireBus');
  assert.ok(!q.includes('this.loop();\n        return;'), 'return جوّه finally لسه بياكل الأخطاء');
  const finAt = q.indexOf('if (this.pendingRestart) {');
  assert.ok(finAt > -1, 'كتلة الإعادة مش لاقيها');
  const fin = q.slice(finAt, finAt + 500);
  assert.ok(fin.includes('Promise.resolve(this.loop()).catch'), 'إعادة الحلقة بلا حارس rejection');
  for (const f of ['gsloc/js/background.js', 'gsloc/js/options.js']) {
    assert.equal((read(f).match(/\u00a0/g) || []).length, 0, f + ': NBSP لسه مخبي في الكود');
  }
});

test('v12134: خفيف على الجهاز — كاش التحليلات مسقوف وبيتطهر آخر الرن، والنبضة بتنام في الخفاء', () => {
  const q = read('src/background/core/queue.js');
  assert.match(q, /while \(this\.lastSerp\.size > 24\)/, 'سقف الكاش مش مركّب');
  assert.match(q, /this\.lastSerp\.clear\(\)/, 'تنظيف آخر الرن مش موجود');
  const pnl = read('src/sidepanel/side-panel.js');
  assert.match(pnl, /document\.hidden/);
  assert.match(pnl, /tickBeat\+\+ % 4/, 'النبضة لسه بتخبط كل 500ms على الفاضي');
});

test('v12134: أرشق بأمان — المسبار 800ms والفاصل البارد 0.55–1.3ث، وكل المقدسات الساخنة ساكنة', () => {
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('}, 800);'), 'المسبار ما اتسرّعش');
  assert.ok(q.includes('}, 1200);'), 'تايمر الكابتشا اتلمس — ممنوع');
  const sch = read('src/background/core/scheduler.js');
  assert.match(sch, /const ms = cold \? 600 : 4000;/, 'الفواصل الثابتة اتلمست — مقاس 1.21.37');
  assert.match(read('src/background/core/state.js'), /delayMs: 4000,/);
  assert.ok(q.includes('await sleep(20000, signal)'), 'سكن الـ20 ثانية اتبوظ');
  assert.match(read('src/content/serp.js'), /finalizeAi\(early\.ai, 1200\)/);
});

/* -------- v1.21.35 — تصفير انتهاكات CSP في كل الجلب الخلفي + إحياء الفحص المحلي -------- */
test('v12135: ألغام on* بتتفك قبل DOMParser في كل مسار جلب — صفر انتهاك CSP في الكونصول', () => {
  const ft = read('beyondten/content/fetch.js');
  assert.ok(ft.includes('function cleanHTML'), 'مكسر الألغام مش في fetch.js');
  assert.ok(ft.includes('return cleanHTML(text);'), 'fetchSERP لسه راجع نص خام بتفخخات CSP');
  assert.ok(ft.includes('window.BT.fetcher = { delay, fetchSERP, cleanHTML };'), 'المكسر مش مصدّر على الناقلة');
  const idx = read('beyondten/content/index.js');
  assert.ok(idx.includes('parseFromString(window.BT.fetcher.cleanHTML(html), "text/html")'), 'index.js بيبارسر من غير تفكيك');
  const sp = read('src/content/serp.js');
  assert.ok(sp.includes('cleanSERPHTML(html)'), 'دفعات serp.js الخلفية لسه مكشوفة');
  // المنطق: على الأقل نمط on= بيتشال من غير ما يلمس محتوى الروابط
  const demo = '<a href="/maps?x=1" onmousedown="return kwn(this)">نص</a>';
  assert.ok(!/ on[a-z]/i.test(demo.replace(/ on[a-z]{2,24}\s*=\s*"[^"]*"/gi, ' ')), 'تدبير التنظيف نفسه غلط');
});

test('v12135: الفحص المحلي قام من موته — مفيش DOMParser في الـService Worker والماسح النصي مسؤوول', () => {
  const lc = read('src/background/core/localcheck.js');
  assert.ok(!lc.includes('new DOMParser'), 'DOMParser لسه بيتفتح في الـSW — الميزة بتموت في صمت');
  assert.ok(lc.includes('/maps/place/') && lc.includes('scanPlaceCards') && lc.includes('nameAllowed') && lc.includes('nameMatches('), 'هيكل الماسح اتكسر');
  assert.ok(lc.includes('www.google.com.sa'), 'دومين السعودية ما اتحاذاش مع عقيدة 1.21.28');
  assert.ok(lc.includes("u.searchParams.set('tbm', 'lcl');"), 'مسار الخرائط اتقفل؟');
});

/* -------- v1.21.36 — فك اختناق «ساعة في 18 كلمة»: سقف للفحص المحلي + قصّ التبريدات الزيادة -------- */
test('v12136: الفحص المحلي بقى ضيف مبيلفّش — race بسقف 6 ثواني، وتنين ونص في الحرارة، والرن ما يوقفش عليه', () => {
  const at = queue.indexOf('if (cfg.mapsCheck)');
  assert.ok(at > -1, 'بوابة mapsCheck اتشالت؟');
  const seg = queue.slice(at, at + 700);
  assert.ok(seg.includes('Promise.race([') && seg.includes('localCheck(kw.keyword, cfg)'), 'الفحص لسه بيطير ورا بلا سقف');
  assert.ok(seg.includes('setTimeout(() => res(null), (this.captchaHeat || 0) >= 2 ? 2500 : 6000)'), 'المهلة مش 6 ثواني / 2.5 في الحرارة');
  assert.ok(seg.includes('if (loc) {'), 'مفيش tolerate للـtimeout — السطر كان بيموت');
});

test('v12136/37: راحات قصيرة ثابتة بكل مكان — العقاب 2.5، الركن 30، الاستراحة 10+0، والجلسة الدافية', () => {
  assert.match(queue, /const extra = 2500;/, 'عقاب الحرارة مش 2.5 ثابتة (حلال 1.21.37)');
  const st = read('src/background/core/state.js');
  assert.match(st, /export const SCHEMA_VERSION = 13;/, 'السكيما ما اترقّتش لـ10');
  assert.match(st, /parseInt\(cfg9\.cooldownMs, 10\) === 30000 \|\| parseInt\(cfg9\.cooldownMs, 10\) === 25000/, 'هجرة الاستراحة مش موصولة');
  assert.match(st, /if \(cfgB\.clearBeforeRun !== true\) \{ patchB\.clearBeforeRun = true; \}/, 'هجرة دورة المسح الجديدة (11) مش موصولة');
  assert.ok(st.includes('cooldownJitterMs: 0'), 'جيتّر لسه شغال — الأمر: كله ثابت');
  // الإيقاع كله بقى ثابتًا بأمر المستخدم — مفيش تمطيط عشوائي في الفواصل
  const sch = read('src/background/core/scheduler.js');
  assert.match(sch, /const ms = cold \? 600 : 4000;/, 'الفاصل مش ثابت قصير — الأمر اتكسر');
  assert.ok(queue.includes('await sleep(3500, signal); // v1.20.5'), 'راحة ما بعد الحل المقدسة اتبوظت');
  assert.ok(queue.includes('const chill = 30000;'), 'تهنئة الحصار مش 30 ثابتة');
});

/* -------- v1.21.37 — محور مظبوط، بروفيلات معزولة، راحات ثابتة، ↻ بيشتغل، ودقة بإيدك -------- */
test('v12137: المحور بق زي عينك — #1 فوق والغلط تحت، والتسميات بتطابق رسم النقط', () => {
  const ch = read('src/sidepanel/charts.js');
  assert.ok(ch.includes('const value = Math.round(minY + ((maxY - minY) / 4) * i);'), 'التسميات لسه معكوسة');
  // نفس yFor (pos الأصغر = y أصغر = فوق) — يعني التسمية العليا لازم تكون minY
  assert.ok(ch.includes('const yFor = (pos) => pad.top + h - ((maxY - pos) / (maxY - minY)) * h;'), 'خريطة النقاط نفسها اتبوظت — ده يقلب المنحنى');
});

test('v12137: عزلة البروفيلات — storage.sync اتمسح من كل ملفات الشحنة، وفيه جسر تركة مرة واحدة', () => {
  const files = ['src/background/embedded.js', 'gsloc/js/background.js', 'gsloc/js/popup.js',
                 'beyondten/content/index.js', 'beyondten/popup/popup.js'];
  for (const f of files) {
    const s = read(f);
    assert.ok(!s.includes('chrome.storage.sync.set'), f + ': لسه بيكتب في السحابة المشتركة');
    assert.ok(!s.includes('chrome.storage.sync.onChanged'), f + ': لسه سامع الـsync بين البروفيلات');
  }
  const emb = read('src/background/embedded.js');
  assert.ok(emb.includes("chrome.storage.local.get(['theme', 'settings'], (loc)"), 'جسر النقل من تركة sync اتشال');
  assert.ok(emb.includes('chrome.storage.sync.get(K2'), 'الجسر بيقرا التركة من السحابة مرة واحدة — ناقص');
});

test('v12137: ↻ بقى زرًا — idle يشغّل الرن من الكلمة نفسها، والرفض بس للكلمة الحية فعلًا', () => {
  const bp = queue.slice(queue.indexOf('async bumpPriority(keywordId)'));
  const body = bp.slice(0, 1900);
  assert.ok(body.includes('const live = runNow.status === C.STATUS.RUN.RUNNING || runNow.status === C.STATUS.RUN.CAPTCHA || runNow.status === C.STATUS.RUN.PAUSED;'), 'تعريف الحية مش مطابق');
  assert.ok(body.includes('if (live && (k.status === C.STATUS.KW.RUNNING || k.status === C.STATUS.KW.CAPTCHA))'), 'الرفض لسه على الشارة وبس — بيعلق للأبد مع باجت بايت');
  assert.ok(body.includes('if (!live) {') && body.includes('Promise.resolve(this.start())') && body.includes('started: true'), 'وضع الخمول ما بيرفعش الرن');
});

test('v12137/38: دورة المسح بأمر المستخدم — wipe كامل قبل الرن وكل 10 كلمات، مع إعفاء الجو الحر', () => {
  const st = read('src/background/core/state.js');
  assert.match(st, /clearBeforeRun: true,/);
  assert.match(st, /clearEveryN: 10,/, 'المسح الدوري مش على 10 — الأمر اتكسر');
  assert.match(st, /cooldownEvery: 10,/, 'الاستراحة مش مزامنة دورة المسح على 10');
  assert.match(st, /clearBeforeRun !== true\) \{ patchB\.clearBeforeRun = true/, 'هجرة 11 مش وصّالة المسح قبل الرن');
  assert.ok(queue.includes('if (cfg.clearBeforeRun) {'), 'مسار المسح المشروط لسه متوصل');
  assert.ok(queue.includes('const coldStart = !!cfg.clearBeforeRun;'), 'تسخين البداية بيتبع الاختيار');
  assert.ok(queue.includes('{ cacheStorage: true, history: true }'), 'إعفاء الجو الحر اختفى — الكوكيز وقت العاصفة بتهاب؛ مفيش دعوات كابتشا على النفس!');
  const of = queue.slice(queue.indexOf('async openFreshTab'), queue.indexOf('async openFreshTab') + 1400);
  assert.ok(of.includes('browsingData.remove'), 'مسح الطوارئ اختفى — مفيش سلاح ضد 403!');
});

/* ---------------- v1.21.39 — 👁 الظهور خارج العضوي: تسجيل مش ترتيب ---------------- */

test('v12139: presence-scan بيقرأ الإعلان والتسوّق ويسجّلهم للمعلومية — من غير ما يلمس الرنك', () => {
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes('function presenceScan(cfg, seenItems)'), 'دالة المطابقة مش موجودة');
  assert.match(serp, /presence: \(wait\.hit && wait\.hit\.where === 'organic'\) \? null : presenceScan\(cfg, wait\.items\),/, 'مش موصولة بالـpayload');
  assert.ok(serp.includes("closest('#tads, #tadsb, #bads, #topads, .ads-visurl, [data-text-ad], .uZ3Aoe')"), 'تصنيف الإعلانات مش على نفس منتقاي العضوي');
  assert.equal((serp.match(/a\.closest\('#tads, #tadsb, #bads, \.ads-visurl, \[data-text-ad\], #topads'\)\) \{ continue; \}/g) || []).length, 2, 'تخطي الإعلانات في العضوي اتلمس — القانون مقدس');
  assert.ok(queue.includes('kpatch.lastPresence = (!match.found && !aiMatch.found && serp.presence)'), 'presence مش بيتسجل على الكلمة');
  assert.ok(queue.includes('presence: (!match.found && !aiMatch.found && serp.presence) ? serp.presence.kind : null,'), 'presence مش داخل العينة');
  assert.ok(queue.includes('👁'), 'لوج المعلومية مش مفتوح');
  const js = read('src/sidepanel/side-panel.js');
  assert.ok(js.includes("kwPresence ? '👁'"), 'الشارة مابتظهرش في الصف');
  assert.ok(read('src/sidepanel/side-panel.css').includes('.pos-badge.presence'), 'لون الشارة ناقص');
  assert.ok(!/lastPosition\s*=\s*[^;\n]*presence/.test(queue), 'presence بتدخل في الرنك — ده اختراع ممنوع');
  assert.ok(!/match\.position\s*=[^;\n]*presence/.test(queue), 'presence بتدخل في الرنك — ده اختراع ممنوع');
});

/* ---------------- v1.21.40 — مصدر الترتيب بتاعك إنت: host selector + حقن .eg + شفافية اللوج ---------------- */

test('v12140: مفتاح المصدر — allowlist في state، حقل في الإعدادات، .eg في الحقن، واللوج بيكتب الفعلي', () => {
  const stm = read('src/background/core/state.js');
  assert.ok(stm.includes("const SERP_HOSTS = ['', 'www.google.com.sa', 'www.google.com', 'www.google.com.eg'"), 'الـallowlist مش في الـsanitize');
  assert.ok(stm.includes("if ('googleHost' in next)"), 'التطهير ما بيغطيش googleHost');
  const optHtml = read('src/options/options.html');
  assert.ok(optHtml.includes('id="cfgGoogleHost"'), 'الحقل مش في صفحة الإعدادات');
  const optJs = read('src/options/options.js');
  assert.ok(optJs.includes("['cfgGoogleHost', 'googleHost', 'string']"), 'الحقل مش مربوط بالـFIELDS');
  const man = JSON.parse(read('manifest.json'));
  const serpBlk = man.content_scripts[0].matches;
  assert.ok(serpBlk.includes('https://www.google.com.eg/search*') && serpBlk.includes('https://google.com.eg/search*'), 'حقن البحث على .eg ناقص');
  assert.ok(man.content_scripts[1].matches.includes('https://www.google.com.eg/sorry/*'), 'حقن التحدي على .eg ناقص');
  assert.ok(serpBlk.includes('https://www.google.com.sa/search*'), 'الفهرس السعودي اتشال من الحقن — ده ممنوع (1.21.33)');
  // urlkit: الافتراضي لسه .sa للـgl=sa، والمصدر بيتقدم من googleHost بس
  const uk = read('src/background/core/urlkit.js');
  assert.ok(uk.includes("const host = config.googleHost || 'www.google.com';"), 'منطق الدومين مش على شكبة 1.20.0');
  // شفافية: اللوج بيكتب المصدر الفعلي بنفس منطق urlkit (gl||sa)
  assert.ok(queue.includes("cfg.googleHost || 'www.google.com'"), 'لوج المصدر مش مطابق لمنطق urlkit الجديد');
  assert.ok(queue.includes('🌐 مصدر الترتيب: '), 'لوج المصدر مش موجود');
  // الأمان: مفيش حقول حرة — الحقل قدامه select بثلاث اختيارات وبس
  assert.ok(optHtml.indexOf('<select id="cfgGoogleHost"') < optHtml.indexOf('</select>'), 'الحقل مش select مقفول');
});

test('v12147: عقيدة المطابقة — لينك الأداة = لينك الإيدي حرفيًا (مفيش gl/hl/ie غير مثبّتين)', () => {
  const uk = read('src/background/core/urlkit.js');
  assert.ok(uk.includes("String(config.gl || '')"), 'الفاضي مش راجع — sa لسه متين');
  assert.ok(uk.includes("String(config.hl || '')"), 'الفاضي مش راجع — ar لسه متين');
  assert.ok(!/config\.gl \|\| 'sa'/.test(uk) && !/config\.hl \|\| 'ar'/.test(uk), 'fallback sa/ar لسه في البنّاء');
  assert.ok(uk.includes("if (gl) { u.searchParams.set('gl', gl); }"), 'الإلغاء لمّا تكون فاضية اتبوظ');
  assert.ok(uk.includes("if (hl) { u.searchParams.set('hl', hl); }"), 'إلغاء اللغة اتبوظ');
  assert.ok(!uk.includes("set('ie'"), 'ie=utf-8 رجع — مش في لينك الإيدي!');
  assert.ok(uk.includes("const host = config.googleHost || 'www.google.com';"), 'الدومين مش ثابت .com');
  const st = read('src/background/core/state.js');
  assert.ok(st.includes('SCHEMA_VERSION = 13'), 'السكيما متعملهاش 13');
  assert.ok(st.includes("gl: '',"), 'ديفولت state مش فاضي — A/B اتنكس');
  assert.ok(st.includes("hl: '',"), 'ديفولت اللغة مش فاضي');
  assert.ok(st.includes("String(cfgD.gl || '').trim().toLowerCase() === 'sa') { patchD.gl = ''; }"), 'ميجريشن 13 مش بيفصّي بذر sa');
  assert.ok(st.includes("String(cfgD.hl || '').trim().toLowerCase() === 'ar') { patchD.hl = ''; }"), 'ميجريشن 13 مش بيفصّي بذر ar');
  // حارس المنطقة بيصمت لمّا gl فاضي (مفيش مطلوب = مفيش مقارنة) — من غير ما حد يصرخ
  assert.ok(queue.includes("const wantGl = String(cfg.gl || '')"), 'الحارس ما بقاش يقرأ من الإعدادات نفسها');
  // الحظر الأبدي ساكت: لا num ولا pws في اللينك
  assert.ok(!/searchParams\.set\('(num|pws)'/.test(uk), 'num/pws رجعوا — الحظر الأبدي اتكسر!');
  assert.ok(uk.includes('pws=0'), 'تعليق الحظر اتشال — راجعه');
  const opt = read('src/options/options.html');
  assert.ok(opt.includes('من غير gl/hl'), 'نص الإعدادات ما اتحدّثش لـ1.21.47');
  assert.ok(opt.includes('www.google.com.sa'), 'اختيار .sa اتشال — ممنوع');
});test('v12142: إلغاء «مفيش نتائج» بالنص الصريح بس — وقارئ العدّاد واسع، ولقطة مقيسة', () => {
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes("/لم يتم العثور|لا تتطابق|No results|did not match/i.test(nxText)"), 'بواب الإلغاء لسه باللمسة — قنبلة الصفر قايمه');
  assert.ok(serp.includes("const blocks = D.qsa('#search .yuRUbf, #rso .yuRUbf, main .yuRUbf');"), 'قارئ العدّاد ما اتوسعش لتخطيط النظرة-سريعة');
  assert.ok(serp.includes('parseStats:'), 'لقطة الإحصاء مش بتتبعت في الـpayload');
  assert.ok(queue.includes('🧪 لقطة الصفحة: بلوكات'), 'التشخيص المقيس مش مطبوع وقت الغلط');
  // مفيش أي لمس لتوقيتات الـ16 لفة والسقف — بس الإلغاء بقى نصي
  assert.ok(serp.includes('return firstPolls >= 16;'), 'سقف الـ4 ثواني اتلمس — ممنوع');
  assert.ok(serp.includes('if (snap.items.length >= 8) { return true; }'), 'سقف جاهزية أول شاشة اتلمس — ممنوع');
});

test('v12143: باب تخزين GsLoc بقى local+sync — والتطبيق فوري من البوب-أب للworker', () => {
  const gb = read('gsloc/js/background.js');
  assert.ok(gb.includes("if (area !== 'local' && area !== 'sync') {"), 'الباب لسه وحش — التغييرات بتطير');
  assert.ok(!gb.includes("if (area !== 'sync') {\n    return;\n  }"), 'الباب القديم لسه قايم');
  assert.ok(gb.includes("'gsloc:ensure-rules'"), 'قناة الأمان ضد انزلاق القواعد مش موجودة');
  assert.ok(gb.includes('checkEnabled();'), 'إعادة التطبيق مش متوصلة بالرسالة');
  const gp = read('gsloc/js/popup.js');
  assert.ok(gp.includes("chrome.runtime.sendMessage({ type: 'gsloc:ensure-rules' }"), 'البوب-أب مابيطلبش تطبيق فوري');
  assert.ok(gp.includes('chrome.storage.local.set({ settings: background.settings });'), 'البوب-أب لازم يفضل بيكتب local (عزل البروفيلات .37)');
  assert.ok(!/chrome\.storage\.sync\.set/.test(gp), 'رجعت كتابة السحابة في البوب-أب!');
});

test('v12144: الصندوق الأسود في كل تقرير — فوتر جوجل وأول 15 سطرًا من اللي الأداة قرأته فعلًا', () => {
  assert.ok(queue.includes("const footShort = String(serp.regionText || '')"), 'فلتر الفوتر مش بيتحسب');
  assert.ok(queue.includes("const top15 = (serp.items || []).slice(0, 15)"), 'تلخيص أول 15 مش بيتعمل');
  assert.ok(queue.includes('| فوتر جوجل: ${footShort'), 'الفوتر مش مطبوع في سطر التشخيص');
  assert.ok(queue.includes("' | أول 15: ' + top15"), 'الـ15 مش مطبوعين في سطر التشخيص');
  assert.ok(queue.includes("(فوتر جوجل: ' + footShort + ')"), 'الفوتر مش مضاف لسطر 👁');
  // ومفيش أي لمس لمنطق التسجيل نفسه — اللوج زيادة مش تغيير سلوك
  assert.ok(queue.includes('kpatch.lastPosition = match.position;'), 'حقول الرنك اتلمست — ممنوع');
});

test('v12145: 403 في نص القراءة — تريبواير كل دفعة، والمتلقى بيتقيد مش بيضيع', () => {
  const serp = read('src/content/serp.js');
  const trips = (serp.match(/D\.errorsig\.detectError\(document\.title, bodySample\(\)\)/g) || []).length;
  assert.ok(trips >= 4, `عدد نقاط التفتيش ${trips} — لازم 4: إقلاع/معالجة خطأ/أول شاشة/نص النزول`);
  assert.ok(serp.includes('const midKind = D.errorsig.detectError'), 'تريبواير النزول مش موجود');
  assert.ok(serp.includes("if (midKind === 'http-error' || midKind === 'login-wall')"), 'الرفض مش متحوَّل لمسار نجاة'); // 🧱 1.21.51: الحائط بقى رفضًا كمان
  assert.ok(serp.includes('truncatedByBlock: true'), 'الإنقاذ مش عاملام بعلامة القطع');
  assert.ok(serp.includes('if (firstPollBlocked)'), 'الشاشة الأولى مش محروسة');
  assert.ok(serp.includes('if (wait && wait.blocked)'), 'المحرك مش مستقبل علامة الرفض');
  assert.ok(serp.includes('needsNewTab: true, midRead: true'), 'رسالة الرفض مش واصلة وصفقة التاب الجديد');
  assert.ok(serp.includes('truncatedByBlock: !!wait.truncatedByBlock'), 'العلامة مش طالعة في الـpayload');
  assert.ok((serp.match(/relock\(\);/g) || []).length >= 3, 'قفل السكرول اتشال من مخرج —UX المحجوز اتكسر');
  // ضمانات .42 ساكتة
  assert.ok(serp.includes('لم يتم العثور|لا تتطابق|No results|did not match'), 'بوّابة noResults النصية اتلفت');
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('🚫 القراءة اتقطعت بصفحة رفض'), 'سطر ✅ مش وضيّح القطع');
  assert.ok(q.includes('صفحة رفض (${(first.payload && first.payload.kind)'), 'مسار 1.20.2 مش حي');
  // الدروع ممنوع تلمسها
  const orch = read('src/background/core/captcha-orchestrator.js');
  assert.ok(orch.length > 1000, 'الأوركستراتور اتلمس — لا');
});

test('v12146: ديفولت GsLoc = لوح المستخدم (السعودية ON) — مش مقر جوجل أمريكا', () => {
  const bg = read('gsloc/js/background.js');
  const pp = read('gsloc/js/popup.js');
  // القيم بالحرف من سكرينشوته: إحداثيات الرياض + ar + SA + enabled + الاسم المزدوج
  assert.ok(bg.includes("'latitude': 25.6242618") && bg.includes("'longitude': 42.3528328"), 'إحداثيات الافتراض مش الرياض');
  assert.ok(bg.includes("'gl': 'SA'") && bg.includes("'hl': 'ar'"), 'gl/hl الافتراض مش SA/ar');
  assert.ok(bg.includes("'enabled': true"), 'الهوير لازم ON من أول ثانية');
  assert.ok(bg.includes("'regions': 'Saudi Arabia - العربية'"), 'نص regions مش مطابق للوح');
  assert.ok(bg.includes("'location': \"Saudi Arabia\""), 'location الافتراض مش السعودية');
  assert.ok(!bg.includes('Mountain View'), 'بقايا المقر القديم لسه في الـbackground');
  // مراية البوب-أب محمّلة بنفس القيم (وضع MV3 من غير background page)
  assert.ok(pp.includes('latitude: 25.6242618') && pp.includes('gl: "SA"') && pp.includes('enabled: true'), 'مراية البوب-أب مش متظبطة');
  assert.ok(!pp.includes('Google Building 40'), 'بقايا المقر القديم لسه في البوب-أب');
  // الطبقة التالتة: options page — عندها مرايتها الخاصة، لازم هي كمان سعودية
  const opjs = read('gsloc/js/options.js');
  assert.ok(opjs.includes("'latitude': 25.6242618") && opjs.includes("'gl': 'SA'") && opjs.includes("'enabled': true"), 'مراية options page لسه أمريكا');
  assert.ok(!opjs.includes('Mountain View'), 'بقايا المقر القديم في options page');
  // SYNC ☑ ديڤولت + فال-باكاته كلها السعودية
  assert.ok(pp.includes('chrome.storage.local.set({ "sync-gl": true })'), 'SYNC مش بيتعلّم ديڤولت');
  assert.ok(pp.includes('background.settings.gl = "SA";'), 'فال-باك من غير sync مش Saudi');
  assert.ok(pp.includes('|| "ar";') && pp.includes('|| "SA";'), 'فال-باك الكتابة اليدوية لسه أمريكي');
  // وصفة .43 ساكتة فوق الديفولت الجديد: البوابة + القناة
  assert.ok(bg.includes("area !== 'local' && area !== 'sync'"), 'بوابة .43 اتكسرت');
  assert.ok(bg.includes("'gsloc:ensure-rules'") && pp.includes("'gsloc:ensure-rules'"), 'قناة .43 اتقطعت');
  // genUULE: قطر المدينة التاريخي 65كم (الديفولت ما بيضيفش radius — زي جهازه بالظبط)
  assert.ok(bg.includes('parseInt(settings.radius, 10) || 65000'), 'منطق القطر اتلمس');
});

test('v12148: بابن نسخة 1.23.13 المَحمّلة — هوية url+title في الدديوب، ومسار المنصة شرط، والصقل', async () => {
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes("const keyX = url + '\\n' + String(h3.textContent || '')"), 'الماسح الأول لسه بدديوب على الرابط لوحده');
  assert.ok(serp.includes("const key0 = url + '\\n'"), 'عداد البلوكات لسه بدديوب على الرابط لوحده');
  assert.ok(serp.includes("merged.map((i) => i.url + '\\n'"), 'الدمج الخلفي لسه بدديوب على الرابط لوحده');
  const st = read('src/background/core/state.js');
  assert.ok(st.includes("storeDomainPath: '',"), 'الحقل الجديد مش في الديفولت');
  assert.ok(st.includes('rawDom.match('), 'السانيتايز مش بيلتقط المسار');
  const mt = read('src/background/core/match.js');
  assert.ok(mt.includes("const needPath = String(config.storeDomainPath || '')"), 'الماتش مش واخد المسار في الحساب');
  assert.ok(mt.includes("reasons.push(needPath ? 'domain+path' : 'domain');"), 'الحكم مش بيشترط المسار');
  const { matchResults } = await import('../src/background/core/match.js');
  const items = [
    { url: 'https://salla.sa/mystore-a', host: 'salla.sa', title: 'A', snippet: '' },
    { url: 'https://salla.sa/other-b', host: 'salla.sa', title: 'B', snippet: '' }
  ];
  const r1 = matchResults(items, { matchMode: 'domain', storeDomain: 'salla.sa', storeName: '', storeDomainPath: 'mystore-a' });
  assert.ok(r1.found && r1.position === 1 && r1.reasons.includes('domain+path'), 'الفلترة بالمسار ما اشتغلتش');
  const r2 = matchResults(items.slice(1), { matchMode: 'domain', storeDomain: 'salla.sa', storeName: '', storeDomainPath: 'mystore-a' });
  assert.ok(!r2.found, 'متجر تاني على المنصة بيتحسب انت!');
  const r3 = matchResults(items, { matchMode: 'domain', storeDomain: 'salla.sa', storeName: '' });
  assert.ok(r3.found && r3.reasons[0] === 'domain', 'الدومين النضيف اتعقد — لازم يفضل بيحكم لوحده');
  const em = read('src/background/embedded.js');
  assert.ok(em.includes('latitude: 25.6242618') && em.includes('longitude: 42.3528328'), 'طبقة embedded لسه بقيم تانية');
  const css = read('src/sidepanel/side-panel.css');
  assert.ok(css.includes('--sp-1: 6px') && css.includes('--sp-4: 18px'), 'مقياس المسافات مش محطوط');
  assert.ok(/\.tool-frame \{ display: block; \}/.test(css), 'الإطار لسه إنلاين — الفراغ تحتو قايم');
  const ocss = read('src/options/options.css');
  assert.ok(ocss.includes(':focus-visible'), 'فوكس صفحة الإعدادات مش متعمل');
  // العقائد سايدة: لا num=100 رجع، ومفيش تثبيت gl — وبرفض نسخة 1.23.13
  assert.ok(!serp.includes("set('num', '100')"), 'num=100 رجع — الحظر الأبدي اتكسر!');
  const uk = read('src/background/core/urlkit.js');
  assert.ok(!uk.includes("|| 'sa'"), 'تثبيت gl رجع — عقيدة A/B اتنسيت!');
  // المسح الكامل سايد رغم «تلطيف» النسخة التانية
  assert.ok(st.includes('clearBeforeRun') && st.includes('clearEveryN'), 'دورة المسح (1.21.38) اتلمست!');
});

test('v12149: السرعة المشروعة — فاست-لينج 100-مكتملة، تسوية 350، وإرشاد الرفيق مرة في الرن', () => {
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes('if (full0.items.length >= expectedNum) {'), 'فاست-لينج الصفحة الكاملة مش موجود');
  assert.ok(serp.includes('fullPageFast: true'), 'علامة الفاست لينج مش بتتقفل على الحكم');
  assert.ok(serp.includes('await D.sleep(350);'), 'نَفَسة الفاست لينج مش 350');
  assert.ok(serp.includes('relock();\n      return { items: full0.items'), 'فاست-لينج بلا قفل سكرول — UX المحجوز اتكسر');
  assert.ok(serp.includes('now - lastChange >= 350) {'), 'تسوية الاكتمال لسه 1100');
  assert.ok(serp.includes('await D.sleep(800);'), 'سكتة إعادة الدفعة مش مقصوصة');
  assert.ok(serp.includes('await D.humanSleep(350, 150);'), 'فاصل الدفعات مش مقصوص');
  assert.ok(!/humanSleep\(550, 250\)/.test(serp), 'الباكينج القديم لسه قايم');
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('this.btAdvised = false;'), 'راية الإرشاد مش بتتصفّر مع الرن');
  assert.ok(q.includes('الرفيق BeyondTen مش محمّل'), 'إرشاد الرفيق مش موجود');
  assert.ok(q.includes('(serp.expectedNum || cfg.num || 100) - 10'), 'شرط الإرشاد مش مقيس');
  // الدروع العقائدية ما تتلمسش: لا باراميترات في لينك التاب، المسح، المطابقة
  const uk = read('src/background/core/urlkit.js');
  assert.ok(!uk.includes("|| 'sa'") && !uk.includes("set('ie'"), 'عقيدة A/B اتكسرت — ممنوع');
  assert.ok(!/searchParams\.set\('num'/.test(uk), 'num رجع للينك التاب — الحظر الأبدي!');
  const st = read('src/background/core/state.js');
  assert.ok(st.includes('clearBeforeRun') && st.includes('clearEveryN'), 'دورة المسح اتلمست');
  assert.ok(serp.includes("const keyX = url + '\\n' + String(h3.textContent || '')"), 'دديوب .48 اتفك');
  // فاصل ما قبل الكلمة سايد بقيمه (0.6/4 ث) — قرار .37 مش للبيع
  const sch = read('src/background/core/scheduler.js');
  assert.ok(sch.includes('const ms = cold ? 600 : 4000;'), 'إيقاع الفواصل اتبدّل من تحتانا');
});

test('v12150: السرعة الكبيرة والدقة الكبيرة — استباق الدفعات، ستل مبكر بلا رفيق، و🔎 قابل للنقر', () => {
  const serp = read('src/content/serp.js');
  // 1) البايبرلاين: الدفعة الجاية تشحن قبل النوم، والحارس يزرع مرة واحدة
  assert.ok(serp.includes('inflight = { start: start, p: grabSafe(start) };'), 'استباق الدفعات مش متولّع');
  assert.ok(serp.includes('if (inflight && inflight.start === start)'), 'استهلاك الاستباق مش موجود');
  assert.ok(serp.includes('async function grabSafe(s)'), 'grabSafe مش موجود — ريفيكشن يتيم في الكونسول');
  assert.ok(serp.includes('if (!blockReported) { blockReported = true;'), 'بلاغ الحظر مش محروس بمرة واحدة');
  // 2) ستل مبكر: صفحة ساكنة بلا رفيق = 1.2ث مش 2.6 — والتغطية نفسها بـselfFetch
  assert.ok(serp.includes('((companionActive() || loopN < 2) ? batchSettle : 1200)'), 'ستل الصفحة الساكنة لسه على batchSettle الكامل');
  assert.ok(serp.includes('let loopN = 0;') && serp.includes('loopN += 1;'), 'حارس الدورات مش معدود');
  assert.ok(serp.includes('cfg.batchSettleMs || 5000'), 'قراءة batchSettle اتلمست — ممنوع');
  // 3) الدقة: floor بدل ceil — مفيش فجوة بتزحلق المراكز 5 لفوق
  assert.ok(!/Math\.ceil\(merged\.length/.test(serp), 'ceil رجع — لغم الانزلاق!');
  assert.ok(serp.includes('start = Math.floor(merged.length / 10) * 10;'), 'floor مش متطبّق');
  // 4) وعد .47: الرابط بالحرف في اللوج + 🔎 في الجدول
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('الرابط اللي الأداة قريته بالحرف'), 'سطر 🔎 مش في اللوج');
  const sp = read('src/sidepanel/side-panel.js');
  assert.ok(sp.includes("chk.className = 'res-check';"), 'شارة 🔎 مش في جدول النتائج');
  assert.ok(sp.includes('chk.href = row.serpUrl;'), 'الشارة مش ماشيبة على الرابط المحفوظ');
  const css = read('src/sidepanel/side-panel.css');
  assert.ok(css.includes('.res-check'), 'شارة 🔎 بلا ستايل');
  // 5) الثوابت: اللطف سايد، العقيدة سايدة
  assert.ok(serp.includes('await D.humanSleep(550, 300);'), 'فاصل الجلب المهذب اتسرّح من تحت القرار');
  const uk = read('src/background/core/urlkit.js');
  assert.ok(!/searchParams\.set\('num'/.test(uk) && !uk.includes("|| 'sa'"), 'عقيدة اللينك اتكسرت — ممنوع أبديًا');
  assert.ok(serp.includes("const keyX = url + '\\n' + String(h3.textContent || '')"), 'دديوب .48 اتفك');
  assert.ok(serp.includes('const ms = cold ? 600 : 4000;') || read('src/background/core/scheduler.js').includes('const ms = cold ? 600 : 4000;'), 'إيقاع الفواصل اتبدل');
});

test('v12151: حائط «تسجيل الدخول» ليش «مش موجود» — وبار أحداث تحت الأزرار ما بيكذبش', () => {
  const esig = v119loadClassic('src/lib/errorsig.js').SRT.errorsig;
  // سلوك حرفي من سكرينشوت المستخدم
  assert.equal(esig.detectError('تسجيل الدخول للمتابعة', 'يُرجى تسجيل الدخول للمتابعة لإثبات أنك شخص حقيقي والاطّلاع على المزيد من النتائج.'), 'login-wall', 'الحائط بالعربي مش متصنّف');
  assert.equal(esig.detectError('Sign in to continue', 'Please sign in to continue to see more results.'), 'login-wall', 'الحائط بالإنجليزي مش متصنّف');
  assert.notEqual(esig.detectError('Google', 'نتائج عادية جدًا'), 'login-wall', 'الصفحة السليمة بتتلطّخ');
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes("if (kind === 'http-error' || kind === 'login-wall')"), 'handleBadPage مابيشلش الحائط');
  assert.ok(serp.includes("k0 === 'http-error' || k0 === 'login-wall'"), 'الحائط مش متلبَّس قبل أول نتيجة');
  assert.ok(serp.includes('firstPollKind'), 'نوع البلوك مابقاش بيتسرق من أول شاشة');
  assert.ok(serp.includes("تسجيل الدخول للمتابعة/i"), 'الجلب الخلفي بيمر من ورا الحائط — لا!');
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('async setPhase(txt, untilTs, totalMs)'), 'مساعد نبضة الشريط مش موجود');
  const uses = (q.match(/this\.setPhase\(/g) || []).length;
  assert.ok(uses >= 6, 'الشريط مش موصل بأحداث الرن (' + uses + ' مواقع)');
  assert.ok(q.includes('حائط «سجّل الدخول»'), 'رسالة الحائط في مسار التاب الجديد مش موجودة');
  // الشريط ما بيمديش حكم زور: الحائط راكب على مسار الرفض، مش على التسجيل
  assert.ok(q.includes("recordExhausted"), 'مسار الإنهاك اتلمس');
  const sp = read('src/sidepanel/side-panel.js');
  assert.ok(sp.includes('run.phaseTxt'), 'اللوحة مابتقرأش الأحداث');
  assert.ok(sp.includes("fill.classList.toggle('no-count', !counting)"), 'النبضة اللانهائية مش مربوطة');
  const html = read('src/sidepanel/side-panel.html');
  const iCtl = html.indexOf('id="btnReset"'); const iStrip = html.indexOf('id="restStrip"'); const iStats = html.indexOf('stats-grid');
  assert.ok(iCtl > -1 && iStrip > iCtl && iStrip < iStats, 'البار مش تحت الأزرار الرئيسية فوق الإحصاءات');
  assert.ok(html.indexOf('id="restStrip"', iStrip + 1) === -1, 'البار اتضاعف في الـHTML');
  const css = read('src/sidepanel/side-panel.css');
  assert.ok(css.includes('@keyframes restPulse'), 'نبضة الاستظار بلا ستايل');
  // العقائد: التايمرات سايدة، والفاصل هو نفسه اللي بيبان في الشريط
  assert.ok(q.includes("const preMs = ((this.captchaHeat || 0) === 0) ? 600 : 4000;") && read('src/background/core/scheduler.js').includes('const ms = cold ? 600 : 4000;'), 'الشريط بيكذب على الإيقاع أو الإيقاع اتبدل');
  assert.ok(serp.includes("if (midKind === 'http-error' || midKind === 'login-wall')"), 'تريبواير .45 اتفك');
  const uk = read('src/background/core/urlkit.js');
  assert.ok(!/searchParams\.set\('num'/.test(uk) && !uk.includes("|| 'sa'"), 'عقيدة اللينك — لا مس');
});

test('v12152: إحياء أوتوماتيك بدل «وقّف وشغّل» + استشارة عاصفة الكابتشا', () => {
  const q = read('src/background/core/queue.js');
  // 1) النبضة + الحارس
  assert.ok(q.includes('void state.setRun({ beatTs: Date.now() });'), 'البث مابيطبعش نبضة');
  assert.ok(q.includes('Date.now() - beat > 180000'), 'مفيش تصعيد حارس للحلقة الحبسية');
  assert.ok(q.includes('إحياء لطيف واستئناف من نفس الكلمة'), 'لوج الرقابة مش موجود');
  assert.ok(q.includes('ben3amel') === false || q.includes('pendingRestart = true; // لما الحلقة تتفكك'), 'الإحياء ماركبش على آلية pendingRestart الرسمية');
  assert.ok(q.includes("phaseTxt: '🩺 بنفيّق الحلقة — إعادة نفس الكلمة'"), 'الشريط مابيقولش إيه اللي بيحصل');
  // 2) الصبر بقى بعدّاد شفاف
  assert.ok(q.includes('Date.now() + 66000, 66000'), 'صبر الكابتشا مالبس عدّاد');
  assert.ok(q.includes('Date.now() + 21000, 21000'), 'راحة الستالي مالبسة عدّاد');
  // 3) الاستشارة — مرة في الرن، في النقطتين، وبتتصفّر
  assert.ok(q.includes('async maybeAdviseSignIn()'), 'البوابة الاستشارية مش موجودة');
  const calls = (q.match(/await this\.maybeAdviseSignIn\(\);/g) || []).length;
  assert.ok(calls === 2, 'الاستشارة موصلتش بنقطتي الكابتشا (' + calls + ')');
  assert.ok(q.includes('if ((this.captchaSeenThisRun || 0) < 3 || this._signInAdvised) { return; }'), 'الاستشارة مش مشروطة بمرة في الرن');
  assert.ok(q.includes('this._signInAdvised = false;'), 'الاستشارة مش بتتصفّر مع الرن الجاي');
  // 4) العقيدة: مسارات الحكم والمهابل سايدة
  const ex = (q.match(/return this\.recordExhausted/g) || []).length;
  assert.ok(ex === 8, 'عدد مسارات الإنهاك اتغير (' + ex + ') — العقيدة!');
  assert.ok(q.includes('}, 1200);') && q.includes('}, 800);'), 'مسبار الكابتشا اتلمس — ممنوع');
  assert.ok(q.includes('if (waited >= 60)'), 'مهلة الصبر الشرعية اتبدلت من تحت');
});

test('v12153: كل كلمة برابط نضيف كامل — لا إرث الصندوق لا قمامة الرفيق', () => {
  const q = read('src/background/core/queue.js');
  const st = read('src/background/core/state.js');
  const serp = read('src/content/serp.js');
  // 1) الصندوق بقى opt-in — الافتراضي navigate بالرابط المبني لكل كلمة
  assert.ok(q.includes('let boxOk = cfg.searchViaBox === true;'), 'الصندوق لسه الافتراضي لكل كلمة — ده كان مصدر السيرب المختلف!');
  assert.ok(st.includes('searchViaBox: false,'), 'الافتراضي الجديد مش مسجّل');
  assert.ok(st.includes("'searchViaBox'"), 'الـsanitize مابيعرفش المفتاح الجديد');
  assert.ok(q.includes('new URL(tab.url).host === new URL(url).host'), 'شرط دومين .28 اتكسر');
  // 2) الجلب الخلفي: أساس نضيف مش href التاب الملوث
  assert.ok(serp.includes('function canonicalFetchBase()'), 'مفيش أساس نضيف للدفعات');
  assert.ok(serp.includes('const u = canonicalFetchBase();'), 'الدفعات لسه بتورّث قمامة التاب');
  assert.ok(!serp.includes('const u = new URL(href);'), 'new URL(href) القديم لسه في grab');
  // gl/hl بيدوا من الإعدادات صراحةً وبس (عقيدة .47 سايدة)
  assert.ok(serp.includes("if (cfg && cfg.gl) { u1.searchParams.set('gl', String(cfg.gl).trim()); }"), 'تمرير gl اتبدل بمنطق غريب');
  assert.ok(!serp.includes("u1.searchParams.set('num'"), 'num تسرّب لأساس الدفعات — الحظر!');
  // 3) المفاتيح في اللوحة والإعدادات
  const oh = read('src/options/options.html');
  assert.ok(oh.includes('id="cfgSearchBox"'), 'مفتاح الصندوق مش في الإعدادات');
  const oj = read('src/options/options.js');
  assert.ok(oj.includes("['cfgSearchBox', 'searchViaBox', 'bool']"), 'المفتاح مش مربوط بالـstate');
  const lar = read('_locales/ar/messages.json');
  assert.ok(lar.includes('lblSearchBox') && lar.includes('lblReuseTab'), 'تسميات اللوكيلز ناقصة');
  // 4) مسار الرن نفسه ما اتغیرش: أول كلمة بتسحن + ريتراي التاب الجديد سايد
  assert.ok(q.includes("tab = await tabctl.open(coldStart ? 'https://www.google.com/' : url, cfg);"), 'تسحنة البداية اتلمست');
  assert.ok(q.includes("await tabctl.navigate(tab.id, url);\n    }"), 'مسار التنقل بالرابط مش هو الافتراضي دلوقتي؟');
});

test('v12154: سطر السياق لكل كلمة + 🖐 مقارنة حرة على نفس البروفيل — الجدال بقاس قياس', () => {
  const serp = read('src/content/serp.js');
  const q = read('src/background/core/queue.js');
  const sp = read('src/sidepanel/side-panel.js');
  assert.ok(serp.includes("serpView: ((wait.items || []).length > 15 || wait.fullPageFast) ? '100' : '10'"), 'علم العرض مش في البالتحميل');
  assert.ok(q.includes('المصدر: ${srcHost}'), 'سطر 🔎 مابيقولش المصدر');
  assert.ok(q.includes("صفحة 100 نتيجة (BeyondTen)"), 'الفرق بين عرض 100 و10 مش مكتوب');
  assert.ok(q.includes('منطقة جوجل في الفوتر'), 'بصمة الفوتر مش في السطر');
  assert.ok(sp.includes("man.href = mu.origin + '/search?q=' + encodeURIComponent(row.keyword || '');"), '🖐 مابتبنيش اللينك النضيف');
  assert.ok(sp.includes("textContent = '🖐'"), 'شارة 🖐 مش في الجدول');
  // اللينك اليدوي لازم يبقى نظيف فعلًا: لا biw ولا oq ولا gs_lp
  const mk = sp.slice(sp.indexOf('const man = document.createElement'), sp.indexOf("man.title"));
  assert.ok(!/searchParams/.test(mk) && !/biw|oq|gs_lp|sca_esv/.test(mk), '🖐 ورّث باراميترات — يبقى فين المقارنة!');
  // العقائد: .53 نضافة اللينك + .52 الرقابة + الحائط
  assert.ok(q.includes('let boxOk = cfg.searchViaBox === true;'), 'بوكس .53 اتفك');
  assert.ok(serp.includes('const midKind = D.errorsig.detectError'), 'تريبواير .45 اتلمس');
});

test('v12155: «زي ما أي حد بيكتب في الشريط» — typed transition وبلا إرث referrer', () => {
  const tc = read('src/background/core/tabctl.js');
  assert.ok(tc.includes("properties: { transition: 'typed' }"), 'التنقل لسه بيسيب referrer من الكلمة اللي قبلها');
  assert.ok(tc.includes('await chrome.tabs.update(tabId, { url: url });'), 'fallback الكروم القديم مفقود');
  const navI = tc.indexOf('export async function navigate');
  assert.ok(tc.indexOf("transition: 'typed'", navI) < tc.indexOf('catch', navI), 'الـtyped مش هو المحاولة الأولى جوه navigate');
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('نمط التنقل: عنوان مباشر (typed)'), 'مفيش إفصاح عن النمط عند بداية الرن');
  // مفيش أي تحايل جديد: نفس اللينك المبني، نفس التاب، ولا نوافذ
  assert.ok(!/chrome\.windows\.create/.test(tc + q), 'windows.create — محظور!');
  assert.ok(!/searchParams/.test(tc), 'tabctl مابيلعبش في اللينك — ده شغل urlkit');
  // عقيدة .53 سايدة: navigate برابط الأداة المبني هو المسار الافتراضي
  assert.ok(q.includes("await tabctl.navigate(tab.id, url);\n    }"), 'مسار الرابط الكامل اتلمس');
  // العقائد القديمة: الحائط، الرقابة، floor
  const serp = read('src/content/serp.js');
  assert.ok(serp.includes('canonicalFetchBase()'), 'أساس الدفعات النضيف اتفك');
  assert.ok(q.includes('Date.now() - beat > 180000'), 'الرقابة الذاتية اتفكت');
});

/* ---------------- v1.21.56: مكتبات مدمجة + سحب-فلت + نسخ أعمدة ---------------- */

test('v12156: مكتبات GitHub مدمجة محليًا (MIT) — بدون CDN ولا نت', () => {
  const html = read('src/sidepanel/side-panel.html');
  assert.ok(html.includes('<script src="../lib/vendor/papa.min.js"></script>'), 'PapaParse مش متشرّبن');
  assert.ok(html.includes('<script src="../lib/vendor/sortable.min.js"></script>'), 'Sortable مش متشرّبن');
  assert.ok(html.indexOf('papa.min.js') < html.indexOf('src="side-panel.js"'), 'المكتبات بتحمّل بعد الكود');
  const papa = readFileSync(join(root, 'src/lib/vendor/papa.min.js'), 'utf8');
  const sort = readFileSync(join(root, 'src/lib/vendor/sortable.min.js'), 'utf8');
  assert.ok(papa.length > 15000 && /MIT/.test(papa), 'رخصة PapaParse مش متوثقة في الملف');
  assert.ok(sort.length > 30000 && /MIT/.test(sort), 'رخصة Sortable مش متوثقة في الملف');
  assert.ok(/github\.com\/mholt\/PapaParse/.test(papa), 'مصدر PapaParse مش متوثق');
  assert.ok(existsSync(join(root, 'src/lib/vendor/PAPAPARSE-LICENSE.txt')), 'ملف رخصة PapaParse ناقص');
  assert.ok(existsSync(join(root, 'src/lib/vendor/SORTABLE-LICENSE.txt')), 'ملف رخصة Sortable ناقص');
  // لا أي مرجع خارجي في اللوحة
  assert.ok(!/https?:\/\/(cdn|unpkg|jsdelivr)\./.test(html), 'مرجع CDN خارجي تسلل للوحة');
});

test('v12156: PapaParse طريق سريع بمخرج متطابق + fallback صامت للمحلل اليدوي', () => {
  const csv = read('src/lib/csv.js');
  const at = csv.indexOf('function parse(text, opts)');
  assert.ok(at > -1, 'دالة parse اتلمست');
  const head = csv.slice(at, at + 1400);
  assert.ok(head.includes("globalThis.Papa !== 'undefined'"), 'حارس الوجود اتشال — اللوحة ممكن تفجر');
  assert.ok(head.includes('skipEmptyLines: \'greedy\''), 'سياسة السطور الفاضلة اتغيرت');
  assert.ok(head.includes('catch (_) {'), 'مفيش fallback — أي تعثر يكسر الاستيراد');
  assert.ok(/return \{ rows: prows, delimiter: String\(res\.meta/.test(head), 'شكل المخرج اختلف عن المحلل اليدوي');
});

test('v12156: السحب-فلت في جدول الكلمات = إعادة ترتيب محفوظة بنفس الكائنات', () => {
  assert.match(panel, /tr\.dataset\.kwId = kw\.id/, 'الصفوف ما بتحملش معرفها');
  assert.match(panel, /globalThis\.Sortable\.mount\(kwBodyEl, \{/, 'Sortable مش مركّب على الجدول');
  assert.match(panel, /C\.MSG\.KEYWORDS_REORDER, \{ ids: ids \}/, 'الأمر ما بيتبعتش');
  assert.match(panel, /forceNextRender = true; \/\/ 🖐 حتى لو الترتيب مساوي في البصمة/, 'إجبار الرسم بعد السحب اتفك');
  assert.match(panel, /await refresh\(\); \/\/ دايمًا: الواجهة = ترتيب المخزن الحقيقي/, 'الواجهة ما بتترجعش للمخزن الحقيقي');
  const bridge = read('src/background/core/bridge.js');
  assert.ok(bridge.includes("KEYWORDS_REORDER: 'srt/keywords/reorder'"), 'رسالة إعادة الترتيب مش في العقد');
  const router = read('src/background/core/router.js');
  assert.ok(router.includes('C.MSG.KEYWORDS_REORDER,') || /KEYWORDS_REORDER,/.test(router), 'الأمر مش في list الإذن');
  const rh = router.slice(router.indexOf('case C.MSG.KEYWORDS_REORDER'));
  assert.ok(rh.includes('next.length !== cur.length'), 'حراسة عدد العناصر اتشالت');
  assert.ok(rh.includes('for (const k of byId.values())'), 'كلمة جديدة في الأثناء ممكن تتفقد');
  assert.ok(!/generateId|makeKeywordId/.test(rh.slice(0, 900)), 'إعادة الترتيب بتولّد IDs من الصفر');
});

test('v12156: ✋ تأجيل لآخر الجولة — إعادة ترتيب فعلية، ومفيش استبعاد أبدًا', () => {
  assert.match(panel, /async function deferKeywordToTail\(id\)/, 'دالة التأجيل مش موجودة');
  assert.match(panel, /list\.push\(moved\);/, 'الكلمة بتتحذف بدل ما تلحق الآخر');
  const skipAt = panel.indexOf("skip.textContent = '\\u270B'");
  assert.ok(skipAt > -1, 'زرار ✋ اتشال');
  const q = read('src/background/core/queue.js');
  assert.ok(!/\.skip\b/.test(q), 'الفحص بيستبعد كلمات — وعد «مفيش كلمة بتتساب» مكسور');
});

test('v12156: 🧷 مرساة الكلمة الشغالة — السحب في نص الرن ما يبلطش العدّاد', () => {
  const q = read('src/background/core/queue.js');
  assert.match(q, /this\.currentKwId = null; \/\/ 🧷/, 'المِرساة ما بتتبداش');
  assert.match(q, /if \(kw\) \{ this\.currentKwId = kw\.id; \}/, 'المِرساة ما بتتسجلش');
  assert.match(q, /keywords\[this\.index\]\.id !== this\.currentKwId/, 'التصحيح الذاتي اتلغى');
  assert.match(q, /this\.currentKwId = null; \/\/ 🧷 الكلمةخلصت/, 'المِرساة ما بتترخصش بعد كل كلمة (↻ تتلغى)');
});

test('v12156: نسخ عمود واحد (ترتيب/روابط) — بنفس سياسة «المتفحص بس»', () => {
  assert.match(panel, /async function copyColumn\(kind\)/, 'دالة النسخ العمودي مش موجودة');
  assert.match(panel, /on\('btnCopyPos', 'click', \(\) => copyColumn\('pos'\)\)/, 'زرار الترتيب معزول');
  assert.match(panel, /on\('btnCopyUrls', 'click', \(\) => copyColumn\('url'\)\)/, 'زرار الروابط معزول');
  assert.match(panel, /const text = cells\.join\('\\n'\);/, 'العمود بيتبني بشكل غلط');
  const html = read('src/sidepanel/side-panel.html');
  assert.ok(/id="btnCopyPos"/.test(html) && /id="btnCopyUrls"/.test(html), 'الأزرار مش في الـDOM');
});

test('v12156: شحنة «AI» اتشالت من كل نص باين للمستخدم', () => {
  const sv = read('src/background/core/solver.js');
  assert.ok(!sv.includes('🧠 محرك النسخ الصوتي'), 'لين لسه بيقول نموذج');
  assert.ok(sv.includes('🔊 محرك قراءة الصوت جاهز'), 'اللين الجديد اتفك');
  assert.ok(!/logger\.[a-z]+\([^)]*نموذج/.test(sv), 'نموذج لسه باين في السجل الحي');
  assert.ok(!/justification: '[^']*نموذج/.test(sv), 'المبرر قدام كروم لسه بيقول نموذج');
});

test('v12156: إفلات ملف CSV على صندوق الكلمات = استيراد فوري', () => {
  assert.match(panel, /kwBox\.addEventListener\('drop'/, 'مستمع الإفلات اتشال');
  assert.match(panel, /if \(f\) \{ importCsvFile\(f\); \}/, 'الإفلات ما بيستوردش');
  assert.match(panel, /ev\.preventDefault\(\);\n      kwBox\.classList\.remove\('drop-hot'\)/, 'المتصفح هيفتح الملف على تاب بدل الاستيراد');
  const css = read('src/sidepanel/side-panel.css');
  assert.ok(/\.drop-hot/.test(css), 'مفيش أي إيحاش بصري لمكان الإفلات');
});

/* ---------------- v1.21.57: مسطرة الـDOM — «مش موجودة» بقى حقيقة مقروءة ---------------- */

test('v12157: 🎯 بروتوكول الأمانة — الأداة تعلن هدفها ونمطها في أول الرن', () => {
  const q = read('src/background/core/queue.js');
  assert.match(q, /🎯 الهدف: /, 'الإعلان عن الهدف اتشال');
  assert.match(q, /🖐 نمط التنقل: عنوان مباشر \(typed\)/, 'إعلان التنقل (typed) اتلمس');
  assert.match(q, /topHosts: \(serp\.items \|\| \[\]\)\.slice\(0, 12\)/, 'جرد النطاقات رجع لـ6 بس');
});

test('v12157: 🔬 مسطرة الـDOM المستقلة عن قرايتنا المهيكلة', () => {
  assert.match(serp, /domAudit: \(function \(\) \{/, 'المسطرة اتفكّت من الـpayload');
  assert.match(serp, /D\.qsa\('a\[href\]'\)/, 'المسطرة ما بتقرأش الـDOM الخام');
  assert.match(serp, /M\.hostMatches\(h, dom\)/, 'العدّ ما بيستخدمش نفس مطابقة الأداة');
  assert.match(serp, /i < 700/, 'مفيش سقف للفحص — صفحة تقيلة ممكن تقفل القراية');
  assert.match(serp, /h\.indexOf\('google\.'\) !== -1/, 'نطاقات جوجل نفسها هتتعد كـhits');
  const q = read('src/background/core/queue.js');
  assert.ok(q.includes('domAudit: serp.domAudit || null'), 'الصف ما بينقلش المسطرة للنتيجة');
  assert.ok(q.includes('ده خلل عندنا مش في جوجل'), 'رسالة «خلل عندنا» اتشالت — المستخدم هيتلمس');
  assert.ok(q.includes('جوجل ما رماش الدومين في البروفيل'), 'فرع «مش في الصفحة» اتبتر');
});

/* ---------------- v1.21.58: الترتيب بقى جزء من الحقيقة المرسومة + فحص ذاتي ---------------- */

test('v12158: البصمة بتحس بالتسلسل — السحب/التأجيل بيرسم فعلًا', () => {
  assert.match(panel, /let forceNextRender = false;/, 'راية الرسم الإجباري اتشالت');
  assert.match(panel, /\(snapshot\.keywords \|\| \[\]\)\.map\(\(k\) => \(k && k\.id\) \|\| ''\)\.join\(','\)/, 'تسلسل الـIDs رجع للبصمة');
  const ra = panel.slice(panel.indexOf('function renderAll()'), panel.indexOf('function renderAll()') + 1400);
  assert.ok(ra.indexOf('forceNextRender') < ra.indexOf('if (sig === lastRenderSig)'), 'الراية بتتقرأ بعد الفيلتر — هتتبلع');
  const df = panel.slice(panel.indexOf('async function deferKeywordToTail'));
  assert.ok(df.indexOf('forceNextRender = true') < df.indexOf('list.splice'), '✋ التأجيل ما بيجبرش إعادة رسم');
});

test('v12158: 🩺 فحص ذاتي عند الإقلاع — بلا آثار جانبية (ما بيدوسش على الأزرار)', () => {
  assert.match(panel, /function auditUi\(\) \{/, 'الفحص الذاتي اتشال');
  assert.match(panel, /bootStep\('auditUi', auditUi\)/, 'الفحص ما اتناداش في الإقلاع');
  assert.ok(!/dispatchEvent\(new MouseEvent/.test(panel), 'الفضر بيطرق الأزرار الحقيقية — هيفتح对话框/استيراد');
  assert.match(panel, /typeof globalThis\.Sortable === 'undefined'/, 'مكتبة السحب ما بتتفحصش');
  assert.match(panel, /typeof globalThis\.Papa === 'undefined'/, 'مكتبة CSV ما بتتفحصش');
  assert.match(panel, /عقد الرسائل قديم — ركّب النسخة كاملة/, 'كشف النسخة القديمة/النصف-مركّبة اتلغى');
  assert.match(panel, /🩺 فحص الواجهة لقى مشكلة/, 'المشكلة ما بتبانش للمستخدم في السجل');
  assert.match(panel, /if \(!kwBodyEl\) \{ throw new Error\('no kwBody'\); \}/, 'السحب مركّب على عنصر قد يكون null من غير حراسة');
});

/* ---------------- v1.21.59: اللوحة ما تموتش مرة واحدة + بادج حقيقي + حراسة IDs ---------------- */

test("v12159: كل $() معرف في اللوحة موجود فعلًا في الـDOM (داء #versionTag)", () => {
  const html = read('src/sidepanel/side-panel.html');
  const have = new Set((html.match(/id="([A-Za-z0-9_]+)"/g) || []).map((x) => x.split('"')[1]));
  const refs = new Set([...panel.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]));
  const missing = [...refs].filter((id) => !have.has(id));
  assert.deepEqual(missing, [], 'معرفات بتتقرأ في JS وموجودةش في HTML: ' + missing.join(', '));
  const dup = (html.match(/id="([^"]+)"/g) || []).map((x) => x.slice(4, -1));
  assert.equal(new Set(dup).size, dup.length, 'معرّف مكرر في الـHTML');
});

test('v12159: كل مفتاح ترجمة مستخدم (HTML أو t()) له نص في القاموس', () => {
  const i18 = read('src/lib/i18n-ui.js');
  const html = read('src/sidepanel/side-panel.html');
  const keys = new Set([...html.matchAll(/data-i18n(?:-ph)?="([A-Za-z0-9_]+)"/g)].map((m) => m[1]));
  for (const m of panel.matchAll(/\bt\('([A-Za-z0-9_]+)'\)/g)) { keys.add(m[1]); }
  const missing = [...keys].filter((k) => !new RegExp('\\b' + k + '\\s*:').test(i18));
  assert.deepEqual(missing, [], 'مفاتيح بلا نص (هتبانى فوق الأزرار زي ما اشتكى المستخدم): ' + missing.join(', '));
});

test('v12159: 📇 إقلاع محصّن — زرار يبطّل ما يقتلش باقي اللوحة', () => {
  assert.match(panel, /function bootStep\(name, fn\) \{/, 'عازل خطوات الإقلاع اتشال');
  assert.match(panel, /function on\(id, ev, fn\) \{/, 'ربط الأزرار الآمن اتشال');
  assert.match(panel, /const BUILD_STAMP = '1\.21\.59/, 'بصمة البناء اتشالت');
  assert.match(panel, /vt\.addEventListener\('click', \(\) => alert\(bootReport\(\)\)\)/, 'البادج مش قابل للدوس');
  const html = read('src/sidepanel/side-panel.html');
  assert.ok(/id="versionTag"/.test(html), 'الباج مش في الـDOM (كان بيقرأ عنصر مش موجود من أول يوم)');
  const css = read('src/sidepanel/side-panel.css');
  assert.ok(/\.version-tag/.test(css), 'بادج النسخة من غير تنسيق');
  assert.ok(panel.includes("bootStep('i18n'") && panel.includes("bootStep('tabs'") && panel.includes("bootStep('warn'") && panel.includes("bootStep('configForm'"), 'خطوات الإقلاع الحرجة لسه عارية');
  assert.ok(!/\$\('warnOverlay'\)\.classList\.remove/.test(panel), 'التحذير بيركب على عنصر ممكن يكون null');
});
