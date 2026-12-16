#!/usr/bin/env node
/**
 * main.js — نقطة تشغيل تطبيق Rank Tracker Desktop
 *
 *   node app/main.js            ← التشغيل العادي (بيفتح نافذة التطبيق)
 *   node app/main.js --port 7788 --host 0.0.0.0 --no-browser
 *
 * التطبيق كله محلي: سيرفر صغير على 127.0.0.1 + متصفحك الحقيقي تحت التحكم.
 * مفيش أي طلب لخدمة خارجية ولا API مدفوع ولا تسجيل دخول.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Store } from './engine/store.js';
import { DesktopApp } from './server.js';
import { findBrowser, appDataDir } from './engine/browser.js';
import { notify } from './engine/notify.js';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { out[key] = next; i++; } else { out[key] = true; }
  }
  return out;
}

const args = parseArgs(process.argv);
const DATA_DIR = args['data-dir'] ? path.resolve(String(args['data-dir'])) : appDataDir();
const PROFILE_DIR = args.profile ? path.resolve(String(args.profile)) : path.join(DATA_DIR, 'browser-profile');
const URL_FILE = path.join(DATA_DIR, 'ui-url.txt');

const log = (t) => {
  const stamp = new Date().toLocaleTimeString('en-GB', { hour12: false });
  try { console.log('[' + stamp + '] ' + t); } catch (_) { /* تجاهل */ }
};

/** فتح نافذة التطبيق (وضع --app: بلا شريط عنوان ولا تابات) */
function openUiWindow(url, cfg) {
  const exe = findBrowser(cfg.browserPath);
  if (exe) {
    // بروفايل تتبع واحد للمتصفح: نفس البروفايل اللي المحرك بيستخدمه
    const child = spawn(exe, [
      '--app=' + url,
      '--user-data-dir=' + PROFILE_DIR,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=' + (cfg.windowSize || '1360,940')
    ], { stdio: 'ignore', detached: true, windowsHide: false });
    child.on('error', () => { /* هيبقى فيه fallback تحت */ });
    child.unref();
    return 'app-window';
  }
  // fallback: افتحه في المتصفح الافتراضي
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '""', url], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
    return 'default-browser';
  } catch (_) {
    return 'none';
  }
}

async function alreadyRunning() {
  try {
    const prev = fs.readFileSync(URL_FILE, 'utf8').trim();
    if (!prev) { return null; }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(prev + 'api/state', { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) { return prev; }
  } catch (_) { /* مش شغّال */ }
  return null;
}

async function main() {
  const store = new Store(DATA_DIR).init();
  const cfg = store.config;

  // تطبيق واحد بس شغّال: لو لقينا نسخة قديمة، بنفتح واجهتها ونخرج
  const running = await alreadyRunning();
  if (running && !args['new-instance']) {
    log('التطبيق شغّال بالفعل — بفتح نافذته: ' + running);
    openUiWindow(running, cfg);
    return;
  }

  const app = new DesktopApp({
    store,
    host: args.host || '127.0.0.1',
    port: args.port || 0,
    browserOpts: {
      browserPath: args.browser || cfg.browserPath,
      profileDir: PROFILE_DIR,
      cdpWsUrl: args['cdp-ws'] || ''
    },
    log,
    onNotify: (d) => {
      log('🔔 ' + d.title);
      notify(d.title, d.body);
    }
  });

  let info;
  try {
    info = await app.listen();
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      log('المنفذ مشغول — جرّب --port 0 أو اغلق النسخة التانية');
      process.exit(1);
    }
    throw err;
  }
  fs.writeFileSync(URL_FILE, info.url, 'utf8');

  log('');
  log('  ██  Rank Tracker Desktop');
  log('  الواجهة: ' + info.url);
  log('  البيانات: ' + DATA_DIR);
  log('');

  if (!args['no-browser']) {
    try {
      await app.ensureSession();
      const how = openUiWindow(info.url, store.config);
      log(how === 'app-window' ? '✓ نافذة التطبيق اتفتحت' : '✓ الواجهة اتفتحت في المتصفح');
    } catch (err) {
      log('⚠️ المتصفح مش جاهز: ' + err.message);
      log('   الواجهة شغالة — تقدر تضغط «تشغيل المتصفح» جوه التطبيق');
      openUiWindow(info.url, store.config);
    }
  }

  let shuttingDown = false;
  const shutdown = async (sig) => {
    if (shuttingDown) { return; }
    shuttingDown = true;
    log('\n⏹ إغلاق (' + sig + ')…');
    try { fs.unlinkSync(URL_FILE); } catch (_) { /* تجاهل */ }
    const keep = store.config.keepBrowserOpen;
    try {
      if (!keep) { await app.closeSession(); }
    } catch (_) { /* تجاهل */ }
    try { await app.dispose(); } catch (_) { /* تجاهل */ }
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (err) => {
    log('💥 خطأ غير متوقع: ' + (err && err.stack ? err.stack : err));
  });
  process.on('unhandledRejection', (err) => {
    log('💥 وعد مرفوض: ' + (err && err.stack ? err.stack : err));
  });
}

main().catch((err) => {
  console.error('فشل التشغيل:', err && err.stack ? err.stack : err);
  process.exit(1);
});
