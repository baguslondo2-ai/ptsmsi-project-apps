import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Package,
  Truck,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { UserProfile, UserRole } from '../types';
import {
  parseSmsiSpreadsheetFile,
  type ParsedSmsiWorkbook,
} from '../utils/excelImportParser';
import { NAMA_BULAN, formatRupiah } from '../utils/format';

const ALLOWED_EXCEL_IMPORT_ROLES: UserRole[] = [
  'admin_aplikasi',
  'admin_kantor',
  'direktur_keuangan',
];

interface ExcelImportResult {
  ok: boolean;
  bulan: number;
  tahun: number;
  summary: {
    rekening: number;
    arus_kas: number;
    pengeluaran: number;
    piutang: number;
    material_jaringan: number;
    servis_armada: number;
    karyawan: number;
    profiles: number;
    gaji_karyawan: number;
    klaim_makan_bbm: number;
  };
}

interface ExcelImportModalButtonProps {
  user: UserProfile;
  token?: string;
  onRefresh?: () => Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  compact?: boolean;
  className?: string;
}

export const ExcelImportModalButton: React.FC<ExcelImportModalButtonProps> = ({
  user,
  token = '',
  onRefresh,
  onNotify,
  compact = false,
  className = '',
}) => {
  const canImport = ALLOWED_EXCEL_IMPORT_ROLES.includes(user.role);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [parsing, setParsing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [parsed, setParsed] = useState<ParsedSmsiWorkbook | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<ExcelImportResult | null>(null);

  const totalRekeningSaldo = useMemo(
    () =>
      (parsed?.rekeningBalances || []).reduce(
        (sum, r) => sum + Number(r.saldo_berjalan || 0),
        0
      ),
    [parsed]
  );

  const activeRekCount = useMemo(
    () =>
      (parsed?.rekeningBalances || []).filter(
        (r) => Number(r.saldo_berjalan || 0) > 0 || Number(r.saldo_awal || 0) > 0
      ).length,
    [parsed]
  );

  if (!canImport) return null;

  const handleOpenPicker = () => {
    setParseError(null);
    setSyncResult(null);
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setParseError(null);
    setSyncResult(null);
    try {
      const workbookData = await parseSmsiSpreadsheetFile(file);
      setParsed(workbookData);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Excel/CSV. Pastikan format file valid.';
      setParseError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmSync = async () => {
    if (!parsed) return;
    setSyncing(true);
    setParseError(null);
    try {
      const res = await apiFetch<ExcelImportResult>('/api/import/excel', {
        method: 'POST',
        token,
        body: parsed,
      });
      setSyncResult(res);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ptsmsi-sync-request'));
      }
      if (onRefresh) {
        await onRefresh();
      }
      onNotify?.(
        `Berhasil sinkron ke database Supabase: ${res.summary.rekening} Rekening, ${res.summary.pengeluaran} Pengeluaran, ${res.summary.piutang} Piutang, ${res.summary.material_jaringan} Material PLN, ${res.summary.karyawan} Karyawan.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Supabase.';
      setParseError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleCloseModal = () => {
    if (syncing) return;
    setParsed(null);
    setParseError(null);
    setSyncResult(null);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Pilih file spreadsheet Excel atau CSV PT SMSI"
      />
      <button
        type="button"
        onClick={handleOpenPicker}
        disabled={parsing || syncing}
        className={`btn-silver-neu-3d ${
          compact
            ? 'min-h-[36px] px-3 py-1.5 text-[11px]'
            : 'min-h-[42px] px-4 py-2 text-xs'
        } font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60 ${className}`}
      >
        {parsing ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
        ) : (
          <Upload className="w-4 h-4 shrink-0" />
        )}
        <span>{parsing ? 'Membaca Excel...' : 'Import Spreadsheet (.XLSX)'}</span>
      </button>

      {parsed &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Import Spreadsheet PT SMSI"
          >
            <div className="dark-metallic-card w-full max-w-3xl flex flex-col max-h-[85vh] overflow-hidden">
              {/* Header Modal (Tetap di Atas) */}
              <div className="shrink-0 p-4 sm:p-5 border-b border-slate-400/20 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-slate-400/30 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5 text-[#F8FAFC]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-lg font-extrabold text-[#F8FAFC] truncate">
                      Pratinjau Import Spreadsheet PT SMSI
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#94A3B8] truncate">
                      File: <span className="text-[#F8FAFC] font-semibold">{parsed.fileName}</span> ·{' '}
                      {parsed.allSheets.length} sheet · Scroll ke bawah untuk melihat rincian
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={syncing}
                  aria-label="Tutup modal import"
                  className="btn-neu w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#CBD5E1]" />
                </button>
              </div>

              {/* Konten Modal Scrollable (Halus di Jari HP & Mouse Wheel Laptop) */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 sm:p-5 space-y-4">
                {/* Banner Ringkasan Terdeteksi */}
                <div className="neu-inset rounded-2xl p-3.5 sm:p-4 space-y-2">
                  <p className="text-xs font-extrabold text-[#F8FAFC]">
                    Terdeteksi: {activeRekCount || parsed.rekeningBalances.length} Rekening ·{' '}
                    {parsed.arusKasRows.length} Pemasukan ·{' '}
                    {parsed.pengeluaranRows.length} Pengeluaran ·{' '}
                    {parsed.piutangRows.length} Piutang ·{' '}
                    {parsed.materialRows.length} Material PLN ·{' '}
                    {parsed.servisArmadaRows.length} Servis Armada ·{' '}
                    {parsed.karyawanGajiRows.length} Karyawan
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-[11px] text-[#94A3B8]">
                      Sheet terbaca:{' '}
                      <span className="text-[#CBD5E1] font-semibold">
                        {parsed.matchedSheets.length > 0
                          ? parsed.matchedSheets.join(', ')
                          : parsed.allSheets.join(', ')}
                      </span>
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={parsed.bulan}
                        onChange={(e) =>
                          setParsed((prev) =>
                            prev ? { ...prev, bulan: Number(e.target.value) } : prev
                          )
                        }
                        aria-label="Bulan Import"
                        className="neu-inset px-3 py-1.5 text-xs font-bold text-[#F8FAFC] outline-none"
                      >
                        {NAMA_BULAN.map((nama, idx) => (
                          <option key={nama} value={idx + 1}>
                            {nama}
                          </option>
                        ))}
                      </select>
                      <select
                        value={parsed.tahun}
                        onChange={(e) =>
                          setParsed((prev) =>
                            prev ? { ...prev, tahun: Number(e.target.value) } : prev
                          )
                        }
                        aria-label="Tahun Import"
                        className="neu-inset px-3 py-1.5 text-xs font-bold text-[#F8FAFC] font-mono-num outline-none"
                      >
                        {[parsed.tahun - 1, parsed.tahun, parsed.tahun + 1].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 4 Kartu Ringkasan Modul (grid-cols-1 di HP, grid-cols-2 di tablet/laptop) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="dark-metallic-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                      <span className="font-bold flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-[#CBD5E1]" />
                        <span>Arus Keuangan &amp; Rekening</span>
                      </span>
                      <span className="font-mono-num text-[#F8FAFC] font-bold">
                        {activeRekCount || parsed.rekeningBalances.length} Rek
                      </span>
                    </div>
                    <p className="text-xl font-bold dark-metallic-number font-mono-num">
                      {formatRupiah(totalRekeningSaldo)}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {parsed.arusKasRows.length} pemasukan · {parsed.pengeluaranRows.length}{' '}
                      pengeluaran · {parsed.piutangRows.length} piutang
                    </p>
                  </div>

                  <div className="dark-metallic-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                      <span className="font-bold flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-[#CBD5E1]" />
                        <span>Material PLN (Gudang)</span>
                      </span>
                      <span className="font-mono-num text-[#F8FAFC] font-bold">
                        material_jaringan
                      </span>
                    </div>
                    <p className="text-xl font-bold dark-metallic-number font-mono-num">
                      {parsed.materialRows.length} Material PLN
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Upsert stok tersedia &amp; stok minimum dari seluruh kolom paralel
                    </p>
                  </div>

                  <div className="dark-metallic-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                      <span className="font-bold flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-[#CBD5E1]" />
                        <span>Armada &amp; Nota Material</span>
                      </span>
                      <span className="font-mono-num text-[#F8FAFC] font-bold">
                        servis_armada
                      </span>
                    </div>
                    <p className="text-xl font-bold dark-metallic-number font-mono-num">
                      {parsed.servisArmadaRows.length} Log Servis
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Unit H5T, K5T, KB, L3B, L3L, Granmax, Innova, Yaris
                    </p>
                  </div>

                  <div className="dark-metallic-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                      <span className="font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#CBD5E1]" />
                        <span>SDM, Gaji &amp; Uang Makan</span>
                      </span>
                      <span className="font-mono-num text-[#F8FAFC] font-bold">
                        gaji_karyawan
                      </span>
                    </div>
                    <p className="text-xl font-bold dark-metallic-number font-mono-num">
                      {parsed.karyawanGajiRows.length} Karyawan
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Upsert ke profiles, karyawan, gaji_karyawan &amp; klaim_makan_bbm
                    </p>
                  </div>
                </div>

                {/* Pratinjau 5 Rekening Bank & Kas Pusat */}
                <div className="neu-inset rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#CBD5E1]" />
                    <span>Pratinjau 5 Rekening Bank &amp; Kas Pusat PT SMSI</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {parsed.rekeningBalances.map((rek) => (
                      <div
                        key={rek.key}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-slate-400/15"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F8FAFC] truncate">
                            {rek.nama_bank}
                          </p>
                          <p className="text-[10px] font-mono-num text-[#94A3B8]">
                            {rek.nomor_rekening} · Awal: {formatRupiah(rek.saldo_awal)}
                          </p>
                        </div>
                        <span className="text-xs font-bold dark-metallic-number font-mono-num shrink-0">
                          {formatRupiah(rek.saldo_berjalan)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pratinjau Sampel Material & Pengeluaran/Piutang */}
                {parsed.materialRows.length > 0 && (
                  <div className="neu-inset rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-extrabold text-[#F8FAFC]">
                      Sampel Material PLN Terbaca ({parsed.materialRows.length} item)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      {parsed.materialRows.slice(0, 8).map((m) => (
                        <div
                          key={m.kode_material + m.nama_material}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03]"
                        >
                          <span className="text-[#CBD5E1] truncate">
                            {m.kode_material} · {m.nama_material}
                          </span>
                          <span className="font-mono-num font-bold text-[#F8FAFC] shrink-0">
                            {m.stok_saat_ini} {m.satuan}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {parsed.piutangRows.length > 0 && (
                  <div className="neu-inset rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-extrabold text-[#F8FAFC]">
                      Daftar Piutang Terbaca ({parsed.piutangRows.length} tagihan)
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                      {parsed.piutangRows.slice(0, 6).map((p, idx) => (
                        <div
                          key={p.nomor_invoice + idx}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03]"
                        >
                          <span className="text-[#CBD5E1] truncate">
                            {p.nama_pihak} · {p.tanggal}
                          </span>
                          <span className="font-mono-num font-bold text-[#F8FAFC] shrink-0">
                            {formatRupiah(p.total_piutang)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {parsed.warnings.length > 0 && (
                  <div className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {parsed.warnings.map((w, idx) => (
                        <p key={idx}>{w}</p>
                      ))}
                    </div>
                  </div>
                )}

                {parseError && (
                  <div className="rounded-2xl p-3.5 bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-semibold">
                    {parseError}
                  </div>
                )}

                {syncResult && (
                  <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/35 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs text-emerald-100">
                      <p className="font-extrabold">
                        Sinkronisasi Database Supabase Berhasil!
                      </p>
                      <p className="text-emerald-200/90">
                        Tersimpan: {syncResult.summary.rekening} rekening ·{' '}
                        {syncResult.summary.arus_kas} pemasukan ·{' '}
                        {syncResult.summary.pengeluaran} pengeluaran ·{' '}
                        {syncResult.summary.piutang} piutang ·{' '}
                        {syncResult.summary.material_jaringan} material ·{' '}
                        {syncResult.summary.servis_armada} servis armada ·{' '}
                        {syncResult.summary.gaji_karyawan} gaji ·{' '}
                        {syncResult.summary.klaim_makan_bbm} makan/BBM.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Tombol Tetap Mudah Diakses di Bawah */}
              <div className="shrink-0 p-4 sm:px-5 border-t border-slate-400/20 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 bg-black/30">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={syncing}
                  className="btn-neu min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  {syncResult ? 'Tutup' : 'Batal'}
                </button>
                {!syncResult && (
                  <button
                    type="button"
                    onClick={handleConfirmSync}
                    disabled={syncing}
                    className="btn-silver-neu-3d min-h-[42px] px-6 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {syncing ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Upload className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {syncing
                        ? 'Menyinkronkan ke Supabase...'
                        : 'Simpan & Sinkronkan ke Supabase'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
