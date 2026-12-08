// Android-only features through Capacitor: system notifications and the hardware back button.
// In a desktop browser these calls are skipped, so the same code runs everywhere.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { App as CapApp } from '@capacitor/app';

const native = Capacitor.isNativePlatform();
let permAsked = false;

export async function ensureNotifyPermission() {
  if (!native || permAsked) return;
  permAsked = true;
  try {
    const p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') await LocalNotifications.requestPermissions();
  } catch (e) { console.warn(e); }
}

export async function nativeNotify(n, t) {
  if (!native) return;
  try {
    await ensureNotifyPermission();
    await LocalNotifications.schedule({
      notifications: [{ id: n.id % 2147483647, title: t('n_' + n.type, n.params), body: t('n_' + n.type + '_b', n.params), smallIcon: 'ic_stat_saanjh', iconColor: '#1F6E5E' }],
    });
  } catch (e) { console.warn('notify failed', e); }
}

let wired = false;
export function initNative(navigate) {
  if (!native || wired) return;
  wired = true;
  ensureNotifyPermission();
  CapApp.addListener('backButton', ({ canGoBack }) => {
    const h = window.location.hash.replace('#', '');
    if (['/home', '/welcome', '/language', '/'].includes(h) || !canGoBack) CapApp.exitApp();
    else navigate(-1);
  });
  LocalNotifications.addListener('localNotificationActionPerformed', () => navigate('/notifications'));
}
