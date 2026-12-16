/**
 * notify.js — إشعار سطح المكتب (Windows toast) لما جوجل يطلب تحقق.
 * Best-effort بالكامل: لو فشل، بنكتفي بالصفارة + لوج الواجهة. مفيش أي اعتمادية.
 */

import { spawn } from 'node:child_process';

function clean(s) {
  return String(s || '').replace(/['"`\\\r\n]/g, ' ').slice(0, 180);
}

export function notify(title, body) {
  try { process.stdout.write('\u0007'); } catch (_) { /* تجاهل */ }
  if (process.platform !== 'win32') { return false; }
  const t = clean(title || 'Rank Tracker');
  const b = clean(body || '');
  const ps = [
    "$ErrorActionPreference='SilentlyContinue';",
    "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime]|Out-Null;",
    "$tpl=[Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);",
    "$x=$tpl.GetElementsByTagName('text');",
    "$x.Item(0).AppendChild($tpl.CreateTextNode('" + t + "'))|Out-Null;",
    "$x.Item(1).AppendChild($tpl.CreateTextNode('" + b + "'))|Out-Null;",
    "$n=[Windows.UI.Notifications.ToastNotification]::new($tpl);",
    "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Rank Tracker').Show($n);"
  ].join('');
  try {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      windowsHide: true, stdio: 'ignore', detached: true
    });
    p.on('error', () => { /* تجاهل */ });
    p.unref();
    return true;
  } catch (_) {
    return false;
  }
}
