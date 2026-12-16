/**
 * curl.js — بناء روابط جوجل (نفس عقيدة الإضافة حرفيًا)
 *
 * 🪞 قاعدة الـA/B (من الإضافة v1.21.47): طلب الأداة = طلب المستخدم بايت-ببايت.
 *    مفيش num=100 (بصمة بوت)، مفيش pws=0، مفيش ie=utf-8، ومفيش gl/hl غير لما
 *    المستخدم يثبّتهم بنفسه من الإعدادات. المنطقة واللغة بيجوا من المتصفح نفسه
 *    (IP + كوكيز + بروفايل) زي تاب بحث مكتوب فيه باليد.
 */

export function parse(url) {
  try { return new URL(url); } catch (_) { return null; }
}

export function isSorry(url) {
  return String(url || '').indexOf('/sorry/') !== -1;
}

export function isSearch(url) {
  const u = parse(url);
  if (!u) { return false; }
  return u.pathname === '/search' || String(u.pathname).indexOf('/search') === 0;
}

/** الرابط الأساسي للبحث — الشكل النضيف: /search?q=الكلمة (+gl/hl لو مثبتين) */
export function buildSearchUrl(keyword, cfg) {
  const config = cfg || {};
  const gl = String(config.gl || '').trim().toLowerCase();
  const hl = String(config.hl || '').trim().toLowerCase();
  const host = String(config.googleHost || '').trim() || 'www.google.com';
  const u = new URL('https://' + host + '/search');
  u.searchParams.set('q', String(keyword == null ? '' : keyword).trim());
  if (gl) { u.searchParams.set('gl', gl); }
  if (hl) { u.searchParams.set('hl', hl); }
  return u.toString();
}

/**
 * رابط صفحة تالية (fallback لو زرار #pnnext مش موجود).
 * pageIndex صِفري: 0 = أول 10 نتايج، 1 = 11-20 …
 * ⚠️ ده مش «تغيير عين»: ده نفس اللي بيحصل لما تضغط «التالي» بإيدك — رقم start
 *    بيدخل ضمن الرابط اللي جوجل نفسه بيحطه في زرار الصفحة الجاية.
 */
export function buildPageUrl(keyword, cfg, pageIndex) {
  const u = parse(buildSearchUrl(keyword, cfg));
  if (!u) { return buildSearchUrl(keyword, cfg); }
  const idx = Math.max(0, Math.floor(Number(pageIndex) || 0));
  if (idx > 0) { u.searchParams.set('start', String(idx * 10)); }
  return u.toString();
}

export function queryOf(url, name) {
  const u = parse(url);
  if (!u) { return ''; }
  try { return u.searchParams.get(name) || ''; } catch (_) { return ''; }
}
