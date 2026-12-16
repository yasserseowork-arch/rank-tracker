/**
 * i18n-ui.js — تعريب كامل والعربية هي اللغة الأساسية (Classic script)
 * قاموس مدمج لا يعتمد على لغة متصفح المستخدم (عكس chrome.i18n).
 * اللغة تُحفظ في chrome.storage.local تحت مفتاح srt.lang (افتراضي: ar).
 */
(function (global) {
  'use strict';

  const STR = {
    ar: {
      appName: 'SEO Kw Tracker', panelTitle: 'لوحة تتبع الترتيب',
      statusIdle: 'خامل', statusRunning: 'شغال…', statusPaused: 'واقف مؤقتاً', statusCaptcha: 'بيحل كابتشا',
      btnStart: 'بدء الفحص', btnPause: 'إيقاف مؤقت', btnResume: 'استئناف', btnStop: 'إيقاف',
      btnResetCfg: 'إعادة ضبط',
      statChecked: 'كلمات اتفحصت', statFound: 'ظهور الموقع', statAvg: 'متوسط الترتيب', statCaptcha: 'كابتشا اتحلت',
      chartTitle: 'منحنى الترتيب', chartEmpty: 'لسه مفيش بيانات — ابدأ الفحص وشوف المنحنى.',
      targetTitle: 'بيانات موقعك', lblDomain: 'دومين الموقع', lblName: 'اسم الموقع بالعربي (إن وُجد)', lblNameEn: 'اسم الموقع بالإنجليزي (إن وُجد)', lblMatch: 'طريقة المطابقة',
      matchBoth: 'الدومين بالضبط (والاسم لو مفيش دومين)', matchDomain: 'الدومين بس', matchName: 'الاسم بس',
      rhythmTitle: 'المهلة قبل كل كلمة', lblDelay: 'مهلة قبل كل كلمة (ملي ثانية)', rhythmHint: 'باقي إعدادات السرعة والكابتشا في الإعدادات المتقدمة.',
      kwTitle: 'الكلمات المفتاحية', kwPlaceholder: 'حط الكلمات هنا — كل كلمة في سطر',
      btnAddKw: 'إضافة الكلمات', btnImportCsv: 'استيراد CSV', btnClearKw: 'مسح الكل',
      thKeyword: 'الكلمة', thStatus: 'الحالة', thPosition: 'الترتيب', thUrl: 'الرابط', thTime: 'الوقت', thLocal: 'محلي',
      resTitle: 'تصدير النتائج', btnMakeXlsx: 'شيت بالترتيب (XLSX)', btnExportCsv: 'تصدير CSV', btnCopyTsv: 'نسخ للصق في الشيت', btnClearRes: 'مسح النتائج',
      logTitle: 'السجل الحي', btnClearLogs: 'امسح السجل',
      footerNote: '© 2026 SEO Kw Tracker. كل الحقوق محفوظة.',
      footerCopy: '© 2026 SEO Kw Tracker. كل الحقوق محفوظة.',
      kwEmpty: 'لسه مفيش كلمات — حط كلماتك فوق.', resEmpty: 'لسه مفيش نتائج.', notFound: 'مش موجود',
      kwPending: 'مستنية', kwRunning: 'بيتفحص', kwDone: 'خلصت', kwCaptcha: 'كابتشا', kwFailed: 'فشلت', kwSkipped: 'اتعدت',
      btnRemove: 'شيل', btnRecheck: 'إعادة فحص حالًا — بتتسطب أول الطابور بعد الكلمة اللي شغالة', confirmClearKw: 'تمسح كل الكلمات المفتاحية؟', confirmClearRes: 'تمسح كل النتائج؟',
      copyDone: 'اتنسخ {n} سطر — اللي اتفحصه بس، الصقه في عمود الشيت.',
      copyEmpty: 'لسه مفيش نتائج — شغّل الفحص الأول.',
      btnSkip: 'أجلها لآخر الجولة — بتفضل متفحصش الكلمة دي لحد ما القائمة تخلص',
      btnCopyPos: 'نسخ عمود الترتيب لوحده', btnCopyUrls: 'نسخ عمود الروابط لوحده',
      copyColEmpty: 'لسه مفيش نتائج متفحصة — شغّل الفحص الأول.',
      copyColDone: 'اتنسخ {n} سطر في العمود — الصقه في الشيت.',
      copyFail: 'النسخ فشل — استخدم زر «شيت بالترتيب» بدل منه.',
      errNoTarget: 'اكتب دومين الموقع أو اسمه (عربي/إنجليزي) الأول.', errNoKeywords: 'ضيف كلمات مفتاحية الأول.',
      errDailyCap: 'وصلت للحد اليومي بتاع الفحوصات.',
      sheetCardTitle: 'الشيت', lblSheetUrl: 'رابط الشيت (اختياري — عشان نكتب فيه)',
      btnWriteSheet: 'اكتب النتائج في الشيت دلوقتي', lblAutoXlsx: 'نزّل شيت Excel لوحده آخر الجولة',
      sheetWriteHint: 'لو فيه رابط محطوط: الترتيب بيتكتب في عمود B لوحده آخر الجولة.',
      makeXlsxOk: '✔ اتجهز شيت Excel بالترتيب واتحمّل', sheetWriteOk: '✔ اتكتب الترتيب في الشيت',
      sheetWriteFail: 'الكتابة فشلت — استخدم «انسخ للشيت»',
      kwAddedOk: '✔ اتضافت {n} كلمة وجاهزة للفحص', kwAddFail: '✖ الإضافة فشلت', kwNone: 'حط كلمات الأول',
      restNext: '☕ الاستراحة والمسح الجايين بعد {n} كلمات',
      restNow: '☕ الاستراحة جارية — {s} ثانية فاضلة',
      phaseLeft: 'متبقٍ {s} ث',
      restNowClear: ' · 🧹 ومسح البيانات بعدها',
      kwCountTip: 'اتفحص {d} من {t} كلمات',
      optionsTitle: 'الإعدادات المتقدمة', optionsSubtitle: 'حاجات زيادة ونسخة احتياطية',
      optReadTitle: 'قراية نتائج جوجل', lblSettle: 'وقت ثبات النتائج (ملي ثانية)', lblScrollStep: 'خطوة النزول (ملي ثانية)',
      lblMaxWait: 'أقصى وقت نستنى فيه الكلمة (ملي ثانية) — بعده بنعتبرها مش موجودة', lblCapGap: 'المهلة بين محاولات الكابتشا (ملي ثانية)',
      lblBatchSettle: 'ثبات الدفعات = التحميل خلص (ملي ثانية)', lblRescan: 'مدة إعادة المسح (ملي ثانية)',
      lblDailyCap: 'أقصى عدد فحوصات في اليوم (0 = مفيش حد)', lblVerbose: 'سجلات مفصلة',
      lblClearEveryN: 'امسح بيانات التصفح تلقائياً كل N كلمة (0 = إيقاف)',
      advTargetTitle: 'الاستهداف الجغرافي', lblGl: 'منطقة جوجل (gl)', lblHl: 'لغة النتائج (hl)', lblNum: 'عدد النتائج (حتى 100)',
      advRhythmTitle: 'السرعة والكابتشا', lblJitter: 'عشوائية بشرية ± (ملي ثانية)',
      lblCooldownEvery: 'راحة كل N كلمة', lblCooldownMs: 'مدة الراحة (ملي ثانية)',
      lblCapAttempts: 'أقصى محاولات حل', lblCapTimeout: 'مهلة المحاولة الواحدة (ملي ثانية)',
      lblForeground: 'التبويب قدامي أثناء الفحص', lblReuseTab: 'تاب واحد ثابت + الكتابة من صندوق البحث',
      lblPauseCap: 'قف عند فشل الكابتشا', lblAutoResume: 'كمّل لوحده بعد الحل اليدوي',
      lblClearBeforeRun: 'امسح بيانات التصفح قبل كل جولة', lblMapsCheck: 'افحص النتائج المحلية (خرائط)',
      optBackupTitle: 'نسخة احتياطية', optBackupHint: 'صدّر كل بياناتك ملف JSON أو استرجعها منه.',
      btnExportJson: 'تصدير JSON', btnImportJson: 'استيراد JSON', btnResetAll: 'تصفير كل حاجة',
      optAboutTitle: 'عن الإضافة', aboutVersion: 'الإصدار',
      aboutLi1: 'كل حاجة شغالة جوه متصفحك — من غير سيرفر ولا API خارجي.',
      aboutLi2: 'استهدف أي منطقة أو لغة من إعدادات جوجل (gl/hl) من غير VPN.',
      aboutLi3: 'الكابتشا بيتحل لوحده أو بمساعدة Buster اللي معاك.',
      importDone: 'الاستيراد تم بنجاح.', importFail: 'الاستيراد فشل', confirmReset: 'تمسح كل البيانات نهائياً؟',
      resetBusy: 'في رن شغال دلوقتي — اطفّي الأول وبعدين صفّر.',
      confirmConfigReset: 'إعادة ضبط كاملة للإضافة؟\n\nالإعدادات هترجع لقيم المصنع، وكل الكلمات والنتائج هتتمسح — بداية نظيفة لموقع تاني.\nالتصفير نهائي ومش هيرجع — اتأكد إنك مش محتاج حاجة من اللي موجود.',
      langBtn: 'EN',
      warnTitle: 'تنبيه مهم',
      warnText: 'الإضافة بتمسح بيانات المتصفح (كوكيز وتاريخ وكاش) قبل كل جولة فحص — استخدمها في بروفايل جيست من غير تسجيل دخول.',
      btnWarnOk: 'فهمت',
      tabMain: 'الرئيسية', tabGsloc: 'الموقع', tabBeyondten: 'تصدير النتائج',
      paneGslocDesc: 'اختار المدينة واللغة (gl/hl) — الديفولت: السعودية',
      paneBeyondtenDesc: 'اختار عدد النتائج في الصفحة (10 / 20 / 50 / 100)'
    },
    en: {
      appName: 'SEO Kw Tracker', panelTitle: 'Rank Tracking Panel',
      statusIdle: 'Idle', statusRunning: 'Checking…', statusPaused: 'Paused', statusCaptcha: 'Solving captcha',
      btnStart: 'Start', btnPause: 'Pause', btnResume: 'Resume', btnStop: 'Stop',
      btnResetCfg: 'Reset',
      statChecked: 'Checked', statFound: 'Site found', statAvg: 'Avg position', statCaptcha: 'Captchas solved',
      chartTitle: 'Position trend', chartEmpty: 'No data yet — start a run to see the trend.',
      targetTitle: 'Your site data', lblDomain: 'Site domain', lblName: 'Site name (Arabic, if any)', lblNameEn: 'Site name (English, if any)', lblMatch: 'Match mode',
      matchBoth: 'Domain exact (name only if no domain)', matchDomain: 'Domain only', matchName: 'Name only',
      rhythmTitle: 'Delay per keyword', lblDelay: 'Delay before each keyword (ms)', rhythmHint: 'More rhythm & captcha settings live in Advanced settings.',
      kwTitle: 'Keywords', kwPlaceholder: 'Paste keywords here — one per line',
      btnAddKw: 'Add keywords', btnImportCsv: 'Import CSV', btnClearKw: 'Clear all',
      thKeyword: 'Keyword', thStatus: 'Status', thPosition: 'Position', thUrl: 'URL', thTime: 'Time', thLocal: 'Local',
      resTitle: 'Export Results', btnMakeXlsx: 'Ranks sheet (XLSX)', btnExportCsv: 'Export CSV', btnCopyTsv: 'Copy for sheet', btnClearRes: 'Clear results',
      logTitle: 'Live log', btnClearLogs: 'Clear log',
      footerNote: '© 2026 SEO Kw Tracker. All rights reserved.',
      footerCopy: '© 2026 SEO Kw Tracker. All rights reserved.',
      kwEmpty: 'No keywords yet — paste above.', resEmpty: 'No results yet.', notFound: 'Not found',
      kwPending: 'Pending', kwRunning: 'Checking', kwDone: 'Done', kwCaptcha: 'Captcha', kwFailed: 'Failed', kwSkipped: 'Skipped',
      btnRemove: 'Remove', btnRecheck: 'Re-check now — queued ahead right after the running keyword', confirmClearKw: 'Clear all keywords?', confirmClearRes: 'Clear all results?',
      copyDone: 'Copied {n} rows — checked keywords only, paste into the sheet column.',
      copyEmpty: 'No results yet — run a check first.',
      btnSkip: 'Defer to the end of this run — it still gets checked before the run is done',
      btnCopyPos: 'Copy the position column only', btnCopyUrls: 'Copy the URL column only',
      copyColEmpty: 'No checked results yet — run a check first.',
      copyColDone: 'Copied {n} column lines — paste into the sheet.',
      copyFail: 'Copy failed — use the XLSX export button instead.',
      errNoTarget: 'Set the site domain or name first.', errNoKeywords: 'Add keywords first.',
      errDailyCap: 'Daily check cap reached.',
      sheetCardTitle: 'Sheet', lblSheetUrl: 'Sheet URL (optional, to write into)',
      btnWriteSheet: 'Write results to sheet now', lblAutoXlsx: 'Auto-download Excel ranks sheet on finish',
      sheetWriteHint: 'With a URL set: positions are written into column B automatically at run end.',
      makeXlsxOk: '✔ Excel ranks sheet created & downloaded', sheetWriteOk: '✔ Positions written to sheet',
      sheetWriteFail: 'Write failed — use copy-for-sheet',
      kwAddedOk: '✔ {n} keyword(s) added/queued', kwAddFail: '✖ Failed to add keywords', kwNone: 'Paste keywords first',
      restNext: '☕ Next rest & data-clear in {n} keywords',
      restNow: '☕ Break in progress — {s}s left',
      phaseLeft: '{s}s left',
      restNowClear: ' · 🧹 then data clear',
      kwCountTip: 'Checked {d} of {t} keywords',
      optionsTitle: 'Advanced settings', optionsSubtitle: 'Extra settings & backup',
      optReadTitle: 'SERP reading', lblSettle: 'Results settle time (ms)', lblScrollStep: 'Scroll step (ms)',
      lblMaxWait: 'Max wait per keyword (ms) — then counted as not found', lblCapGap: 'Captcha attempt gap (ms)',
      lblBatchSettle: 'Batch settle = loading finished (ms)', lblRescan: 'Periodic rescan interval (ms)',
      lblDailyCap: 'Daily check cap (0 = unlimited)', lblVerbose: 'Verbose logs',
      lblClearEveryN: 'Auto-clear browsing data every N keywords (0 = off)',
      advTargetTitle: 'Targeting', lblGl: 'Google region (gl)', lblHl: 'Results language (hl)', lblNum: 'Results count (up to 100)',
      advRhythmTitle: 'Human rhythm & captcha', lblJitter: 'Human jitter ± (ms)',
      lblCooldownEvery: 'Long break every N keywords', lblCooldownMs: 'Break duration (ms)',
      lblCapAttempts: 'Max solver attempts', lblCapTimeout: 'Per-attempt timeout (ms)',
      lblForeground: 'Foreground tab while checking', lblReuseTab: 'One permanent tab + type in search box',
      lblPauseCap: 'Pause when captcha fails', lblAutoResume: 'Auto-resume after manual solve',
      lblClearBeforeRun: 'Clear browsing data before each run', lblMapsCheck: 'Check local/map results',
      optBackupTitle: 'Backup', optBackupHint: 'Export everything as JSON or restore from it.',
      btnExportJson: 'Export JSON', btnImportJson: 'Import JSON', btnResetAll: 'Full reset',
      optAboutTitle: 'About', aboutVersion: 'Version',
      aboutLi1: 'Everything runs locally in your browser — no server, no external API.',
      aboutLi2: 'Target any region or language via Google parameters (gl/hl), no VPN needed.',
      aboutLi3: 'Captcha solved natively or with your installed Buster.',
      importDone: 'Imported successfully.', importFail: 'Import failed', confirmReset: 'Wipe all data permanently?',
      resetBusy: 'A run is in progress — stop it before the full reset.',
      confirmConfigReset: 'Full factory reset?\n\nSettings return to defaults and every keyword and result is deleted — a clean start for a new site.\nThis is permanent and cannot be undone.',
      langBtn: 'AR',
      warnTitle: 'Heads up',
      warnText: 'This tool clears browser data (cookies, history, cache) before every run. Use it in a guest profile without signing in — it keeps your accounts safe.',
      btnWarnOk: 'I understand',
      tabMain: 'Home', tabGsloc: 'Location', tabBeyondten: 'Export Results',
      paneGslocDesc: 'Pick a city and language (gl/hl) for Google results — default: Saudi Arabia',
      paneBeyondtenDesc: 'Choose results per page (10 / 20 / 50 / 100)'
    }
  };

  let current = 'ar';

  function t(key) {
    const dict = STR[current] || STR.ar;
    return dict[key] || STR.ar[key] || key;
  }

  function apply(doc) {
    const d = doc || document;
    d.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    d.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.getAttribute('data-i18n-ph'));
    });
    const html = d.documentElement;
    if (html) {
      html.lang = current;
      html.dir = current === 'ar' ? 'rtl' : 'ltr';
    }
    const btn = d.getElementById('btnLang');
    if (btn) { btn.textContent = t('langBtn'); }
  }

  function setLang(lang, doc) {
    current = STR[lang] ? lang : 'ar';
    try { if (global.chrome && chrome.storage && chrome.storage.local) { chrome.storage.local.set({ 'srt.lang': current }); } } catch (_) {}
    apply(doc);
    return current;
  }

  function init(doc, cb) {
    try {
      chrome.storage.local.get('srt.lang', (r) => {
        current = (r && r['srt.lang'] && STR[r['srt.lang']]) ? r['srt.lang'] : 'ar';
        apply(doc);
        if (cb) { cb(current); }
      });
    } catch (_) { apply(doc); if (cb) { cb(current); } }
  }

  global.SRT_I18N = { STR: STR, t: t, apply: apply, setLang: setLang, init: init, get lang() { return current; } };
})(globalThis);
