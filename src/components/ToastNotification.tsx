import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title?: string;
  message: string;
}

export function useToast(durationMs = 4500) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (variant: ToastVariant, message: string, title?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, variant, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [durationMs]
  );

  return { toasts, showToast, dismiss };
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success:
    'border-emerald-500/40 bg-[#0B120E]/95 text-emerald-300 shadow-[0_14px_34px_rgba(0,0,0,0.65)]',
  error:
    'border-red-500/45 bg-[#160B0C]/95 text-red-300 shadow-[0_14px_34px_rgba(0,0,0,0.65)]',
  warning:
    'border-amber-400/45 bg-[#17120A]/95 text-amber-200 shadow-[0_14px_34px_rgba(0,0,0,0.65)]',
  info:
    'border-slate-400/40 bg-[#0E1117]/95 text-slate-200 shadow-[0_14px_34px_rgba(0,0,0,0.65)]',
};

const VARIANT_ICONS: Record<ToastVariant, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  useEffect(() => {
    // No-op hook keeps component mounted cleanly in SSR/CSR transitions
  }, [toasts.length]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 right-4 z-[90] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon = VARIANT_ICONS[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-2xl border px-4 py-3 backdrop-blur-xl flex items-start gap-3 transition-all duration-200 ${VARIANT_STYLES[toast.variant]}`}
          >
            <Icon className="w-4.5 h-4.5 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 text-xs leading-relaxed">
              {toast.title && (
                <p className="font-bold text-white mb-0.5">{toast.title}</p>
              )}
              <p className="font-medium break-words">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Tutup notifikasi"
              className="opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
