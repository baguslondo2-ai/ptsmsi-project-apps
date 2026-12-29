import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ThemeProvider} from './context/ThemeContext.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason = event.reason as {message?: unknown} | string | undefined;
    const message =
      typeof reason === 'string'
        ? reason
        : reason && typeof reason === 'object' && typeof reason.message === 'string'
          ? reason.message
          : String(reason ?? '');
    if (message.includes('WebSocket closed without opened')) {
      event.preventDefault();
    }
  });
}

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

// Bersihkan sisa cache API Supabase versi lama (bila ada) agar data PWA selalu 100% NetworkOnly
if ('caches' in window) {
  caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.includes('supabase') || (k.startsWith('ptsmsi-') && k !== 'ptsmsi-shell-v6'))
          .map((k) => caches.delete(k))
      )
    )
    .catch(() => {});
}

// Daftarkan Service Worker (NetworkOnly untuk *.supabase.co) dan perbarui otomatis saat aplikasi dibuka kembali
if ('serviceWorker' in navigator) {
  let reloadingOnSwUpdate = false;
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || reloadingOnSwUpdate) return;
    reloadingOnSwUpdate = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        registration.update().catch(() => {});
        const checkUpdate = () => {
          if (document.visibilityState !== 'hidden') {
            registration.update().catch(() => {});
          }
        };
        window.addEventListener('focus', checkUpdate);
        window.addEventListener('online', checkUpdate);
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
