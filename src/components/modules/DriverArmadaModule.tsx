import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Droplets,
  Gauge,
  Save,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isExecutiveReportOnly,
  type AppDataset,
  type CraneCondition,
  type UserProfile,
} from '../../types';
import {
  evaluateFleetHealth,
  type ComponentCountdown,
} from '../../utils/fleetMaintenance';
import {
  getNotificationPermission,
  requestOsNotificationPermission,
  showOsNotification,
} from '../../utils/pushNotifications';
import { FeatureHeader } from '../FeatureHeader';
import { FleetBlueprintViewer } from '../FleetBlueprintViewer';
import { ManifestTimPanel } from '../ManifestTimPanel';

interface DriverArmadaModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const COUNTDOWN_STYLE: Record<ComponentCountdown['status'], string> = {
  normal: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-400',
  critical: 'border-rose-500/45 bg-rose-500/15 text-rose-400',
  overdue: 'border-rose-600/60 bg-rose-600/20 text-rose-300',
};

export const DriverArmadaModule: React.FC<DriverArmadaModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const healthList = useMemo(() => evaluateFleetHealth(data.armada || []), [data.armada]);
  const [selectedId, setSelectedId] = useState<string>(healthList[0]?.unit.id || '');
  const active = useMemo(
    () => healthList.find((h) => h.unit.id === selectedId) || healthList[0],
    [healthList, selectedId]
  );

  const [tglOliMesin, setTglOliMesin] = useState<string>('');
  const [tglOliGardan, setTglGardan] = useState<string>('');
  const [tglBan, setTglBan] = useState<string>('');
  const [kondisiCrane, setKondisiCrane] = useState<CraneCondition | ''>('');
  const [catatanDriver, setCatatanDriver] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'armada' | 'manifest'>('armada');
  const [saving, setSaving] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());
  const readOnlyExec = isExecutiveReportOnly(user.role);

  const selectUnit = (unitId: string) => {
    setSelectedId(unitId);
    const found = healthList.find((h) => h.unit.id === unitId);
    if (found) {
      setTglOliMesin(found.oliMesin.lastReplacedDate);
      setTglGardan(found.oliGardan.lastReplacedDate);
      setTglBan(found.ban.lastReplacedDate);
      setKondisiCrane(found.craneCondition);
      setCatatanDriver(found.unit.catatan_driver || '');
    } else {
      setKondisiCrane('');
      setCatatanDriver(null);
    }
  };

  // Sync form values on initial load or when switching active
  const currentOliMesin = tglOliMesin || active?.oliMesin.lastReplacedDate || '';
  const currentOliGardan = tglOliGardan || active?.oliGardan.lastReplacedDate || '';
  const currentBan = tglBan || active?.ban.lastReplacedDate || '';
  const currentCrane: CraneCondition = (kondisiCrane || active?.craneCondition || 'Normal') as CraneCondition;
  const currentCatatan = catatanDriver !== null ? catatanDriver : (active?.unit.catatan_driver || '');

  const alertCount = healthList.filter((h) => h.hasH7Alert || h.hasCraneAlert).length;

  const handleRequestPush = async () => {
    const res = await requestOsNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      await showOsNotification({
        title: 'Notifikasi Armada PT SMSI Aktif',
        body: 'Peringatan H-7 oli/ban & kondisi crane akan tampil otomatis di HP/Laptop.',
        tag: 'ptsmsi-driver-enabled',
        force: true,
      });
      onNotify('Notifikasi HP/Laptop berhasil diaktifkan.');
    } else {
      onNotify('Izin notifikasi belum diberikan di browser Anda.', 'error');
    }
  };

  const handleSave = async (overrides?: Partial<{
    tgl_ganti_oli_mesin: string;
    tgl_ganti_oli_gardan: string;
    tgl_ganti_ban: string;
    kondisi_crane: CraneCondition;
  }>) => {
    if (!active) return;
    setSaving(true);
    try {
      const payload = {
        tgl_ganti_oli_mesin: overrides?.tgl_ganti_oli_mesin || currentOliMesin,
        tgl_ganti_oli_gardan: overrides?.tgl_ganti_oli_gardan || currentOliGardan,
        tgl_ganti_ban: overrides?.tgl_ganti_ban || currentBan,
        kondisi_crane: overrides?.kondisi_crane || currentCrane,
        catatan_driver: currentCatatan,
        driver_aktif: user.nama_lengkap,
      };
      await apiFetch(`/api/driver-armada/${active.unit.id}`, {
        method: 'PATCH',
        token,
        body: payload,
      });
      setTglOliMesin(payload.tgl_ganti_oli_mesin);
      setTglGardan(payload.tgl_ganti_oli_gardan);
      setTglBan(payload.tgl_ganti_ban);
      setKondisiCrane(payload.kondisi_crane);
      await onRefresh();
      onNotify(
        payload.kondisi_crane !== 'Normal' && active.hasCrane
          ? `Unit ${active.unit.kode_unit} diperbarui & notifikasi Crane dikirim ke 3 Direktur.`
          : `Data perawatan ${active.unit.kode_unit} berhasil disimpan.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <FeatureHeader
        title="Dashboard Driver & Monitoring 12 Armada"
        subtitle="Hitung mundur otomatis Oli Mesin (90h), Oli Gardan (180h), Ban (365h) & Kondisi Crane · Peringatan H-7"
        icon={Truck}
        user={user}
      />

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('armada')}
          className={`${activeTab === 'armada' ? 'btn-silver-neu-3d' : 'btn-neu'} min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer`}
        >
          <Truck className="w-4 h-4" />
          <span>Armada &amp; Oli/Ban/Crane</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('manifest')}
          className={`${activeTab === 'manifest' ? 'btn-silver-neu-3d' : 'btn-neu'} min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Manifest Keberangkatan Hari Ini ({data.manifest_keberangkatan?.length || 0})</span>
        </button>
      </div>

      {activeTab === 'manifest' ? (
        <ManifestTimPanel
          data={data}
          user={user}
          token={token}
          canCreate={!readOnlyExec}
          canUpdateStatus={!readOnlyExec}
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      ) : (
        <>
      {/* Top Alert Summary & Push Notification Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-400 border border-sky-500/35 font-bold">
            Total Armada: {healthList.length} Unit
          </span>
          <span
            className={`px-3 py-1.5 rounded-xl font-bold border ${
              alertCount > 0
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
            }`}
          >
            {alertCount > 0 ? `${alertCount} Unit Perlu Perhatian (H-7 / Crane)` : 'Semua Armada Normal'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleRequestPush}
          className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer shrink-0"
        >
          <BellRing className="w-4 h-4" />
          <span>
            {notifPerm === 'granted'
              ? 'Notifikasi HP/Laptop Aktif'
              : 'Aktifkan Notifikasi HP/Laptop'}
          </span>
        </button>
      </div>

      {/* Selector 12 Armada */}
      <div className="silver-frame-3d">
        <div className="neu-surface p-5 space-y-3">
          <label className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
            Pilih Kendaraan Aktif (12 Unit Operasional PT SMSI)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {healthList.map((h) => {
              const isSelected = active?.unit.id === h.unit.id;
              const urgent = h.hasH7Alert || h.hasCraneAlert;
              return (
                <button
                  key={h.unit.id}
                  type="button"
                  onClick={() => selectUnit(h.unit.id)}
                  className={`p-3 !rounded-2xl text-left cursor-pointer border transition-colors ${
                    isSelected
                      ? 'btn-silver-neu-3d border-white/50'
                      : urgent
                        ? 'neu-inset border-rose-500/45'
                        : 'neu-inset border-slate-700/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-sky-400">
                      {h.unit.kode_unit}
                    </span>
                    {urgent ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs font-extrabold text-[#F8FAFC] truncate mt-0.5">
                    {h.unit.nama_unit}
                  </p>
                  <p className="text-[10px] text-[#94A3B8] truncate">
                    {h.unit.plat_nomor} · {h.unit.kategori_armada || 'Armada'}
                    {h.hasCrane ? ' · CRANE' : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Unit Interactive Blueprint + Summary Grid + Form Editor */}
      {active && (
        <div className="space-y-4">
          <FleetBlueprintViewer
            key={active.unit.id}
            health={active}
            saving={saving}
            readOnly={readOnlyExec}
            onQuickCraneUpdate={(status) => handleSave({ kondisi_crane: status })}
            onQuickReplaceToday={(field) => handleSave({ [field]: todayIso })}
          />

          {!readOnlyExec && (
          <div className="silver-frame-3d">
            <div className="neu-surface p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-400">
                    {active.unit.kode_unit} · {active.unit.plat_nomor} · Form Perawatan
                  </p>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                    Perbarui Tanggal Ganti &amp; Catatan Driver
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Kategori: {active.unit.kategori_armada || 'Kendaraan Operasional'} · Driver:{' '}
                    {active.unit.driver_aktif || active.unit.pemegang}
                  </p>
                </div>
                {active.urgentReasons.length > 0 && (
                  <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-bold text-rose-300 flex items-start gap-2 max-w-sm">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{active.urgentReasons.join(' · ')}</span>
                  </div>
                )}
              </div>

              {/* 3 Automatic Wear Countdowns */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {[
                  {
                    key: 'oli_mesin' as const,
                    icon: Droplets,
                    countdown: active.oliMesin,
                    dateVal: currentOliMesin,
                    setDate: setTglOliMesin,
                    field: 'tgl_ganti_oli_mesin' as const,
                    desc: 'Siklus 90 Hari (3 Bulan)',
                  },
                  {
                    key: 'oli_gardan' as const,
                    icon: Gauge,
                    countdown: active.oliGardan,
                    dateVal: currentOliGardan,
                    setDate: setTglGardan,
                    field: 'tgl_ganti_oli_gardan' as const,
                    desc: 'Siklus 180 Hari (6 Bulan)',
                  },
                  {
                    key: 'ban' as const,
                    icon: Truck,
                    countdown: active.ban,
                    dateVal: currentBan,
                    setDate: setTglBan,
                    field: 'tgl_ganti_ban' as const,
                    desc: 'Siklus 365 Hari (12 Bulan)',
                  },
                ].map(({ key, icon: IconComp, countdown, dateVal, setDate, field, desc }) => (
                  <div key={key} className="neu-inset p-4 space-y-3 rounded-2xl">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <IconComp className="w-4 h-4 text-sky-400" />
                        <span className="text-sm font-extrabold text-[#F8FAFC]">
                          {countdown.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-[#94A3B8]">{desc}</span>
                    </div>

                    <div
                      className={`p-3 rounded-xl border text-xs font-bold leading-snug ${
                        COUNTDOWN_STYLE[countdown.status]
                      }`}
                    >
                      {countdown.summaryText}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-[#94A3B8]">
                        Tanggal Terakhir Ganti
                      </label>
                      <input
                        type="date"
                        value={dateVal}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave({ [field]: todayIso })}
                      className="w-full btn-neu py-2 !rounded-xl text-[11px] font-bold cursor-pointer"
                    >
                      Sudah Ganti Hari Ini
                    </button>
                  </div>
                ))}
              </div>

              {/* Kondisi Crane (if Truk Crane) + Catatan Driver */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                {active.hasCrane && (
                  <div className="neu-inset p-4 space-y-2.5 rounded-2xl">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                      Status Kondisi Crane (Manual Driver)
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Jika dipilih &quot;Perlu Servis&quot; atau &quot;Kritis&quot;, sistem otomatis mengirim notifikasi ke Direktur Keuangan, Direktur Utama & Direktur Teknik.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Normal', 'Perlu Servis', 'Kritis'] as CraneCondition[]).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => {
                            setTglOliMesin(currentOliMesin);
                            setKondisiCrane(status);
                          }}
                          className={`min-h-[40px] px-2 py-2 !rounded-xl text-xs font-extrabold cursor-pointer ${
                            currentCrane === status
                              ? status === 'Kritis'
                                ? 'bg-rose-500/30 border border-rose-400 text-rose-200'
                                : status === 'Perlu Servis'
                                  ? 'bg-amber-500/25 border border-amber-400 text-amber-200'
                                  : 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
                              : 'btn-neu'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className={`neu-inset p-4 space-y-2.5 rounded-2xl ${active.hasCrane ? '' : 'lg:col-span-2'}`}>
                  <label className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    Catatan Kondisi Kendaraan dari Driver
                  </label>
                  <textarea
                    value={currentCatatan}
                    onChange={(e) => {
                      setTglOliMesin(currentOliMesin);
                      setCatatanDriver(e.target.value);
                    }}
                    rows={3}
                    placeholder="Contoh: Tekanan ban normal, suara mesin halus, hidrolik crane aman."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave()}
                  className="btn-silver-neu-3d min-h-[44px] px-6 py-2.5 !rounded-xl flex items-center gap-2 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Pembaruan Armada'}</span>
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
