export type PushPermissionState = NotificationPermission | 'unsupported';

const SENT_ALERTS_SESSION_KEY = 'pt_smsi_sent_os_notifications';
const LOGO_ICON =
  'https://cdn.phototourl.com/anon/2026-12-18-4556a098-4f27-4119-be45-563abe2030f8.png';

export function getNotificationPermission(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestOsNotificationPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

function hasSentNotificationId(id: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(SENT_ALERTS_SESSION_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

function markSentNotificationId(id: string): void {
  try {
    const raw = window.sessionStorage.getItem(SENT_ALERTS_SESSION_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(id)) {
      list.push(id);
      window.sessionStorage.setItem(
        SENT_ALERTS_SESSION_KEY,
        JSON.stringify(list.slice(-80))
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export async function showOsNotification(params: {
  id?: string;
  title: string;
  body: string;
  tag?: string;
  force?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  if (!params.force && params.id && hasSentNotificationId(params.id)) {
    return false;
  }

  const options: NotificationOptions = {
    body: params.body,
    icon: LOGO_ICON,
    badge: LOGO_ICON,
    tag: params.tag || params.id || 'pt-smsi-alert',
    requireInteraction: false,
    data: { url: '/' },
  };

  let dispatched = false;

  // Prioritaskan Service Worker showNotification agar muncul di banner OS HP (Android/PWA) & Laptop
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(params.title, options);
        dispatched = true;
      } else if (registration?.active) {
        registration.active.postMessage({
          type: 'SHOW_NOTIFICATION',
          title: params.title,
          options,
        });
        dispatched = true;
      }
    } catch {
      // Fallback ke window Notification
    }
  }

  if (!dispatched) {
    try {
      new Notification(params.title, options);
      dispatched = true;
    } catch {
      return false;
    }
  }

  if (dispatched && params.id) {
    markSentNotificationId(params.id);
  }
  return dispatched;
}
