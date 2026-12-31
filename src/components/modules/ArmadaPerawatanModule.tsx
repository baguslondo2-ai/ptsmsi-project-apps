import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  History,
  Loader2,
  LogOut,
  Plus,
  ShieldAlert,
  Trash2,
  Truck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  isExecutiveReportOnly,
  type AppDataset,
  type Armada,
  canManageArmadaRole,
  type CraneCondition,
  type DailyFieldRole,
  type FleetCategory,
  type UserProfile,
} from '../../types';
import { evaluateFleetHealth } from '../../utils/fleetMaintenance';
import { getTodayWibDateStr } from '../../utils/dailyRole';
import { formatRupiah, formatTanggal } from '../../utils/format';
import {
  getNotificationPermission,
  requestOsNotificationPermission,
  showOsNotification,
} from '../../utils/pushNotifications';
import {
  buildServisWaUrl,
  fetchWaTeknisiNumber,
  normalizeWaNumber,
  openExternalWaLink,
  saveWaTeknisiNumber,
} from '../../utils/whatsappTeknisi';
import { BentoCard, BentoContainer } from '../BentoMotion';
import { DriverLiveGpsPanel } from '../DriverLiveGpsPanel';
import { FeatureHeader } from '../FeatureHeader';
import { FleetBlueprintViewer } from '../FleetBlueprintViewer';
import { FleetLiveGpsMap } from '../FleetLiveGpsMap';
import { ManifestTimPanel } from '../ManifestTimPanel';

interface ArmadaPerawatanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  effectiveDailyRole?: DailyFieldRole;
  activeDriverArmadaId?: string;
  onUserUpdated?: (u: UserProfile) => void;
  onArmadaReleased?: () => void;
}

type SubView = 'MONITOR' | 'MANIFEST' | 'SERVIS' | 'LOG_PEMAKAIAN';
type CategoryFilter = 'SEMUA' | 'TRUK' | 'PICKUP' | 'LCGC' | 'INNOVA_YARIS';

const KATEGORI_OPTIONS: FleetCategory[] = [
  'Truk',
  'Pick Up',
  'LCGC',
  'Innova B',
  'Innova G',
  'Yaris',
];

const JENIS_SERVIS_PRESETS = [
  'Ganti Oli Mesin & Filter',
  'Ganti Oli Gardan / Transmisi',
  'Penggantian Ban Unit',
  'Servis Hidrolik Crane & Boom',
  'Servis Rem, Kopling & Kaki-Kaki',
  'Tune Up & Inspeksi Berkala',
];

const BENGKEL_PRESETS = [
  'Auto2000 / Dealer Resmi',
  'Bengkel Mitra PT SMSI',
  'Astra Hino / Isuzu Resmi',
  'Spesialis Hidrolik & Crane',
  'Toko Ban & Spooring',
];

const BIAYA_PRESETS = [
  { label: 'Rp 0 (Swadaya)', value: 0 },
  { label: 'Rp 350 rb', value: 350_000 },
  { label: 'Rp 750 rb', value: 750_000 },
  { label: 'Rp 1,5 jt', value: 1_500_000 },
  { label: 'Rp 2,5 jt', value: 2_500_000 },
  { label: 'Rp 5 jt', value: 5_000_000 },
];

const KONDISI_OPTIONS: Array<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'> = [
  'Baik',
  'Perlu Servis',
  'Dalam Perbaikan',
];

function matchCategoryFilter(
  cat: FleetCategory | undefined,
  nama: string,
  filter: CategoryFilter
): boolean {
  if (filter === 'SEMUA') return true;
  if (filter === 'TRUK') return cat === 'Truk' || /truk/i.test(nama);
  if (filter === 'PICKUP') return cat === 'Pick Up' || /pick\s*up|granmax/i.test(nama);
  if (filter === 'LCGC') return cat === 'LCGC' || /lcgc|agya|ayla|brio/i.test(nama);
  if (filter === 'INNOVA_YARIS') {
    return (
      cat === 'Innova B' ||
      cat === 'Innova G' ||
      cat === 'Yaris' ||
      /innova|yaris/i.test(nama)
    );
  }
  return true;
}

