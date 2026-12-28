import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ThemeProvider} from './context/ThemeContext.tsx';
import './index.css';

const dispatchQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const win = window as unknown as Record<string, unknown>;
const prevAuthFailure =
  typeof win.gm_authFailure === 'function' ? (win.gm_authFailure as () => void) : null;
win.gm_authFailure = () => {
  dispatchQuotaExceeded();
  if (prevAuthFailure) prevAuthFailure();
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  if (
    args.some(
      (a) =>
        typeof a === 'string' &&
        (a.includes('OverQuotaMapError') || a.includes('QuotaExceededError'))
    )
  ) {
    dispatchQuotaExceeded();
  }
  origConsoleError.apply(console, args);
};

// Bersihkan seluruh cache API Supabase & versi SW lama agar PWA HP selalu memuat data & tampilan terbaru
if ('caches' in window) {
  caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.includes('supabase') || (k.startsWith('ptsmsi-') && k !== 'ptsmsi-shell-v5'))
          .map((k) => caches.delete(k))
      )
    )
    .catch(() => {});
}

// Daftarkan Service Worker (NetworkOnly untuk *.supabase.co) + auto-reload jika ada versi SW baru
if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    // Hanya reload otomatis bila sebelumnya sudah ada controller aktif (bukan instalasi pertama)
    if (navigator.serviceWorker.controller) {
      refreshing = true;
      window.location.reload();
    }
  });

  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        registration.update().catch(() => {});
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && hadController && registration.waiting) {
              registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
        const checkUpdate = () => {
          if (document.visibilityState !== 'hidden') {
            registration.update().catch(() => {});
          }
        };
        window.addEventListener('focus', checkUpdate);
        document.addEventListener('visibilitychange', checkUpdate);
      })
      .catch(() => {
        // Abaikan jika browser/iframe tidak mengizinkan Service Worker
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>
);
