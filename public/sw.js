const CACHE_NAME = 'ptsmsi-network-first-v3';
const SUPABASE_CACHE_NAME = 'ptsmsi-supabase-networkfirst-v3';
const DEFAULT_ICON =
  'https://cdn.phototourl.com/anon/2026-12-18-4556a098-4f27-4119-be45-563abe2030f8.png';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SUPABASE_CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// Handler Web Push Notification (muncul langsung di jendela notifikasi HP / Laptop)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Peringatan Sistem PT SMSI',
    body: 'Ada pembaruan operasional atau jadwal armada yang perlu perhatian.',
    tag: 'pt-smsi-push',
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: DEFAULT_ICON,
      badge: DEFAULT_ICON,
      tag: payload.tag || 'pt-smsi-push',
      data: { url: payload.url || '/' },
    })
  );
});

// Bridge dari aplikasi React ke Service Worker showNotification (bekerja di HP/Desktop PWA)
self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'SHOW_NOTIFICATION') {
    const title = data.title || 'Notifikasi PT SMSI';
    const options = {
      icon: DEFAULT_ICON,
      badge: DEFAULT_ICON,
      tag: 'pt-smsi-alert',
      data: { url: '/' },
      ...(data.options || {}),
    };
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

// Klik notifikasi OS membuka/memfokuskan jendela aplikasi PT SMSI
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

function isSupabaseApiRequest(url) {
  const host = url.hostname.toLowerCase();
  if (host.includes('supabase.co') || host.includes('supabase.in')) return true;
  if (
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/v1') ||
    url.pathname.startsWith('/storage/v1') ||
    url.pathname.startsWith('/functions/v1')
  ) {
    return true;
  }
  return false;
}

function isNetworkOnlyDevOrApi(url) {
  const host = url.hostname.toLowerCase();
  if (host.includes('googleapis.com') && !host.includes('fonts.googleapis.com')) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/')) return true;
  return false;
}

async function networkFirstSupabase(request) {
  const cache = await caches.open(SUPABASE_CACHE_NAME);
  try {
    const freshResponse = await fetch(request, { cache: 'no-store' });
    if (freshResponse && freshResponse.ok) {
      cache.put(request, freshResponse.clone()).catch(() => {});
    }
    return freshResponse;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Strategi NetworkFirst untuk seluruh permintaan GET API Supabase agar PWA selalu menyajikan data terbaru
  if (isSupabaseApiRequest(url)) {
    event.respondWith(networkFirstSupabase(request));
    return;
  }

  // Endpoint internal /api/* & Google API selalu langsung ke jaringan tanpa cache statis
  if (isNetworkOnlyDevOrApi(url)) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Strategi NetworkFirst untuk seluruh HTML, JS, CSS, dan aset aplikasi
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const isDocument =
          request.mode === 'navigate' ||
          request.destination === 'document' ||
          (request.headers.get('accept') || '').includes('text/html');

        try {
          const networkResponse = await fetch(request, { cache: 'no-store' });

          if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (isDocument) {
            const fallbackDoc = await caches.match('/index.html');
            if (fallbackDoc) return fallbackDoc;
          }
          return new Response('Koneksi terputus.', {
            status: 503,
            statusText: 'Service Unavailable',
          });
        }
      })()
    );
  }
});