export const ArmadaPerawatanModule: React.FC<ArmadaPerawatanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
  effectiveDailyRole,
  activeDriverArmadaId,
  onUserUpdated,
  onArmadaReleased,
}) => {
  const todayWib = useMemo(() => getTodayWibDateStr(), []);
  const currentMonthPrefix = todayWib.slice(0, 7);

  const isDriver =
    user.role === 'driver' ||
    effectiveDailyRole === 'driver' ||
    user.peran_hari_ini === 'driver';

  const readOnlyExec = isExecutiveReportOnly(user.role);
  const isFieldOnly =
    user.role === 'staf_teknik' || user.role === 'mandor' || isDriver;
  const canUseRekening = !readOnlyExec && !isFieldOnly;
  const canManageFleet =
    !isDriver &&
    canManageArmadaRole(
      user?.role,
      effectiveDailyRole || user?.peran_hari_ini,
      user?.jabatan
    );
  const roleNorm = String(user?.role || '').trim().toLowerCase();
  const isAdminAplikasi = roleNorm === 'admin_aplikasi';
  const dailyNorm = String(effectiveDailyRole || user?.peran_hari_ini || '')
    .trim()
    .toLowerCase();
  const jabatanNorm = String(user?.jabatan || '').trim().toLowerCase();
  const canViewLiveGpsMap =
    !isDriver &&
    (canManageFleet ||
      roleNorm === 'direktur_utama' ||
      roleNorm === 'manager_teknik' ||
      roleNorm === 'admin_aplikasi' ||
      dailyNorm === 'direktur_utama' ||
      dailyNorm === 'manager_teknik' ||
      dailyNorm === 'admin_aplikasi' ||
      /direktur[\s_-]*utama|manager[\s_-]*teknik|direktur[\s_-]*teknik|admin[\s_-]*aplikasi/.test(jabatanNorm));
  const canViewUsageLog =
    !isDriver &&
    ['admin_aplikasi', 'admin_kantor', 'manager_teknik', 'staf_teknik'].includes(
      user.role
    );

  const [localDeletedIds, setLocalDeletedIds] = useState<Set<string>>(() => new Set());
  const healthList = useMemo(
    () =>
      evaluateFleetHealth(data.armada || []).filter(
        (h) => !localDeletedIds.has(h.unit.id) && !localDeletedIds.has(h.unit.kode_unit)
      ),
    [data.armada, localDeletedIds]
  );
  const [subView, setSubView] = useState<SubView>('MONITOR');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('SEMUA');
  const [selectedId, setSelectedId] = useState<string>('');
  const [showQuickServis, setShowQuickServis] = useState(false);
  const [historyScope, setHistoryScope] = useState<'UNIT' | 'SEMUA'>(
    isDriver ? 'UNIT' : 'SEMUA'
  );
  const [notaPreview, setNotaPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());

  // Quick 1-click Servis & Pengajuan state (tanpa pengetikan)
  const [srvJenis, setSrvJenis] = useState<string>(JENIS_SERVIS_PRESETS[0]);
  const [srvBengkel, setSrvBengkel] = useState<string>(BENGKEL_PRESETS[0]);
  const [srvBiaya, setSrvBiaya] = useState<number>(750_000);
  const [srvKondisi, setSrvKondisi] = useState<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'>(
    'Baik'
  );
  const [srvRekeningId, setSrvRekeningId] = useState<string>('');
  const [srvKeluhan, setSrvKeluhan] = useState<string>('');
  const [waSending, setWaSending] = useState(false);

  // Pengaturan Nomor WA Teknisi Armada (HANYA admin_aplikasi)
  const [waTeknisiInput, setWaTeknisiInput] = useState<string>('');
  const [waTeknisiSaved, setWaTeknisiSaved] = useState<string>('');
  const [waLoading, setWaLoading] = useState(false);
  const [waSaving, setWaSaving] = useState(false);

  useEffect(() => {
    if (!isAdminAplikasi) return;
    let activeMount = true;
    setWaLoading(true);
    fetchWaTeknisiNumber()
      .then((num) => {
        if (!activeMount) return;
        setWaTeknisiSaved(num);
        setWaTeknisiInput(num);
      })
      .catch(() => {
        if (!activeMount) return;
        setWaTeknisiSaved('');
      })
      .finally(() => {
        if (activeMount) setWaLoading(false);
      });
    return () => {
      activeMount = false;
    };
  }, [isAdminAplikasi]);

  // CRUD Modal state terpisah (tidak ikut ter-reset saat Supabase Realtime refresh data armada)
  const [isAddArmadaModalOpen, setIsAddArmadaModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Armada | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Armada | null>(null);
  const [formKode, setFormKode] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formKategori, setFormKategori] = useState<FleetCategory>('Truk');
  const [formPunyaCrane, setFormPunyaCrane] = useState<boolean>(false);
  const [formPlat, setFormPlat] = useState('');
  const [formPemegang, setFormPemegang] = useState('');
  const [formKondisi, setFormKondisi] = useState<'Baik' | 'Perlu Servis' | 'Dalam Perbaikan'>(
    'Baik'
  );

  const openAddModal = () => {
    if (!canManageFleet) return;
    setEditingUnit(null);
    setFormKode('TRK-' + Math.floor(10 + Math.random() * 90));
    setFormNama('Truk Operasional Baru');
    setFormKategori('Truk');
    setFormPunyaCrane(false);
    setFormPlat('B ' + Math.floor(1000 + Math.random() * 9000) + ' XYZ');
    setFormPemegang(user.nama_lengkap);
    setFormKondisi('Baik');
    setIsAddArmadaModalOpen(true);
  };

  const openEditModal = (unit: Armada) => {
    if (!canManageFleet) return;
    setEditingUnit(unit);
    setFormKode(unit.kode_unit);
    setFormNama(unit.nama_unit);
    setFormKategori((unit.kategori_armada as FleetCategory) || 'Truk');
    setFormPunyaCrane(Boolean(unit.punya_crane || /crane/i.test(unit.nama_unit)));
    setFormPlat(unit.plat_nomor || '');
    setFormPemegang(unit.pemegang || '');
    setFormKondisi(unit.kondisi || 'Baik');
    setIsAddArmadaModalOpen(true);
  };

  const closeAddArmadaModal = () => {
    if (saving) return;
    setIsAddArmadaModalOpen(false);
    setEditingUnit(null);
  };

  const handleSaveArmada = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canManageFleet) {
      onNotify(
        'Akses ditolak. Hanya Admin Aplikasi dan Manager Teknik yang dapat menambah armada.',
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const cleanKode = formKode.trim().toUpperCase();
      const payload = {
        kode_unit: cleanKode,
        code_unit: cleanKode,
        nama_unit: formNama.trim(),
        kategori_armada: formKategori,
        punya_crane: formPunyaCrane,
        plat_nomor: formPlat.trim(),
        pemegang: formPemegang.trim(),
        kondisi: formKondisi,
      };
      if (editingUnit) {
        await apiFetch(`/api/armada/${encodeURIComponent(editingUnit.id)}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        await onRefresh();
        onNotify(`Unit armada ${payload.kode_unit} berhasil diperbarui.`);
      } else {
        await apiFetch('/api/armada', {
          method: 'POST',
          token,
          body: payload,
        });
        await onRefresh();
        onNotify(`Unit armada baru ${payload.kode_unit} berhasil ditambahkan.`);
      }
      setIsAddArmadaModalOpen(false);
      setEditingUnit(null);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteArmada = async () => {
    if (!canManageFleet || !deleteTarget) return;
    const target = deleteTarget;
    setSaving(true);
    try {
      await apiFetch(`/api/armada/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        token,
      });
      setLocalDeletedIds((prev) => {
        const next = new Set(prev);
        next.add(target.id);
        if (target.kode_unit) next.add(target.kode_unit);
        return next;
      });
      if (selectedId === target.id || selectedId === target.kode_unit) {
        setSelectedId('');
      }
      setDeleteTarget(null);
      onNotify(`Unit armada ${target.kode_unit} berhasil dihapus permanen.`);
      await onRefresh();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReleaseArmada = async () => {
    if (!isDriver || releasing) return;
    setReleasing(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        user?: UserProfile;
      }>('/api/driver/selesai-armada', {
        method: 'POST',
        token,
      });
      const updatedUser: UserProfile = res.user
        ? { ...user, ...res.user }
        : {
            ...user,
            armada_aktif_id: undefined,
            tanggal_armada_aktif: undefined,
          };
      onUserUpdated?.(updatedUser);
      onNotify('Pemakaian armada selesai. Silakan pilih armada untuk perjalanan berikutnya.');
      await onRefresh();
      onArmadaReleased?.();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setReleasing(false);
    }
  };

  const lockedDriverId = activeDriverArmadaId || user.armada_aktif_id || '';

  const filteredHealth = useMemo(() => {
    if (isDriver) {
      return healthList.filter(
        (h) => h.unit.id === lockedDriverId || h.unit.kode_unit === lockedDriverId
      );
    }
    return healthList.filter((h) =>
      matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, categoryFilter)
    );
  }, [healthList, categoryFilter, isDriver, lockedDriverId]);

  const active = useMemo(() => {
    if (isDriver) {
      return (
        healthList.find(
          (h) => h.unit.id === lockedDriverId || h.unit.kode_unit === lockedDriverId
        ) || null
      );
    }
    return (
      filteredHealth.find((h) => h.unit.id === selectedId) ||
      healthList.find((h) => h.unit.id === selectedId) ||
      filteredHealth[0] ||
      healthList[0] ||
      null
    );
  }, [filteredHealth, healthList, selectedId, isDriver, lockedDriverId]);

  // Biaya servis bulan ini per unit & total akumulasi
  const { biayaPerUnitMap, totalBiayaBulanIni, totalTransaksiBulanIni } = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    let totalAll = 0;
    let countAll = 0;

    for (const s of data.servis_armada || []) {
      if (!s.tanggal.startsWith(currentMonthPrefix)) continue;
      totalAll += Number(s.biaya || 0);
      countAll += 1;

      const matchedUnit = healthList.find(
        (h) =>
          h.unit.id === s.armada_id ||
          (s.nama_unit && h.unit.nama_unit.toLowerCase() === s.nama_unit.toLowerCase())
      );
      if (matchedUnit) {
        const cur = map.get(matchedUnit.unit.id) || { total: 0, count: 0 };
        cur.total += Number(s.biaya || 0);
        cur.count += 1;
        map.set(matchedUnit.unit.id, cur);
      }
    }

    return {
      biayaPerUnitMap: map,
      totalBiayaBulanIni: totalAll,
      totalTransaksiBulanIni: countAll,
    };
  }, [data.servis_armada, healthList, currentMonthPrefix]);

  const categoryCounts = useMemo(() => {
    return {
      SEMUA: healthList.length,
      TRUK: healthList.filter((h) =>
        matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'TRUK')
      ).length,
      PICKUP: healthList.filter((h) =>
        matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'PICKUP')
      ).length,
      LCGC: healthList.filter((h) =>
        matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'LCGC')
      ).length,
      INNOVA_YARIS: healthList.filter((h) =>
        matchCategoryFilter(h.unit.kategori_armada, h.unit.nama_unit, 'INNOVA_YARIS')
      ).length,
    };
  }, [healthList]);

  const alertCount = useMemo(
    () => healthList.filter((h) => h.hasH7Alert || h.hasCraneAlert).length,
    [healthList]
  );

  const manifestHariIniCount = useMemo(() => {
    const todayManifests = (data.manifest_keberangkatan || []).filter(
      (m) => m.tanggal === todayWib && m.status !== 'Kembali'
    );
    return todayManifests.length > 0
      ? todayManifests.length
      : (data.manifest_keberangkatan || []).filter((m) => m.status === 'Di Lapangan')
          .length;
  }, [data.manifest_keberangkatan, todayWib]);

  const activeUnitStats = active
    ? biayaPerUnitMap.get(active.unit.id) || { total: 0, count: 0 }
    : { total: 0, count: 0 };

  const activeDriverManifestTodayCount = useMemo(() => {
    if (!active) return 0;
    return (data.manifest_keberangkatan || []).filter(
      (m) =>
        m.tanggal === todayWib &&
        (m.armada_id === active.unit.id ||
          m.driver_nama?.toLowerCase() === user.nama_lengkap.toLowerCase())
    ).length;
  }, [data.manifest_keberangkatan, active, todayWib, user.nama_lengkap]);

  const visibleServisLogs = useMemo(() => {
    const all = data.servis_armada || [];
    if (!isDriver && historyScope === 'SEMUA') return all;
    if (!active) return [];
    return all.filter(
      (s) =>
        s.armada_id === active.unit.id ||
        s.nama_unit.toLowerCase() === active.unit.nama_unit.toLowerCase()
    );
  }, [data.servis_armada, historyScope, active, isDriver]);

  const usageLogs = useMemo(() => {
    return data.log_pemakaian_armada || [];
  }, [data.log_pemakaian_armada]);

  const activeSubView: SubView =
    subView === 'LOG_PEMAKAIAN' && !canViewUsageLog ? 'MONITOR' : subView;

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

  const handleQuickFleetUpdate = async (
    overrides: Partial<{
      tgl_ganti_oli_mesin: string;
      tgl_ganti_oli_matic: string;
      tgl_ganti_oli_gardan: string;
      tgl_ganti_ban: string;
      kondisi_crane: CraneCondition;
    }>
  ) => {
    if (!active || readOnlyExec) return;
    setSaving(true);
    try {
      await apiFetch(`/api/driver-armada/${active.unit.kode_unit || active.unit.id}`, {
        method: 'PATCH',
        token,
        body: {
          tgl_ganti_oli_mesin:
            overrides.tgl_ganti_oli_mesin || active.oliMesin.lastReplacedDate,
          ...(overrides.tgl_ganti_oli_matic || active.isInnovaMaticFormat
            ? {
                tgl_ganti_oli_matic:
                  overrides.tgl_ganti_oli_matic || active.oliMatic.lastReplacedDate,
              }
            : {}),
          tgl_ganti_oli_gardan:
            overrides.tgl_ganti_oli_gardan || active.oliGardan.lastReplacedDate,
          tgl_ganti_ban: overrides.tgl_ganti_ban || active.ban.lastReplacedDate,
          kondisi_crane: overrides.kondisi_crane || active.craneCondition,
          driver_aktif: user.nama_lengkap,
        },
      });
      await onRefresh();
      onNotify(
        overrides.kondisi_crane &&
          overrides.kondisi_crane !== 'Normal' &&
          active.hasCrane
          ? `Unit ${active.unit.kode_unit} diperbarui & notifikasi Crane dikirim ke 3 Direktur.`
          : `Data perawatan ${active.unit.kode_unit} berhasil disinkronkan real-time.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveServis = async () => {
    if (!active || readOnlyExec) return;
    setSaving(true);
    try {
      await apiFetch('/api/servis-armada', {
        method: 'POST',
        token,
        body: {
          tanggal: todayWib,
          armada_id: active.unit.id,
          kode_unit: active.unit.kode_unit,
          jenis_servis: srvJenis,
          bengkel_vendor: srvBengkel,
          biaya: srvBiaya,
          keterangan: `Pencatatan cepat ${active.unit.kode_unit} oleh ${user.nama_lengkap}`,
          rekening_id: canUseRekening && srvRekeningId ? srvRekeningId : undefined,
          kondisi_terbaru: srvKondisi,
        },
      });
      setShowQuickServis(false);
      await onRefresh();
      onNotify(
        `Servis ${active.unit.kode_unit} (${srvJenis}) berhasil dicatat ke database.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPengajuanServis = async () => {
    if (!active || readOnlyExec) return;
    const nominalAjuan = srvBiaya > 0 ? srvBiaya : 1_500_000;
    setSaving(true);
    try {
      await apiFetch('/api/pengajuan-alat', {
        method: 'POST',
        token,
        body: {
          nama_alat: `${srvJenis} · ${active.unit.nama_unit} (${active.unit.plat_nomor})`,
          kategori: 'Servis Kendaraan',
          qty: 1,
          satuan: 'Paket',
          estimasi_harga_satuan: nominalAjuan,
          proyek_terkait: `${active.unit.kode_unit} · ${active.unit.plat_nomor}`,
          prioritas: active.hasH7Alert || active.hasCraneAlert ? 'Kritis' : 'Mendesak',
          keterangan: `Estimasi vendor ${srvBengkel} · Diajukan 1-klik oleh ${user.nama_lengkap}`,
        },
      });
      setShowQuickServis(false);
      await onRefresh();
      onNotify(
        `Pengajuan servis ${active.unit.kode_unit} terkirim ke Tab Pengajuan (DirKeu & DirUt).`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWaTeknisi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminAplikasi) {
      onNotify(
        'Akses ditolak. Hanya Admin Aplikasi yang dapat mengubah nomor WhatsApp teknisi.',
        'error'
      );
      return;
    }
    setWaSaving(true);
    try {
      const saved = await saveWaTeknisiNumber(waTeknisiInput, user);
      setWaTeknisiSaved(saved);
      setWaTeknisiInput(saved);
      onNotify(
        `Nomor WhatsApp teknisi armada berhasil disimpan (${saved}) ke Supabase.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setWaSaving(false);
    }
  };

  const handleSendServisToWa = async () => {
    if (!active) return;
    setWaSending(true);
    try {
      const nomorWa = await fetchWaTeknisiNumber();
      if (!nomorWa) {
        onNotify(
          'Nomor WhatsApp teknisi belum diatur oleh Admin Aplikasi di Pengaturan Armada.',
          'error'
        );
        return;
      }
      const estimasiLabel =
        srvBiaya > 0
          ? `${formatRupiah(srvBiaya)} (Vendor: ${srvBengkel}, Kondisi: ${srvKondisi})`
          : `Belum ditentukan / perlu pengecekan (Vendor: ${srvBengkel}, Kondisi: ${srvKondisi})`;
      const waUrl = buildServisWaUrl({
        nomorWa,
        namaUnit: active.unit.nama_unit,
        platNomor: active.unit.plat_nomor || '-',
        driverPelapor: user.nama_lengkap,
        jenisServis: srvJenis,
        estimasiBiayaLabel: estimasiLabel,
        keluhanDetail: srvKeluhan.trim(),
      });
      openExternalWaLink(waUrl);
      onNotify(
        `Membuka WhatsApp Teknisi (${nomorWa}) dengan format laporan servis ${active.unit.kode_unit}.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setWaSending(false);
    }
  };

  const kpiCards = isDriver
    ? [
        {
          label: 'Armada Aktif Hari Ini',
          value: active ? active.unit.kode_unit : '-',
          subtitle: active
            ? `${active.unit.nama_unit} · ${active.unit.plat_nomor}`
            : 'Belum ada unit dipilih',
          icon: Truck,
          accent: 'text-sky-400',
        },
        {
          label: 'Status Perawatan Unit',
          value: active
            ? active.hasH7Alert || active.hasCraneAlert
              ? 'Perlu Cek'
              : 'Prima'
            : '-',
          subtitle: active
            ? active.hasH7Alert || active.hasCraneAlert
              ? 'Ada komponen H-7 / crane perlu perhatian'
              : 'Semua komponen dalam batas aman'
            : '-',
          icon:
            active && (active.hasH7Alert || active.hasCraneAlert)
              ? ShieldAlert
              : CheckCircle2,
          accent:
            active && (active.hasH7Alert || active.hasCraneAlert)
              ? 'text-rose-400'
              : 'text-emerald-400',
        },
        {
          label: 'Biaya Servis Unit Bulan Ini',
          value: formatRupiah(activeUnitStats.total),
          subtitle: `${activeUnitStats.count} riwayat servis unit ini`,
          icon: Wrench,
          accent: 'text-amber-400',
        },
        {
          label: 'Manifest Unit Hari Ini',
          value: String(activeDriverManifestTodayCount),
          subtitle: `Driver aktif: ${user.nama_lengkap}`,
          icon: ClipboardList,
          accent: 'text-emerald-400',
        },
      ]
    : [
        {
          label: 'Total Armada Operasional',
          value: `${healthList.length} Unit`,
          subtitle: `${healthList.length - alertCount} siap operasi · terdaftar di Supabase`,
          icon: Truck,
          accent: 'text-sky-400',
        },
        {
          label: 'Unit Perlu Perhatian (H-7 / Crane)',
          value: String(alertCount),
          subtitle:
            alertCount > 0
              ? `${alertCount} unit jatuh tempo oli/ban atau crane`
              : 'Semua unit dalam kondisi normal',
          icon: alertCount > 0 ? ShieldAlert : CheckCircle2,
          accent: alertCount > 0 ? 'text-rose-400' : 'text-emerald-400',
        },
        {
          label: 'Total Biaya Servis Bulan Ini',
          value: formatRupiah(totalBiayaBulanIni),
          subtitle: `${totalTransaksiBulanIni} riwayat servis bulan berjalan`,
          icon: Wrench,
          accent: 'text-amber-400',
        },
        {
          label: 'Manifest Keberangkatan Hari Ini',
          value: String(manifestHariIniCount),
          subtitle: `${(data.manifest_keberangkatan || []).length} total manifest tercatat`,
          icon: ClipboardList,
          accent: 'text-emerald-400',
        },
      ];

  const categoryButtons: { id: CategoryFilter; label: string }[] = [
    { id: 'SEMUA', label: `Semua (${categoryCounts.SEMUA})` },
    { id: 'TRUK', label: `Truk (${categoryCounts.TRUK})` },
    { id: 'PICKUP', label: `Pick Up (${categoryCounts.PICKUP})` },
    { id: 'LCGC', label: `LCGC (${categoryCounts.LCGC})` },
    { id: 'INNOVA_YARIS', label: `Innova & Yaris (${categoryCounts.INNOVA_YARIS})` },
  ];

  const subTabs = useMemo(() => {
    const items: Array<{
      id: SubView;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: 'MONITOR', label: 'Monitor & Blueprint CAD', icon: Truck },
      {
        id: 'MANIFEST',
        label: `Manifest Keberangkatan (${data.manifest_keberangkatan?.length || 0})`,
        icon: ClipboardList,
      },
      {
        id: 'SERVIS',
        label: isDriver
          ? `Riwayat Servis Unit (${visibleServisLogs.length})`
          : `Riwayat & Catat Servis (${data.servis_armada.length})`,
        icon: History,
      },
    ];
    if (canViewUsageLog) {
      items.push({
        id: 'LOG_PEMAKAIAN',
        label: `Log Pemakaian Armada (${usageLogs.length})`,
        icon: UserCheck,
      });
    }
    return items;
  }, [
    data.manifest_keberangkatan?.length,
    data.servis_armada.length,
    visibleServisLogs.length,
    isDriver,
    canViewUsageLog,
    usageLogs.length,
  ]);

  const renderQuickServisPanel = () => {
    if (!active || readOnlyExec) return null;
    return (
      <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-400/20">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
              Catat Servis Cepat 1-Klik · {active.unit.kode_unit} ({active.unit.plat_nomor})
            </p>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              {active.unit.nama_unit}
            </h3>
          </div>
          {activeSubView === 'MONITOR' && (
            <button
              type="button"
              onClick={() => setShowQuickServis(false)}
              className="btn-neu px-3 py-1.5 !rounded-full text-[11px] font-bold self-start cursor-pointer"
            >
              Tutup Panel
            </button>
          )}
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              1. Jenis Servis / Perawatan
            </span>
            <div className="flex flex-wrap gap-1.5">
              {JENIS_SERVIS_PRESETS.map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => setSrvJenis(j)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvJenis === j ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {j}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              2. Bengkel / Vendor Pelaksana
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BENGKEL_PRESETS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setSrvBengkel(b)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvBengkel === b ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              3. Nominal Biaya Servis
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BIAYA_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setSrvBiaya(p.value)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold font-mono-num cursor-pointer ${
                    srvBiaya === p.value ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              4. Update Kondisi Unit
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KONDISI_OPTIONS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSrvKondisi(k)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvKondisi === k ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        {canUseRekening && data.rekening.length > 0 && (
          <div className="relative z-10 space-y-2 pt-1">
            <span className="text-[11px] font-bold text-[#94A3B8] block">
              5. Rekening Pembayaran (Opsional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSrvRekeningId('')}
                className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                  srvRekeningId === '' ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                Catat Saja (Tanpa Potong Kas)
              </button>
              {data.rekening.map((rek) => (
                <button
                  key={rek.id}
                  type="button"
                  onClick={() => setSrvRekeningId(rek.id)}
                  className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                    srvRekeningId === rek.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                  }`}
                >
                  {rek.nama_bank} ({formatRupiah(rek.saldo_berjalan)})
                </button>
              ))}
            </div>
          </div>
        )}

        {isDriver && (
          <div className="relative z-10 space-y-1.5 pt-1">
            <label className="text-[11px] font-bold text-[#94A3B8] block">
              5. Rincian Keluhan / Gejala Kendaraan (Opsional untuk Pesan WA Teknisi)
            </label>
            <textarea
              rows={2}
              value={srvKeluhan}
              onChange={(e) => setSrvKeluhan(e.target.value)}
              placeholder="Contoh: Mesin terdengar kasar saat tanjakan, indikator oli menyala, atau selang crane merembes..."
              className="w-full px-3.5 py-2.5 neu-inset rounded-xl text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none resize-none"
            />
          </div>
        )}

        <div
          className={`relative z-10 pt-2 border-t border-slate-400/20 ${
            isDriver
              ? 'flex flex-col gap-2.5 items-stretch'
              : 'flex flex-wrap items-center justify-end gap-2'
          }`}
        >
          <button
            type="button"
            disabled={saving || waSending}
            onClick={handleQuickPengajuanServis}
            className={`btn-neu min-h-[40px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
              isDriver ? 'w-full' : ''
            }`}
          >
            <Truck className="w-3.5 h-3.5 shrink-0" />
            <span>Ajukan ke Tab Pengajuan (ACC)</span>
          </button>

          {isDriver ? (
            <button
              type="button"
              disabled={saving || waSending}
              onClick={handleSendServisToWa}
              className="btn-silver-neu-3d w-full min-h-[44px] px-5 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {waSending ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <svg
                  className="w-4 h-4 shrink-0 text-[#0F172A]"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.82 14.22c-.25.7-1.45 1.33-2 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.6-1.21-3.06 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37h.57c.18 0 .42-.07.66.5.25.6.85 2.08.92 2.23.07.15.12.33.02.53-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.81 2.03.96.3.15.5.22.57.34.07.12.07.72-.18 1.42Z" />
                </svg>
              )}
              <span>
                {waSending
                  ? 'Mengambil Nomor Teknisi...'
                  : 'Kirim Laporan Servis ke WhatsApp Teknisi'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleQuickSaveServis}
              className="btn-silver-neu-3d min-h-[38px] px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wrench className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Menyimpan...' : 'Simpan Catatan Servis Unit Ini'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <BentoContainer className="space-y-5">
      <BentoCard>
        <FeatureHeader
          icon={Truck}
          title="Armada & Perawatan"
          subtitle={
            isDriver && active
              ? `Mode Driver Terkunci · Unit Aktif: ${active.unit.nama_unit} (${active.unit.plat_nomor}) · Blueprint CAD & spesifikasi unit Anda`
              : 'Monitoring armada operasional, Blueprint CAD interaktif, jadwal H-7 oli/ban/crane, manifest keberangkatan & biaya servis real-time'
          }
          user={user}
        />
      </BentoCard>

      {/* Banner Unit Aktif Khusus Driver dengan Tombol Ganti Armada / Selesai Pakai */}
      {isDriver && active && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative z-10 flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-slate-400/30 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="space-y-0.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Armada Aktif Anda Hari Ini · {formatTanggal(todayWib)}
                </p>
                <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                  {active.unit.nama_unit}{' '}
                  <span className="text-sky-400 font-mono-num">
                    ({active.unit.kode_unit} · {active.unit.plat_nomor})
                  </span>
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  Tampilan dikunci pada 1 unit yang sedang Anda operasikan. Klik tombol di
                  samping jika selesai bertugas atau ingin mengganti armada.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={releasing}
              onClick={handleReleaseArmada}
              className="relative z-10 btn-silver-neu-3d min-h-[42px] px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-60"
            >
              {releasing ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-4 h-4 shrink-0" />
              )}
              <span>{releasing ? 'Memproses...' : 'Ganti Armada / Selesai Pakai'}</span>
            </button>
          </div>
        </BentoCard>
      )}

      {/* Pemancar Live GPS Real-Time Khusus Driver (setelah memilih armada) */}
      {isDriver && active && (
        <BentoCard>
          <DriverLiveGpsPanel
            unit={active.unit}
            token={token}
            onNotify={onNotify}
          />
        </BentoCard>
      )}

      {/* BARIS ATAS — 4 Kartu Ringkasan (1 kolom mobile, 4 kolom desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <BentoCard key={card.label}>
              <div className="dark-metallic-card p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#94A3B8]">{card.label}</span>
                  <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-slate-400/20 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                </div>
                <div className="relative z-10 space-y-1">
                  <p className="text-2xl sm:text-3xl leading-none tracking-tight dark-metallic-number font-mono-num">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] leading-snug">{card.subtitle}</p>
                </div>
              </div>
            </BentoCard>
          );
        })}
      </div>

      {/* BARIS TENGAH — Sub-Tab, Filter Kategori & Selector Armada 1-Klik */}
      <BentoCard>
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Sub-Tampilan Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {subTabs.map(({ id, label, icon: TabIcon }) => {
                const isActive = activeSubView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSubView(id)}
                    className={`min-h-[38px] px-3.5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                      isActive ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageFleet && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="btn-silver-neu-3d min-h-[38px] px-4 py-2 !rounded-full flex items-center gap-2 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Tambah Armada Baru</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRequestPush}
                className="btn-silver-neu-3d min-h-[38px] px-4 py-2 !rounded-full flex items-center gap-2 text-xs font-extrabold cursor-pointer shrink-0"
              >
                <BellRing className="w-4 h-4 shrink-0" />
                <span>
                  {notifPerm === 'granted'
                    ? 'Notifikasi HP/Laptop Aktif'
                    : 'Aktifkan Notifikasi HP/Laptop'}
                </span>
              </button>
            </div>
          </div>

          {/* Filter Kategori + Grid Selector Armada 1-Klik (DISEMBUNYIKAN TOTAL UNTUK DRIVER) */}
          {!isDriver && activeSubView !== 'MANIFEST' && activeSubView !== 'LOG_PEMAKAIAN' && (
            <>
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-400/15">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryButtons.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        categoryFilter === cat.id
                          ? 'btn-silver-neu-3d'
                          : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-bold text-[#94A3B8]">
                  Pilih 1 unit untuk melihat Blueprint CAD &amp; aksi servis cepat
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredHealth.map((h) => {
                  const isSelected = active?.unit.id === h.unit.id;
                  const urgent = h.hasH7Alert || h.hasCraneAlert;
                  const unitStats = biayaPerUnitMap.get(h.unit.id) || {
                    total: 0,
                    count: 0,
                  };
                  return (
                    <div
                      key={h.unit.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(h.unit.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(h.unit.id);
                        }
                      }}
                      className={`p-3 !rounded-2xl text-left cursor-pointer transition-transform active:scale-[0.99] flex flex-col justify-between gap-1.5 outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        isSelected
                          ? 'btn-silver-neu-3d'
                          : urgent
                            ? 'dark-metallic-card border border-rose-500/50'
                            : 'dark-metallic-card'
                      }`}
                    >
                      <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                        <span
                          className={`text-[11px] font-extrabold font-mono-num ${
                            isSelected ? 'text-[#0F172A]' : 'text-sky-400'
                          }`}
                        >
                          {h.unit.kode_unit} · {h.unit.plat_nomor}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            urgent
                              ? isSelected
                                ? 'bg-rose-600 text-white'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                          }`}
                        >
                          {urgent ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          <span>{urgent ? 'Perlu Servis' : 'Baik'}</span>
                        </span>
                      </div>

                      <div className="relative z-10">
                        <p
                          className={`text-xs font-extrabold truncate ${
                            isSelected ? 'text-[#050507]' : 'text-[#F8FAFC]'
                          }`}
                        >
                          {h.unit.nama_unit}
                        </p>
                        <p
                          className={`text-[10px] truncate ${
                            isSelected
                              ? 'text-slate-700 font-semibold'
                              : 'text-[#94A3B8]'
                          }`}
                        >
                          Pemegang: {h.unit.driver_aktif || h.unit.pemegang || '-'}
                          {h.hasCrane ? ' · CRANE' : ''}
                        </p>
                      </div>

                      <div
                        className={`relative z-10 flex items-center justify-between text-[10px] pt-1 border-t ${
                          isSelected
                            ? 'border-slate-900/15 text-slate-800'
                            : 'border-slate-400/15 text-[#94A3B8]'
                        }`}
                      >
                        <span>Servis Bln Ini ({unitStats.count}x)</span>
                        <span
                          className={`font-mono-num font-extrabold ${
                            isSelected
                              ? 'text-[#050507]'
                              : 'dark-metallic-number text-xs'
                          }`}
                        >
                          {formatRupiah(unitStats.total)}
                        </span>
                      </div>

                      {canManageFleet && (
                        <div
                          className={`relative z-10 flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t ${
                            isSelected ? 'border-slate-900/15' : 'border-slate-400/15'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(h.unit);
                            }}
                            className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                              isSelected
                                ? 'btn-neu text-slate-900 bg-white/40'
                                : 'btn-silver-neu-3d text-slate-900'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Unit</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(h.unit);
                            }}
                            className={`px-2.5 py-1 !rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                              isSelected
                                ? 'btn-neu text-rose-800 bg-rose-500/20'
                                : 'btn-neu text-rose-300 bg-rose-500/15'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus Armada</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </BentoCard>

      {/* BARIS BAWAH 1 — Sub-Tampilan MANIFEST KEBERANGKATAN */}
      {activeSubView === 'MANIFEST' && (
        <ManifestTimPanel
          data={data}
          user={user}
          token={token}
          canCreate={!readOnlyExec}
          canUpdateStatus={!readOnlyExec}
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      )}

      {/* Peta Live GPS Tracking Khusus Direktur Utama & Manager Teknik */}
      {canViewLiveGpsMap && activeSubView === 'MONITOR' && (
        <BentoCard>
          <FleetLiveGpsMap
            armada={data.armada || []}
            onSelectUnit={(unitId) => setSelectedId(unitId)}
          />
        </BentoCard>
      )}

      {/* Pengaturan Nomor WhatsApp Teknisi Armada — KHUSUS ADMIN APLIKASI */}
      {isAdminAplikasi && (activeSubView === 'MONITOR' || activeSubView === 'SERVIS') && (
        <BentoCard>
          <form
            onSubmit={handleSaveWaTeknisi}
            className="dark-metallic-card p-4 sm:p-5 space-y-3"
          >
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
                  <svg
                    className="w-5 h-5 text-emerald-300"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.82 14.22c-.25.7-1.45 1.33-2 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.6-1.21-3.06 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37h.57c.18 0 .42-.07.66.5.25.6.85 2.08.92 2.23.07.15.12.33.02.53-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.81 2.03.96.3.15.5.22.57.34.07.12.07.72-.18 1.42Z" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    Pengaturan Nomor WhatsApp Teknisi Armada
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    Khusus Admin Aplikasi · Tujuan otomatis saat Driver menekan tombol kirim laporan servis ke WhatsApp Teknisi.
                  </p>
                </div>
              </div>
              {waTeknisiSaved && (
                <span className="text-[11px] font-bold font-mono-num text-emerald-300 shrink-0">
                  Aktif: +{waTeknisiSaved}
                </span>
              )}
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row gap-2.5">
              <input
                type="tel"
                inputMode="numeric"
                value={waTeknisiInput}
                onChange={(e) => setWaTeknisiInput(e.target.value)}
                placeholder={waLoading ? 'Memuat nomor tersimpan...' : 'Contoh: 6281234567890'}
                disabled={waLoading || waSaving}
                className="flex-1 min-h-[42px] px-3.5 py-2 neu-inset rounded-xl text-sm font-mono-num text-[#F8FAFC] placeholder:text-[#94A3B8]/60 outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={waLoading || waSaving || !normalizeWaNumber(waTeknisiInput)}
                className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
              >
                {waSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{waSaving ? 'Menyimpan...' : 'Simpan Nomor Teknisi'}</span>
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* BARIS BAWAH 2 — Sub-Tampilan MONITOR & BLUEPRINT CAD INTERAKTIF */}
      {activeSubView === 'MONITOR' && active && (
        <div className="space-y-4">
          <FleetBlueprintViewer
            key={active.unit.id}
            health={active}
            saving={saving}
            readOnly={readOnlyExec}
            showSpecsAlways={isDriver}
            onQuickCraneUpdate={(status) =>
              handleQuickFleetUpdate({ kondisi_crane: status })
            }
            onQuickReplaceToday={(field) => handleQuickFleetUpdate({ [field]: todayWib })}
            onOpenQuickService={
              !readOnlyExec ? () => setShowQuickServis((v) => !v) : undefined
            }
          />

          {showQuickServis && renderQuickServisPanel()}
        </div>
      )}

      {/* BARIS BAWAH 3 — Sub-Tampilan RIWAYAT & CATAT SERVIS */}
      {activeSubView === 'SERVIS' && (
        <div className="space-y-4">
          {renderQuickServisPanel()}

          <BentoCard>
            <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                    Riwayat Servis &amp; Perawatan Armada
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    {isDriver && active
                      ? `Menampilkan riwayat servis khusus unit aktif Anda: ${active.unit.kode_unit}`
                      : 'Data riil biaya perawatan & nota bengkel dari database Supabase'}
                  </p>
                </div>
                {!isDriver && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHistoryScope('SEMUA')}
                      className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        historyScope === 'SEMUA'
                          ? 'btn-silver-neu-3d'
                          : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Semua Unit ({data.servis_armada.length})
                    </button>
                    {active && (
                      <button
                        type="button"
                        onClick={() => setHistoryScope('UNIT')}
                        className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          historyScope === 'UNIT'
                            ? 'btn-silver-neu-3d'
                            : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        Khusus {active.unit.kode_unit}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {visibleServisLogs.length === 0 ? (
                <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
                  Belum ada riwayat servis tercatat untuk pilihan armada ini.
                </div>
              ) : (
                <div className="relative z-10 divide-y divide-slate-400/15">
                  {visibleServisLogs.map((srv) => (
                    <div
                      key={srv.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs text-[#94A3B8] font-mono-num">
                          {formatTanggal(srv.tanggal)} ·{' '}
                          <span className="font-sans font-semibold text-[#F8FAFC]">
                            {srv.bengkel_vendor}
                          </span>
                        </p>
                        <p className="text-sm font-bold text-[#F8FAFC]">
                          {srv.nama_unit} — {srv.jenis_servis}
                        </p>
                        {srv.keterangan && (
                          <p className="text-xs text-[#94A3B8]">{srv.keterangan}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-base sm:text-lg font-bold dark-metallic-number font-mono-num">
                          {formatRupiah(srv.biaya)}
                        </span>
                        {srv.foto_nota_url && (
                          <button
                            type="button"
                            onClick={() => setNotaPreview(srv.foto_nota_url!)}
                            className="btn-silver-neu-3d px-3 py-1.5 !rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Nota</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </BentoCard>
        </div>
      )}

      {/* BARIS BAWAH 4 — Sub-Tampilan LOG PEMAKAIAN ARMADA (khusus admin_aplikasi, admin_kantor, manager_teknik, staf_teknik) */}
      {activeSubView === 'LOG_PEMAKAIAN' && canViewUsageLog && (
        <BentoCard>
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-400/15">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
                  Log Pemakaian Armada
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  Riwayat real-time pemilihan unit armada oleh Driver dari tabel
                  log_pemakaian_armada
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-slate-400/25 text-[11px] font-extrabold text-[#CBD5E1] self-start sm:self-center">
                {usageLogs.length} Catatan
              </span>
            </div>

            {usageLogs.length === 0 ? (
              <div className="relative z-10 neu-inset rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
                Belum ada riwayat pemakaian armada yang tercatat.
              </div>
            ) : (
              <>
                {/* Mobile Cards (grid-cols-1) */}
                <div className="relative z-10 md:hidden grid grid-cols-1 gap-3">
                  {usageLogs.map((log) => {
                    const isActiveLog = log.status === 'Sedang Dipakai';
                    return (
                      <div key={log.id} className="dark-metallic-card p-4 space-y-2.5">
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-num font-bold text-[#94A3B8]">
                            {formatTanggal(log.tanggal)} · {log.jam_mulai}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              isActiveLog
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            }`}
                          >
                            {log.status}
                            {!isActiveLog && log.jam_selesai ? ` (${log.jam_selesai})` : ''}
                          </span>
                        </div>
                        <div className="relative z-10 space-y-0.5">
                          <p className="text-sm font-extrabold text-[#F8FAFC]">
                            {log.driver_nama}
                          </p>
                          <p className="text-xs font-semibold text-sky-400">
                            {log.nama_armada} ·{' '}
                            <span className="font-mono-num">{log.plat_nomor}</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="relative z-10 hidden md:block overflow-x-auto neu-inset rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400/20 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="py-3 px-4 font-extrabold">Tanggal</th>
                        <th className="py-3 px-4 font-extrabold">Jam Mulai</th>
                        <th className="py-3 px-4 font-extrabold">Nama Driver</th>
                        <th className="py-3 px-4 font-extrabold">
                          Unit Armada &amp; Plat Nomor
                        </th>
                        <th className="py-3 px-4 font-extrabold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-400/15">
                      {usageLogs.map((log) => {
                        const isActiveLog = log.status === 'Sedang Dipakai';
                        return (
                          <tr key={log.id} className="hover:bg-white/[0.03]">
                            <td className="py-3 px-4 font-mono-num text-[#E2E8F0] whitespace-nowrap">
                              {formatTanggal(log.tanggal)}
                            </td>
                            <td className="py-3 px-4 font-mono-num font-bold text-[#F8FAFC] whitespace-nowrap">
                              {log.jam_mulai}
                              {!isActiveLog && log.jam_selesai && (
                                <span className="text-[#94A3B8] font-normal">
                                  {' '}
                                  – {log.jam_selesai}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-bold text-[#F8FAFC]">
                              {log.driver_nama}
                            </td>
                            <td className="py-3 px-4 text-[#E2E8F0]">
                              <span className="font-bold">{log.nama_armada}</span>{' '}
                              <span className="text-sky-400 font-mono-num">
                                ({log.plat_nomor})
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                  isActiveLog
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </BentoCard>
      )}

      {/* Modal Preview Nota Bengkel */}
      {notaPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setNotaPreview(null)}
        >
          <div
            className="silver-frame-3d max-w-lg w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dark-metallic-card p-4 w-full space-y-3">
              <div className="relative z-10 flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#F8FAFC]">
                  Nota Bengkel / Perawatan
                </h4>
                <button
                  type="button"
                  onClick={() => setNotaPreview(null)}
                  className="btn-neu p-2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={notaPreview}
                alt="Nota Bengkel"
                className="relative z-10 w-full max-h-[70vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Unit Armada (State terisolasi — tidak tertutup otomatis saat realtime update) */}
      {isAddArmadaModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="silver-frame-3d max-w-lg w-full max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className="dark-metallic-card p-5 w-full space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative z-10 flex items-center justify-between pb-2 border-b border-slate-400/20">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                    {editingUnit ? 'Edit Unit' : 'Tambah Armada Baru'}
                  </p>
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">
                    {editingUnit ? editingUnit.kode_unit : 'Registrasi Armada SMSI'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeAddArmadaModal}
                  disabled={saving}
                  aria-label="Tutup modal"
                  className="btn-neu p-2 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveArmada} className="relative z-10 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">
                      Kode Unit (cth: TRK-05)
                    </label>
                    <input
                      type="text"
                      required
                      value={formKode}
                      onChange={(e) => setFormKode(e.target.value)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                      placeholder="TRK-05"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#94A3B8]">
                      Plat Nomor
                    </label>
                    <input
                      type="text"
                      required
                      value={formPlat}
                      onChange={(e) => setFormPlat(e.target.value)}
                      className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                      placeholder="B 1234 ABC"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">
                    Nama Unit / Kendaraan
                  </label>
                  <input
                    type="text"
                    required
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                    placeholder="Truk Crane Hino Dutro"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    Kategori Armada
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {KATEGORI_OPTIONS.map((kat) => (
                      <button
                        key={kat}
                        type="button"
                        onClick={() => setFormKategori(kat)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          formKategori === kat
                            ? 'btn-silver-neu-3d'
                            : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {kat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    Fasilitas Boom Crane Hidrolik
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormPunyaCrane(false)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        !formPunyaCrane ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Tidak — Non-Crane
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPunyaCrane(true)}
                      className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                        formPunyaCrane ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      Ya — Ada Crane
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#94A3B8]">
                    Pemegang / Driver Tetap
                  </label>
                  <input
                    type="text"
                    required
                    value={formPemegang}
                    onChange={(e) => setFormPemegang(e.target.value)}
                    className="w-full bg-slate-900/60 border border-slate-400/30 rounded-xl px-3 py-2 text-xs text-white"
                    placeholder="Nama Driver"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-[#94A3B8] block">
                    Kondisi Unit
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {KONDISI_OPTIONS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFormKondisi(k)}
                        className={`px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                          formKondisi === k
                            ? 'btn-silver-neu-3d'
                            : 'btn-neu text-[#CBD5E1]'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-400/20">
                  <button
                    type="button"
                    onClick={closeAddArmadaModal}
                    disabled={saving}
                    className="btn-neu px-4 py-2 !rounded-full text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-silver-neu-3d px-5 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {saving
                        ? 'Menyimpan...'
                        : editingUnit
                          ? 'Simpan Perubahan'
                          : 'Tambah Armada Baru'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Armada (pengganti window.confirm) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="silver-frame-3d max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              className="dark-metallic-card p-5 w-full space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative z-10 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-rose-300" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">
                    Hapus Armada
                  </h3>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    Yakin ingin menghapus unit{' '}
                    <strong className="text-white">
                      {deleteTarget.nama_unit} ({deleteTarget.kode_unit} ·{' '}
                      {deleteTarget.plat_nomor})
                    </strong>
                    ? Tindakan ini menghapus unit secara permanen dari database Supabase.
                  </p>
                </div>
              </div>
              <div className="relative z-10 flex items-center justify-end gap-2 pt-2 border-t border-slate-400/20">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDeleteTarget(null)}
                  className="btn-neu px-4 py-2 !rounded-full text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmDeleteArmada}
                  className="btn-silver-neu-3d px-4 py-2 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 text-rose-700"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? 'Menghapus...' : 'Hapus Armada'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </BentoContainer>
  );
};
