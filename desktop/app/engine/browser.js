/**
 * browser.js — تشغيل/التقاط المتصفح الحقيقي على الجهاز (Chrome / Edge / Brave)
 *
 * ليه مش متصفح مدمج؟ لأن الدقة المطلقة معناها: نفس المتصفح، نفس البروفايل،
 * نفس الكوكيز، نفس الـIP، نفس اللغة والمنطقة اللي بتشوف بيها بعينك. أي متصفح
 * مدمج (Chromium جديد) = بروفايل بارد + كوكيز ممسوحة = نتايج مختلفة عنك.
 * وكمان: مفيش 150 ميجا تتنزّل ولا رام زيادة — التطبيق نفسه خفيف جدًا.
 *
 * البروفايل مخصص للتطبيق (منفصل عن بروفايلك الشخصي) لكنه دائم: الكوكيز بتفضل
 * موجودة بين الجلسات، فجوجل بيشوفك زائر عادي مش زائر جديد كل مرة.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { Cdp, fetchBrowserEndpoint } from './cdp.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CANDIDATES = {
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe')
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ],
  linux: [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/microsoft-edge',
    '/usr/bin/brave-browser',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ]
};

/** إيجاد متصفح مثبّت على الجهاز */
export function findBrowser(explicitPath) {
  if (explicitPath && fs.existsSync(explicitPath)) { return explicitPath; }
  const env = process.env.RANKTRACKER_BROWSER;
  if (env && fs.existsSync(env)) { return env; }
  const list = CANDIDATES[process.platform] || CANDIDATES.linux;
  for (const p of list) {
    if (p && fs.existsSync(p)) { return p; }
  }
  return '';
}

/** مسارات مجلد البيانات داخل حساب المستخدم */
export function appDataDir() {
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'RankTracker');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'RankTracker');
  }
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'rank-tracker');
}

function readActivePort(profileDir) {
  try {
    const raw = fs.readFileSync(path.join(profileDir, 'DevToolsActivePort'), 'utf8');
    const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const port = parseInt(lines[0], 10);
    const wsPath = lines[1] || '';
    if (!port || !Number.isFinite(port)) { return null; }
    return { port, wsPath };
  } catch (_) {
    return null;
  }
}

export function launchArgs(profileDir, extra = {}) {
  const args = [
    '--remote-debugging-port=0',
    '--user-data-dir=' + profileDir,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-session-crashed-bubble',
    '--hide-crash-restore-bubble',
    '--disable-popup-blocking',
    // 🔑 لازمين عشان الصفحة تفضل تحمّل وتتنفّذ وهي مش في المقدمة (نافذة ورا التطبيق)
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-features=CalculateNativeWinOcclusion,Translate',
    '--window-size=' + (extra.windowSize || '1360,940')
  ];
  if (extra.lang) { args.push('--lang=' + extra.lang); }
  if (Array.isArray(extra.extraArgs)) { args.push(...extra.extraArgs.filter(Boolean)); }
  return args;
}

/**
 * تشغيل المتصفح (أو الالتقاط لو شغّال بالفعل بنفس البروفايل).
 * @returns {Promise<{wsUrl:string, port:number, browser:string, reused:boolean, proc:any, exe:string}>}
 */
export async function launchBrowser(opts = {}) {
  const profileDir = opts.profileDir || path.join(appDataDir(), 'browser-profile');
  const exe = findBrowser(opts.browserPath);
  const log = opts.log || (() => {});
  fs.mkdirSync(profileDir, { recursive: true });

  // 1) في متصفح شغّال بنفس البروفايل من تشغيل سابق؟ (أسرع + بروفايله دافي)
  const existing = readActivePort(profileDir);
  if (existing) {
    const ep = await fetchBrowserEndpoint(existing.port);
    if (ep) {
      log('🔌 متصل بمتصفح التتبع الشغّال بالفعل — بلا إعادة تشغيل');
      return { wsUrl: ep.wsUrl, port: existing.port, browser: ep.browser, reused: true, proc: null, exe };
    }
  }

  if (!exe) {
    throw new Error('مفيش Chrome أو Edge مثبّت على الجهاز. ثبّت Google Chrome وافتح التطبيق تاني.');
  }

  // 2) مسح ملف المنفذ القديم عشان ما نقراش رقم ميت
  try { fs.unlinkSync(path.join(profileDir, 'DevToolsActivePort')); } catch (_) { /* مش موجود */ }

  const args = launchArgs(profileDir, opts);
  args.push(opts.startUrl || 'about:blank');
  log('🚀 تشغيل المتصفح: ' + path.basename(exe));
  const proc = spawn(exe, args, {
    stdio: 'ignore',
    detached: false,
    windowsHide: false
  });
  proc.on('error', () => { /* هيظهر في فحص المنفذ */ });

  // 3) استنى ملف DevToolsActivePort + استجابة HTTP
  const deadline = Date.now() + (opts.launchTimeoutMs || 25000);
  let lastErr = 'انتهت المهلة';
  while (Date.now() < deadline) {
    await sleep(250);
    const ap = readActivePort(profileDir);
    if (!ap) { continue; }
    const ep = await fetchBrowserEndpoint(ap.port);
    if (ep) {
      return { wsUrl: ep.wsUrl, port: ap.port, browser: ep.browser, reused: false, proc, exe };
    }
    lastErr = 'المتصفح فتح المنفذ ' + ap.port + ' لكنه مش بيرد';
  }
  throw new Error('المتصفح مالوش رد (' + lastErr + '). جرّب تقفل نوافذ Chrome وأعد المحاولة.');
}

/** جلسة متصفح: اتصال + إنشاء تابات */
export class BrowserSession {
  constructor(cdp, info = {}) {
    this.cdp = cdp;
    this.info = info;
    this.pages = new Set();
    this._connectedAt = Date.now();
  }

  static async connect(wsUrl, info = {}) {
    const cdp = await Cdp.connect(wsUrl);
    const s = new BrowserSession(cdp, info);
    try {
      const v = await cdp.send('Browser.getVersion', {}, null, 8000);
      s.version = v;
      s.info.browser = s.info.browser || v.product || '';
    } catch (_) { /* مش حرج */ }
    return s;
  }

  get alive() { return !this.cdp.closed; }

  /** تاب جديد + جلسة flatten (newWindow عشان نافذة الواجهة تفضل نضيفة) */
  async newPage(url = 'about:blank', opts = {}) {
    const { Page } = await import('./page.js');
    const params = { url, background: false };
    if (opts.newWindow) { params.newWindow = true; }
    const created = await this.cdp.send('Target.createTarget', params);
    const targetId = created.targetId;
    const att = await this.cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this.cdp, att.sessionId, targetId, this);
    await page.init();
    this.pages.add(page);
    return page;
  }

  async closePage(page) {
    if (!page) { return; }
    this.pages.delete(page);
    try { await page.close(); } catch (_) { /* تجاهل */ }
  }

  async close() {
    for (const p of Array.from(this.pages)) { await this.closePage(p); }
    try { this.cdp.close(); } catch (_) { /* تجاهل */ }
  }
}

/** تجهيز المتصفح كامل (التشغيل + الاتصال) */
export async function openBrowser(opts = {}) {
  if (opts.cdpWsUrl) {
    const session = await BrowserSession.connect(opts.cdpWsUrl, { reused: true });
    return { session, info: { reused: true, wsUrl: opts.cdpWsUrl } };
  }
  const info = await launchBrowser(opts);
  const session = await BrowserSession.connect(info.wsUrl, info);
  return { session, info };
}
