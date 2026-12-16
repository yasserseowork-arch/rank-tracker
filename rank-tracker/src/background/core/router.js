/**
 * router.js — موجّه رسائل الـ Service Worker (واجهة اللوحة والخيارات)
 */
import { C } from './bridge.js';
import * as state from './state.js';
import * as logger from './logger.js';
import * as scheduler from './scheduler.js';

export function createRouter(engine) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') { return; }
    // اللوحة بتلمّس إشعارها — من غير ما نلمس بقية جدول الأنواع
    if (message.type === 'srt/notice-clear') {
      engine.clearNotice();
      sendResponse({ ok: true });
      return;
    }
    const isExtensionPage = !sender.tab; // رسائل اللوحة/الخيارات بلا تبويب
    if (!isExtensionPage) { return; }    // رسائل التبويبات يعالجها ناقل الطابور

    const type = message.type;
    // رسائل محتوى التبويبات يعالجها ناقل الطابور، عدا قراءة الإعدادات فهي للجميع
    const allowedForContent = [C.MSG.GET_CONFIG, C.MSG.PING];
    if (!isExtensionPage && !allowedForContent.includes(type)) { return; }

    const handled = [
      C.MSG.PING, C.MSG.GET_CONFIG, C.MSG.SET_CONFIG, C.MSG.GET_STATE,
      C.MSG.QUEUE_START, C.MSG.QUEUE_PAUSE, C.MSG.QUEUE_RESUME, C.MSG.QUEUE_STOP,
      C.MSG.KEYWORDS_SET, C.MSG.KEYWORDS_ADD, C.MSG.KEYWORDS_REMOVE, C.MSG.KEYWORDS_CLEAR,
      C.MSG.KEYWORDS_REORDER,
      C.MSG.RESULTS_CLEAR, C.MSG.SHEETS_WRITE_NOW,
      C.MSG.PREFLIGHT, C.MSG.QUEUE_REVIEW, C.MSG.QUEUE_RECHECK, C.MSG.CONFIG_RESET
    ];
    if (!handled.includes(type)) { return; }

    (async () => {
      try {
        switch (type) {
          case C.MSG.PING:
            return { ok: true, version: C.VERSION, run: await state.getRun() };

          case C.MSG.GET_CONFIG:
            return { ok: true, config: await state.getConfig() };

          case C.MSG.SET_CONFIG: {
            const config = await state.setConfig(message.patch || {});
            await logger.info('config', 'تحديث الإعدادات: ' + Object.keys(message.patch || {}).join(', '));
            engine.broadcast();
            return { ok: true, config };
          }

          case C.MSG.GET_STATE:
            return Object.assign({ ok: true }, await state.snapshot());

          case C.MSG.QUEUE_START:
            return engine.start();

          case C.MSG.QUEUE_PAUSE:
            return engine.pause(message.reason || 'user');

          case C.MSG.QUEUE_RESUME:
            return engine.resume();

          case C.MSG.QUEUE_STOP:
            return engine.stop();

          case C.MSG.KEYWORDS_SET: {
            await state.setKeywords(message.keywords || []);
            engine.broadcast();
            return { ok: true };
          }

          case C.MSG.KEYWORDS_ADD: {
            const r = await state.addKeywords(message.keywords || [], message.note || '');
            engine.broadcast();
            return { ok: true, added: r.added.length, reset: r.reset };
          }

          case C.MSG.KEYWORDS_REORDER: {
            // السحب-فلت في جدول الكلمات بيغيّر دور الفحص بس — المتانة: نفس العنصر،
            // مفيش حذف ولا إعادة توليد IDs، والطابور الشغال ما بيتقطعش.
            const ids = Array.isArray(message.ids) ? message.ids : [];
            if (!ids.length) { return { ok: false, reason: 'empty' }; }
            const cur = await state.getKeywords();
            const byId = new Map(cur.map((k) => [k.id, k]));
            const next = [];
            for (const id of ids) { const k = byId.get(id); if (k) { next.push(k); byId.delete(id); } }
            for (const k of byId.values()) { next.push(k); } // أي كلمة جديدة وصلت في الأثناء تلحق في الآخر
            if (next.length !== cur.length) { return { ok: false, reason: 'count-mismatch' }; }
            await state.setKeywords(next);
            engine.broadcast();
            return { ok: true, count: next.length };
          }
          case C.MSG.KEYWORDS_REMOVE: {
            await state.removeKeyword(message.id);
            engine.broadcast();
            return { ok: true };
          }

          case C.MSG.KEYWORDS_CLEAR: {
            await state.clearKeywords();
            engine.broadcast();
            return { ok: true };
          }

          case C.MSG.RESULTS_CLEAR: {
            await state.clearResults();
            engine.broadcast();
            return { ok: true };
          }

          case C.MSG.SHEETS_WRITE_NOW: {
            return engine.writeResultsToSheet();
          }

          case C.MSG.PREFLIGHT:
            return await engine.preflight();

          case C.MSG.QUEUE_REVIEW:
            return await engine.manualReview();

          case C.MSG.QUEUE_RECHECK:
            return await engine.bumpPriority(message.id);

          case C.MSG.CONFIG_RESET: {
            // 🛡 v1.21.13: التصفير الشامل ماليفرش تحت رن شغال — نفس حرس المراجعة
            const runNow = await state.getRun();
            if (runNow.status === C.STATUS.RUN.RUNNING || runNow.status === C.STATUS.RUN.CAPTCHA) {
              return { ok: false, reason: 'running' };
            }
            // 🧹 v1.21.13 (طلب المستخدم): تصفير كامل — الإعدادات للمصنع + مسح الكلمات
            // والنتائج كلها، عشان يبدأ متجر جديد من الصفر. السجلات الادائية (runStats)
            // بس اللي بتفضل: مفيش فيها بيانات متجر، وهي اللي بتدير تقدير الوقت الجاي
            await state.resetConfig();
            await state.clearKeywords();
            await state.clearResults();
            engine.broadcast();
            return { ok: true };
          }

          default:
            return { ok: false };
        }
      } catch (err) {
        await logger.error('router', `${type} failed: ${err && err.stack ? err.stack : err}`);
        return { ok: false, error: String(err && err.message ? err.message : err) };
      }
    })().then(sendResponse);

    return true; // رد غير متزامن
  });

  // منافذ Keep-Alive من اللوحة الجانبية
  chrome.runtime.onConnect.addListener((port) => {
    if (!port.name || port.name.indexOf('srt-') !== 0) { return; }
    scheduler.registerKeepaliveClient(+1);
    port.onDisconnect.addListener(() => scheduler.registerKeepaliveClient(-1));
    port.onMessage.addListener(() => {});
  });
}
