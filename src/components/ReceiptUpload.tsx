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
      <label className="block text-xs font-semibold text-[#94A3B8]">{label}</label>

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
          className="w-full min-h-[48px] px-4 py-3 neu-inset flex items-center justify-center gap-2.5 text-sm font-semibold text-[#F8FAFC] hover:text-white transition-colors cursor-pointer"
        >
          {uploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#F8FAFC]" />
              <span>Mengunggah foto nota...</span>
            </>
          ) : (
            <>
              <Camera className="w-4 h-4 text-[#F8FAFC]" />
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
              className="w-11 h-11 rounded-lg object-cover border border-slate-400/30 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F8FAFC] truncate">Nota Terlampir</p>
              <p className="text-[11px] text-[#22C55E] font-medium">Siap diverifikasi</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="min-h-[38px] min-w-[38px] btn-neu flex items-center justify-center px-2.5 text-xs font-semibold cursor-pointer"
              title="Lihat Nota"
            >
              <Eye className="w-4 h-4 text-[#F8FAFC]" />
            </button>
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="min-h-[38px] min-w-[38px] btn-neu flex items-center justify-center px-2.5 text-xs font-semibold text-[#EF4444] cursor-pointer"
              title="Hapus Foto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs font-medium text-[#EF4444]">{error}</p>}

      {previewOpen && value && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="silver-frame-3d max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <div className="neu-surface p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
                  <ImageIcon className="w-4 h-4 text-[#F8FAFC]" />
                  <span>Lampiran Foto Nota</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="min-h-[40px] min-w-[40px] btn-neu flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={value}
                alt="Foto Nota Lengkap"
                className="w-full max-h-[70vh] object-contain rounded-xl bg-[#050507]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
