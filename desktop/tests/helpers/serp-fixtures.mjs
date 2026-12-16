/**
 * مولّد صفحات SERP واقعية البنية للاختبارات.
 * بيحاكي الشكل اللي جوجل بيرجّعه فعلاً: div.g / .yuRUbf / cite / #tads / PAA / #pnnext.
 */

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * @param {object} o
 * @param {Array<{host:string,path?:string,title:string,snippet?:string,redirect?:boolean,hidden?:boolean,dup?:boolean}>} o.items
 * @param {number} [o.ads] عدد إعلانات علوية (بها h3 عشان نتأكد إنها بتتستبعد)
 * @param {boolean} [o.paa] بلوك «أسئلة ذات صلة» (بلا h3)
 * @param {boolean} [o.hasNext] وجود زرار الصفحة التالية
 * @param {boolean} [o.featureBlock] بلوك ميزة (أخبار/فيديو) جواه h3 ورابط
 * @param {boolean} [o.ai] بلوك AI Overview
 * @param {string} [o.footer] نص فوتر جوجل
 */
export function buildSerpHtml(o = {}) {
  const items = o.items || [];
  const ads = o.ads || 0;
  const parts = [];

  parts.push('<!DOCTYPE html><html lang="ar" dir="rtl"><head><title>' + esc(o.q || 'بحث') + ' - بحث Google</title></head><body>');
  parts.push('<div id="search">');

  if (ads) {
    parts.push('<div id="tads"><div class="g" data-hveid="ad1">');
    for (let i = 0; i < ads; i++) {
      parts.push('<div class="yuRUbf"><a href="https://ads-example.com/lp' + i + '"><h3>إعلان رقم ' + (i + 1) + '</h3></a></div>'
        + '<div class="VwiC3b">نتيجة مدفوعة</div>');
    }
    parts.push('</div></div>');
  }

  parts.push('<div id="rso">');

  if (o.ai) {
    parts.push('<div class="MjjYud"><div jsname="VZbeH" class="ai-block">'
      + '<div role="heading">نبذة الذكاء الاصطناعي</div>'
      + '<p>ملخص طويل بما يكفي ليتعرف عليه القارئ كبلوك ذكاء اصطناعي حقيقي داخل النتائج.</p>'
      + '<a href="https://ref-example.com/ai-source">مصدر</a>'
      + '</div></div>');
  }

  if (o.featureBefore) {
    parts.push('<g-section-with-header><div class="g">'
      + '<div class="yuRUbf"><a href="https://news-example.com/top"><h3>خبر في بلوك الأخبار (فوق)</h3></a></div>'
      + '<cite>news-example.com/top</cite></div></g-section-with-header>');
  }

  for (const it of items) {
    const href = it.redirect
      ? 'https://www.google.com/url?q=' + encodeURIComponent('https://' + it.host + (it.path || '/')) + '&sa=U'
      : 'https://' + it.host + (it.path || '/');
    const blockStyle = it.hidden ? ' style="display:none"' : '';
    parts.push('<div class="MjjYud"><div class="g" data-hveid="r' + Math.random().toString(36).slice(2, 8) + '"' + blockStyle + '>'
      + '<div class="yuRUbf"><a href="' + esc(href) + '"><h3>' + esc(it.title) + '</h3></a></div>'
      + '<div class="iUh30"><cite>' + esc(it.host + (it.path || '')) + '</cite></div>'
      + '<div class="VwiC3b">' + esc(it.snippet || ('وصف ' + it.title)) + '</div>'
      + '</div></div>');
    if (it.dup) {
      // نفس النتيجة متكررة (جوجل بيعملها في إعادة الرسم)
      parts.push('<div class="g" data-hveid="dup"><div class="yuRUbf"><a href="' + esc(href) + '"><h3>'
        + esc(it.title) + '</h3></a></div><div class="VwiC3b">' + esc(it.snippet || '') + '</div></div>');
    }
  }

  if (o.featureBlock) {
    parts.push('<g-section-with-header><div class="g">'
      + '<div class="yuRUbf"><a href="https://news-example.com/story"><h3>خبر في بلوك الأخبار</h3></a></div>'
      + '<cite>news-example.com/story</cite></div></g-section-with-header>');
  }

  if (o.paa) {
    parts.push('<div class="g"><div class="related-question-pair">أسئلة ذات صلة: هل العبايات غالية؟</div></div>');
  }

  parts.push('</div>'); // #rso

  const q = encodeURIComponent(o.q || 'x');
  if (o.hasNext) {
    parts.push('<div id="botstuff"><table><tr><td><a id="pnnext" href="/search?q=' + q + '&start=10">التالي</a></td></tr></table></div>');
  } else if (o.pagination) {
    parts.push('<div id="botstuff"><a id="pnnext" href="/search?q=' + q + '&start=10">التالي</a></div>');
  }

  parts.push('<div id="fbar">' + esc(o.footer || 'المملكة العربية السعودية') + '</div>');
  parts.push('</div></body></html>');
  return parts.join('\n');
}

/** صفحة تحقق جوجل */
export function captchaHtml() {
  return '<!DOCTYPE html><html dir="rtl"><head><title>https://www.google.com/sorry/index</title></head>'
    + '<body><div id="infoDiv">Our systems have detected unusual traffic from your computer network.</div>'
    + '<form id="captcha-form" action="index" method="post"><div class="g-recaptcha"></div></form></body></html>';
}

export function consentHtml() {
  return '<!DOCTYPE html><html><head><title>Before you continue to Google</title></head>'
    + '<body><form action="https://consent.google.com/save"><button id="L2AGLb">Accept all</button></form></body></html>';
}

export function errorHtml() {
  return '<!DOCTYPE html><html><head><title>Error 500 (Server Error)</title></head>'
    + '<body><p>مشكلة في الوصول للخادم</p></body></html>';
}

export function noResultsHtml() {
  return '<!DOCTYPE html><html dir="rtl"><head><title>كلمة نادرة - بحث Google</title></head><body>'
    + '<div id="search"><div id="topstuff"><div class="card-section">لم يتم العثور على نتائج</div></div>'
    + '<div id="rso"></div></div></body></html>';
}

export function linkWallHtml() {
  return '<!DOCTYPE html><html dir="rtl"><head><title>بحث Google</title></head><body>'
    + '<h1>تسجيل الدخول للمتابعة</h1><p>يُرجى تسجيل الدخول لإثبات أنك شخص حقيقي وليس روبوتًا</p></body></html>';
}

/** قائمة نتايج جاهزة للاستخدام */
export function items(hosts, startTitle = 'نتيجة') {
  return hosts.map((h, i) => ({
    host: h,
    path: '/p' + (i + 1),
    title: startTitle + ' ' + (i + 1) + ' — ' + h,
    snippet: 'وصف النتيجة رقم ' + (i + 1)
  }));
}
