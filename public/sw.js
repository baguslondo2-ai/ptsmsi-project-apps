const CACHE_NAME = 'ptsmsi-network-first-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

function isBypassedRequest(url) {
  const host = url.hostname.toLowerCase();
  if (host.includes('supabase.co') || host.includes('supabase.in')) return true;
  if (host.includes('googleapis.com') && !host.includes('fonts.googleapis.com')) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.startsWith('/rest/v1') || url.pathname.startsWith('/auth/v1')) return true;
  if (url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/')) return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Jangan pernah menyimpan respon Supabase atau endpoint /api/* ke cache statis
  if (isBypassedRequest(url)) {
    event.respondWith(fetch(request));
    return;
  }

  // Strategi Network-First untuk seluruh HTML, JS, CSS, dan aset aplikasi
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const isDocument =
          request.mode === 'navigate' ||
          request.destination === 'document' ||
          (request.headers.get('accept') || '').includes('text/html');

        try {
          const networkRequest = isDocument
            ? new Request(request, { cache: 'no-store' })
            : request;
          const networkResponse = await fetch(networkRequest);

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
