import React, { useRef, useState } from 'react';
import { Camera, Eye, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ReceiptUploadProps {
  token: string;
  value?: string;
  onChange: (url: string | undefined) => void;
  label?: string;
}

export const ReceiptUpload: React.FC<ReceiptUploadProps> = ({
  token,
  value,
  onChange,
  label = 'Foto Nota / Bukti Transaksi',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError('File harus berupa gambar (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran maksimal foto nota 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca file'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ url: string }>('/api/upload', {
        method: 'POST',
        token,
        body: { dataUrl },
      });
      onChange(res.url);
    } catch (err) {
      setError((err as Error).message || 'Gagal mengunggah foto nota.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</label>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {!value ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full min-h-[48px] px-4 py-3 neu-inset flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-[#8B0000] dark:hover:text-rose-300 transition-colors cursor-pointer"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#8B0000] dark:text-rose-400" />
              <span>Mengunggah foto nota...</span>
            </>
          ) : (
            <>
              <Camera className="w-4 h-4 text-[#8B0000] dark:text-rose-400" />
              <span>Ambil Foto Kamera / Pilih dari Galeri</span>
            </>
          )}
        </button>
      ) : (
        <div className="neu-inset p-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={value}
              alt="Preview Nota"
              className="w-11 h-11 rounded-lg object-cover border border-white/60 dark:border-rose-900/50 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">Nota Terlampir</p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">Siap diverifikasi</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="min-h-[38px] min-w-[38px] btn-neu flex items-center justify-center px-2.5 text-xs font-semibold"
              title="Lihat Nota"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="min-h-[38px] min-w-[38px] btn-neu flex items-center justify-center px-2.5 text-xs font-semibold text-red-700 dark:text-rose-400"
              title="Hapus Foto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-700 dark:text-rose-400">{error}</p>}

      {previewOpen && value && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="neu-surface p-4 max-w-lg w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <ImageIcon className="w-4 h-4 text-[#8B0000] dark:text-rose-400" />
                <span>Lampiran Foto Nota</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="min-h-[40px] min-w-[40px] btn-neu flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={value}
              alt="Foto Nota Lengkap"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-900/5"
            />
          </div>
        </div>
      )}
    </div>
  );
};
