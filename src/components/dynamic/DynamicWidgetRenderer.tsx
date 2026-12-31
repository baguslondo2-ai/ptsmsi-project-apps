import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useDynamicConfig } from '../../context/DynamicConfigContext';
import type { AppDataset, ModuleId, UserProfile } from '../../types';
import type {
  DynamicFieldDef,
  DynamicRecord,
  DynamicWidgetConfig,
} from '../../types/dynamicConfig';
import { formatRupiah, formatTanggal } from '../../utils/format';

interface DynamicWidgetRendererProps {
  widgets: DynamicWidgetConfig[];
  user: UserProfile;
  data: AppDataset;
  tabId: string;
  onNavigate?: (id: ModuleId) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  isCustomTab?: boolean;
  tabTitle?: string;
}

const ACCENT_CLASS: Record<string, string> = {
  silver: 'text-[#E2E8F0]',
  emerald: 'text-emerald-400',
  sky: 'text-sky-400',
  amber: 'text-amber-400',
  rose: 'text-rose-400',
};

function compressFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 4 * 1024 * 1024) {
      reject(new Error(`Ukuran file "${file.name}" melebihi 4 MB.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!file.type.startsWith('image/') || file.type.includes('svg')) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        try {
          const maxW = 1080;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(raw);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.72);
          resolve(compressed.length < raw.length ? compressed : raw);
        } catch {
          resolve(raw);
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

function resolveKpiValue(widget: DynamicWidgetConfig, data: AppDataset): string {
  const src = widget.kpi?.dataSource || 'manual';
  if (src === 'manual') return widget.kpi?.value || '0';
  const monthPrefix = new Date().toISOString().slice(0, 7);
  switch (src) {
    case 'total_proyek':
      return String((data.proyek || []).length);
    case 'proyek_selesai':
      return String((data.proyek || []).filter((p) => p.status === 'Selesai').length);
    case 'total_saldo': {
      const sum = (data.rekening || []).reduce((acc, r) => acc + Number(r.saldo_berjalan || 0), 0);
      return formatRupiah(sum);
    }
    case 'pengeluaran_bulan': {
      const sum = (data.arus_kas || [])
        .filter((k) => k.tipe === 'KELUAR' && String(k.tanggal || '').startsWith(monthPrefix))
        .reduce((acc, k) => acc + Number(k.nominal || 0), 0);
      return formatRupiah(sum);
    }
    case 'total_karyawan':
      return String((data.karyawan || []).length);
    case 'total_armada':
      return String((data.armada || []).length);
    case 'total_persiapan':
      return String((data.persiapan_keberangkatan || []).length);
    default:
      return widget.kpi?.value || '0';
  }
}

const DynamicFormCard: React.FC<{
  widget: DynamicWidgetConfig;
  tabId: string;
  user: UserProfile;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}> = ({ widget, tabId, user, onNotify }) => {
  const { config, records, saveRecord, deleteRecord, triggerWorkflow, hasActionPermission } =
    useDynamicConfig();
  const canCreate = hasActionPermission(user.role, tabId, 'create');
  const canDelete = hasActionPermission(user.role, tabId, 'delete');
  const fields: DynamicFieldDef[] = useMemo(() => widget.fields || [], [widget.fields]);
  const tableKey = widget.dataTableKey || widget.id;
  const widgetRecords = useMemo(
    () => records.filter((r) => r.tableKey === tableKey || r.widgetId === widget.id),
    [records, tableKey, widget.id]
  );

  const [values, setValues] = useState<Record<string, string>>({});
  const [fileUrl, setFileUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) {
      if (f.required && f.type !== 'file' && !String(values[f.id] || '').trim()) {
        onNotify?.(`Kolom "${f.label}" wajib diisi.`, 'error');
        return;
      }
    }
    setSubmitting(true);
    try {
      const payload: Record<string, string | number> = {};
      for (const f of fields) {
        if (f.type === 'file') continue;
        payload[f.label] = f.type === 'number' ? Number(values[f.id] || 0) : values[f.id] || '';
      }
      await saveRecord({
        tableKey,
        widgetId: widget.id,
        tabId,
        data: payload,
        fileUrl: fileUrl || undefined,
        fileName: fileName || undefined,
      });

      // Picu workflow otomatis bila ada rule aktif untuk role & form ini
      const matchingRules = (config.workflows || []).filter(
        (r) =>
          r.active &&
          r.sourceRole === user.role &&
          r.triggerAction.toLowerCase().includes(widget.title.toLowerCase())
      );
      for (const rule of matchingRules) {
        await triggerWorkflow(rule, {
          summary: `${user.nama_lengkap} mengirim data pada "${widget.title}".`,
        });
      }

      setValues({});
      setFileUrl('');
      setFileName('');
      if (fileRef.current) fileRef.current.value = '';
      onNotify?.(`Data "${widget.title}" berhasil disimpan secara real-time.`);
    } catch (err) {
      onNotify?.((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="dark-metallic-card p-4 sm:p-5 space-y-4">
      <div className="relative z-10 border-b border-slate-400/20 pb-2.5">
        <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">{widget.title}</h3>
        {widget.subtitle && <p className="text-[11px] text-[#94A3B8] mt-0.5">{widget.subtitle}</p>}
      </div>

      {canCreate && fields.length > 0 && (
        <form onSubmit={handleSubmit} className="relative z-10 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {fields.map((f) => (
              <div
                key={f.id}
                className={f.type === 'textarea' || f.type === 'file' ? 'md:col-span-2 space-y-1.5' : 'space-y-1.5'}
              >
                <label className="text-xs font-bold text-[#CBD5E1] block">
                  {f.label} {f.required && <span className="text-rose-400">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={2}
                    value={values[f.id] || ''}
                    onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                    placeholder={f.placeholder || `Masukkan ${f.label.toLowerCase()}...`}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none focus:border-slate-200"
                  />
                ) : f.type === 'select' ? (
                  <select
                    value={values[f.id] || ''}
                    onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none focus:border-slate-200"
                  >
                    <option value="">-- Pilih {f.label} --</option>
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'file' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const url = await compressFileToDataUrl(file);
                          setFileUrl(url);
                          setFileName(file.name);
                        } catch (err) {
                          onNotify?.((err as Error).message, 'error');
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-neu min-h-[38px] px-3.5 py-2 !rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      <span>{fileName || `Unggah ${f.label}`}</span>
                    </button>
                  </div>
                ) : (
                  <input
                    type={f.type}
                    value={values[f.id] || ''}
                    onChange={(e) => setValues((p) => ({ ...p, [f.id]: e.target.value }))}
                    placeholder={f.placeholder || `Masukkan ${f.label.toLowerCase()}...`}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none focus:border-slate-200"
                  />
                )}
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{submitting ? 'Menyimpan...' : 'Simpan Data'}</span>
          </button>
        </form>
      )}

      {widgetRecords.length > 0 && (
        <div className="relative z-10 space-y-2 pt-3 border-t border-slate-400/15">
          <p className="text-[11px] font-bold text-[#94A3B8]">
            Data Tersimpan ({widgetRecords.length})
          </p>
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {widgetRecords.map((rec) => (
              <div
                key={rec.id}
                className="neu-inset rounded-xl p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {Object.entries(rec.data).map(([k, v]) => (
                      <span key={k} className="text-[#E2E8F0]">
                        <span className="text-[#94A3B8]">{k}:</span>{' '}
                        <strong>{String(v)}</strong>
                      </span>
                    ))}
                  </div>
                  {rec.fileUrl && (
                    <a
                      href={rec.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{rec.fileName || 'Lihat Lampiran'}</span>
                    </a>
                  )}
                  <p className="text-[10px] text-[#94A3B8]">
                    {rec.createdBy} · {formatTanggal(rec.createdAt.slice(0, 10))}
                  </p>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void deleteRecord(rec.id)}
                    className="btn-neu p-2 !rounded-lg text-rose-400 shrink-0 cursor-pointer self-start"
                    title="Hapus data"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

const DynamicEditableTableCard: React.FC<{
  widget: DynamicWidgetConfig;
  tabId: string;
  user: UserProfile;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}> = ({ widget, tabId, user, onNotify }) => {
  const { records, saveRecord, deleteRecord, hasActionPermission } = useDynamicConfig();
  const canCreate = hasActionPermission(user.role, tabId, 'create');
  const canEdit = hasActionPermission(user.role, tabId, 'edit');
  const canDelete = hasActionPermission(user.role, tabId, 'delete');

  const columns: DynamicFieldDef[] = useMemo(
    () =>
      widget.fields && widget.fields.length > 0
        ? widget.fields
        : [
            { id: 'item', label: 'Nama Item', type: 'text' },
            { id: 'nilai', label: 'Nilai / Keterangan', type: 'text' },
          ],
    [widget.fields]
  );

  const tableKey = widget.dataTableKey || widget.id;
  const rows = useMemo(
    () => records.filter((r) => r.tableKey === tableKey || r.widgetId === widget.id),
    [records, tableKey, widget.id]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [savingRow, setSavingRow] = useState(false);

  const handleSaveRow = async () => {
    setSavingRow(true);
    try {
      const payload: Record<string, string | number> = {};
      for (const col of columns) {
        payload[col.label] =
          col.type === 'number' ? Number(draft[col.label] || 0) : draft[col.label] || '';
      }
      await saveRecord({
        id: editingId || undefined,
        tableKey,
        widgetId: widget.id,
        tabId,
        data: payload,
      });
      setEditingId(null);
      setDraft({});
      onNotify?.(`Baris data pada "${widget.title}" tersimpan.`);
    } catch (err) {
      onNotify?.((err as Error).message, 'error');
    } finally {
      setSavingRow(false);
    }
  };

  const startEdit = (rec: DynamicRecord) => {
    setEditingId(rec.id);
    const nextDraft: Record<string, string> = {};
    for (const col of columns) {
      nextDraft[col.label] = String(rec.data[col.label] ?? '');
    }
    setDraft(nextDraft);
  };

  return (
    <section className="dark-metallic-card p-4 sm:p-5 space-y-4">
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/20 pb-2.5">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">{widget.title}</h3>
          {widget.subtitle && <p className="text-[11px] text-[#94A3B8] mt-0.5">{widget.subtitle}</p>}
        </div>
        <span className="font-mono-num text-xs font-extrabold dark-metallic-number">
          {rows.length} Baris
        </span>
      </div>

      {(canCreate || (canEdit && editingId)) && (
        <div className="relative z-10 neu-inset rounded-2xl p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {columns.map((col) => (
              <input
                key={col.id}
                type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                value={draft[col.label] || ''}
                onChange={(e) => setDraft((p) => ({ ...p, [col.label]: e.target.value }))}
                placeholder={col.label}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingRow}
              onClick={() => void handleSaveRow()}
              className="btn-silver-neu-3d min-h-[36px] px-4 py-1.5 !rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingId ? 'Simpan Perubahan' : 'Tambah Baris'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft({});
                }}
                className="btn-neu min-h-[36px] px-3 py-1.5 !rounded-xl text-xs font-bold text-[#CBD5E1] cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>
        </div>
      )}

      <div className="relative z-10 overflow-x-auto">
        <table className="w-full min-w-[460px] text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-600/40 text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              <th className="py-2 px-2 w-8 text-center">#</th>
              {columns.map((col) => (
                <th key={col.id} className="py-2 px-2">
                  {col.label}
                </th>
              ))}
              {(canEdit || canDelete) && <th className="py-2 px-2 text-right w-24">Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="py-6 text-center text-[#94A3B8]"
                >
                  Belum ada baris data.
                </td>
              </tr>
            ) : (
              rows.map((rec, idx) => (
                <tr key={rec.id} className="border-b border-slate-700/30 last:border-b-0">
                  <td className="py-2 px-2 text-center font-mono-num text-[#94A3B8]">{idx + 1}</td>
                  {columns.map((col) => (
                    <td key={col.id} className="py-2 px-2 text-[#F8FAFC]">
                      {String(rec.data[col.label] ?? '-')}
                    </td>
                  ))}
                  {(canEdit || canDelete) && (
                    <td className="py-2 px-2 text-right whitespace-nowrap space-x-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => startEdit(rec)}
                          className="btn-neu p-1.5 !rounded-lg text-sky-400 cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void deleteRecord(rec.id)}
                          className="btn-neu p-1.5 !rounded-lg text-rose-400 cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const DynamicWidgetRenderer: React.FC<DynamicWidgetRendererProps> = ({
  widgets,
  user,
  data,
  tabId,
  onNavigate,
  onNotify,
  isCustomTab,
  tabTitle,
}) => {
  const { config, triggerWorkflow } = useDynamicConfig();

  if (!widgets || widgets.length === 0) {
    if (!isCustomTab) return null;
    return (
      <div className="dark-metallic-card p-6 sm:p-8 text-center space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">{tabTitle || 'Tab Kustom'}</h2>
        <p className="text-xs text-[#94A3B8]">
          Belum ada komponen kartu pada tab ini. Admin Aplikasi dapat menambahkan KPI, form, tabel editable, atau tombol aksi melalui <strong>System &amp; UI Builder</strong>.
        </p>
      </div>
    );
  }

  const handleActionClick = async (widget: DynamicWidgetConfig) => {
    const btn = widget.actionButton;
    if (!btn) return;
    if (btn.actionType === 'link' && btn.targetUrl) {
      window.open(btn.targetUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (btn.actionType === 'whatsapp') {
      const cleanPhone = String(btn.phone || '').replace(/[^\d]/g, '');
      const text = encodeURIComponent(
        btn.messageTemplate || `Halo PT SMSI, informasi dari ${user.nama_lengkap}.`
      );
      window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
      return;
    }
    if (btn.actionType === 'navigate_tab' && btn.targetTabId && onNavigate) {
      onNavigate(btn.targetTabId as ModuleId);
      return;
    }
    if (btn.actionType === 'trigger_workflow') {
      const rule = (config.workflows || []).find((r) => r.id === btn.workflowId);
      if (rule) {
        await triggerWorkflow(rule, {
          summary: `${user.nama_lengkap} menekan tombol "${btn.label}" (${widget.title}).`,
        });
      } else {
        onNotify?.('Aturan workflow belum dipilih atau sudah dihapus.', 'error');
      }
    }
  };

  return (
    <div className="space-y-4">
      {isCustomTab && tabTitle && (
        <div className="dark-metallic-card p-4 sm:p-5">
          <h1 className="text-lg sm:text-xl font-extrabold text-[#F8FAFC]">{tabTitle}</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Halaman dinamis dikelola secara real-time melalui System &amp; UI Builder.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {widgets.map((widget) => {
          const spanClass =
            widget.colSpan === 2 ||
            widget.type === 'custom_form' ||
            widget.type === 'editable_table'
              ? 'md:col-span-2'
              : '';

          if (widget.type === 'kpi_card') {
            const val = resolveKpiValue(widget, data);
            const accent = ACCENT_CLASS[widget.kpi?.accent || 'silver'] || 'text-[#E2E8F0]';
            return (
              <div
                key={widget.id}
                className={`dark-metallic-card p-5 flex flex-col justify-between gap-2 ${spanClass}`}
              >
                <span className={`text-xs font-extrabold uppercase tracking-wider ${accent}`}>
                  {widget.title}
                </span>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono-num dark-metallic-number break-words">
                  {val}
                </p>
                {(widget.kpi?.subtitle || widget.subtitle) && (
                  <p className="text-[11px] text-[#94A3B8]">
                    {widget.kpi?.subtitle || widget.subtitle}
                  </p>
                )}
              </div>
            );
          }

          if (widget.type === 'custom_form') {
            return (
              <div key={widget.id} className={spanClass}>
                <DynamicFormCard
                  widget={widget}
                  tabId={tabId}
                  user={user}
                  onNotify={onNotify}
                />
              </div>
            );
          }

          if (widget.type === 'editable_table') {
            return (
              <div key={widget.id} className={spanClass}>
                <DynamicEditableTableCard
                  widget={widget}
                  tabId={tabId}
                  user={user}
                  onNotify={onNotify}
                />
              </div>
            );
          }

          // action_button
          const btn = widget.actionButton;
          return (
            <div
              key={widget.id}
              className={`dark-metallic-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${spanClass}`}
            >
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#F8FAFC]">{widget.title}</h3>
                {widget.subtitle && (
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">{widget.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleActionClick(widget)}
                className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                {btn?.actionType === 'whatsapp' ? (
                  <MessageCircle className="w-4 h-4" />
                ) : btn?.actionType === 'trigger_workflow' ? (
                  <Zap className="w-4 h-4" />
                ) : btn?.actionType === 'link' ? (
                  <ExternalLink className="w-4 h-4" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                <span>{btn?.label || 'Jalankan Aksi'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
