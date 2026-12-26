import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className="no-print btn-neu min-h-[38px] px-2.5 py-1.5 !rounded-xl flex items-center gap-1.5 text-[11px] font-bold cursor-pointer shrink-0"
        title="Install aplikasi PT SMSI ke layar utama"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline whitespace-nowrap">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="no-print btn-neu min-h-[38px] px-2.5 py-1.5 !rounded-xl flex items-center gap-1.5 text-[11px] font-bold cursor-pointer shrink-0"
          title="Panduan Install di iPhone / iPad"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline whitespace-nowrap">Install iOS</span>
        </button>
        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="silver-frame-3d w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="neu-surface p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#F8FAFC]">Install di iPhone / iPad</h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="btn-neu p-1.5 cursor-pointer"
                    aria-label="Tutup panduan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  1. Ketuk tombol <strong className="text-white">Share</strong> pada bilah Safari.<br />
                  2. Gulir ke bawah lalu pilih <strong className="text-white">Add to Home Screen</strong>.<br />
                  3. Aplikasi PT SMSI akan terpasang &amp; dapat menerima notifikasi.
                </p>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
