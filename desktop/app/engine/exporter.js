/**
 * exporter.js — تصدير النتايج CSV (بـ UTF-8 BOM عشان إكسل العربي) + TSV للّصق في شيت
 */

import fs from 'node:fs';
import path from 'node:path';

export const CSV_COLUMNS = [
  { key: 'keyword', ar: 'الكلمة المفتاحية' },
  { key: 'rank', ar: 'الترتيب' },
  { key: 'url', ar: 'الرابط الظاهر' },
  { key: 'title', ar: 'عنوان النتيجة' },
  { key: 'scanned', ar: 'عدد النتائج المفحوصة' },
  { key: 'pages', ar: 'الصفحات' },
  { key: 'confirmed', ar: 'تأكيد مزدوج' },
  { key: 'serpUrl', ar: 'رابط البحث المقروء' },
  { key: 'at', ar: 'وقت الفحص' }
];

function cell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n\r\t;]/.test(s)) { return '"' + s.replace(/"/g, '""') + '"'; }
  return s;
}

function fmtTime(ts) {
  try {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
      + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  } catch (_) { return ''; }
}

function confirmOf(r) {
  if (!r || !r.verify) { return ''; }
  if (r.verify.agree === true) { return 'مطابق'; }
  if (r.verify.agree === false) { return 'اختلاف (' + r.verify.structured + '/' + r.verify.raw + ')'; }
  return '';
}

export function toRows(results) {
  return (results || []).map((r) => ({
    keyword: r.keyword,
    rank: r.kind === 'ok' ? (r.found ? r.rank : 'غير موجود') : '—',
    url: r.url || '',
    title: r.title || '',
    scanned: r.scanned || 0,
    pages: r.pages || 0,
    confirmed: confirmOf(r),
    serpUrl: r.serpUrl || '',
    at: fmtTime(r.at)
  }));
}

export function toCsv(results, opts = {}) {
  const cols = opts.columns || CSV_COLUMNS;
  const lines = [cols.map((c) => cell(c.ar)).join(',')];
  for (const row of toRows(results)) {
    lines.push(cols.map((c) => cell(row[c.key])).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** TSV بعمودين بس (الكلمة + الترتيب) — أسرع حاجة للّصق في نطاق شيت موجود */
export function toTsvTwoCols(results) {
  const lines = [];
  for (const r of (results || [])) {
    const rank = r.kind === 'ok' ? (r.found ? String(r.rank) : '') : '';
    lines.push(cell(r.keyword).replace(/\t/g, ' ') + '\t' + rank);
  }
  return lines.join('\n');
}

export function saveCsv(dir, results, name) {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(dir, (name || 'rank-tracker') + '-' + stamp + '.csv');
  fs.writeFileSync(file, toCsv(results), 'utf8');
  return file;
}
