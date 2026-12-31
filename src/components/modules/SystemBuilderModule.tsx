import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  LayoutList,
  Loader2,
  Play,
  Plus,
  Save,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useDynamicConfig } from '../../context/DynamicConfigContext';
import { apiFetch } from '../../lib/api';
import {
  ALL_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  OPERATIONAL_MODULES,
  ROLE_LABELS,
  type AppDataset,
  type ModuleId,
  type UserProfile,
  type UserRole,
} from '../../types';
import {
  DYNAMIC_CONFIG_SQL_SNIPPET,
  DYNAMIC_ICON_KEYS,
  RBAC_ACTIONS,
  type DynamicActionType,
  type DynamicFieldDef,
  type DynamicFieldType,
  type DynamicIconKey,
  type DynamicKpiDataSource,
  type DynamicTabConfig,
  type DynamicWidgetConfig,
  type DynamicWidgetType,
  type DynamicWorkflowEffect,
  type DynamicWorkflowRule,
  type RbacAction,
} from '../../types/dynamicConfig';
import { getDynamicIcon } from '../dynamic/DynamicIcon';
import { FeatureHeader } from '../FeatureHeader';

type BuilderTab = 'menus' | 'widgets' | 'workflows' | 'rbac';

interface BaseNavMeta {
  id: string;
  label: string;
  shortLabel: string;
}

interface SystemBuilderModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  baseNavItems: BaseNavMeta[];
  rolePermissions: Record<UserRole, ModuleId[]>;
  onRbacSaved: (updated: Record<UserRole, ModuleId[]>) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const KPI_SOURCE_OPTIONS: { value: DynamicKpiDataSource; label: string }[] = [
  { value: 'manual', label: 'Angka Manual' },
  { value: 'total_proyek', label: 'Live: Total Pekerjaan' },
  { value: 'proyek_selesai', label: 'Live: Pekerjaan Selesai' },
  { value: 'total_saldo', label: 'Live: Total Saldo Rekening' },
  { value: 'pengeluaran_bulan', label: 'Live: Pengeluaran Bulan Ini' },
  { value: 'total_karyawan', label: 'Live: Total Karyawan' },
  { value: 'total_armada', label: 'Live: Total Armada' },
  { value: 'total_persiapan', label: 'Live: Persiapan Keberangkatan' },
];

const WORKFLOW_EFFECT_OPTIONS: { key: DynamicWorkflowEffect; label: string }[] = [
  { key: 'forward_dashboard', label: 'Teruskan ke Dashboard Tujuan' },
  { key: 'send_notification', label: 'Kirim Notifikasi HP/Laptop' },
  { key: 'record_cashflow', label: 'Catat ke Arus Kas' },
];

function slugifyId(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `tab_${Date.now().toString(36)}`;
}

function getDefaultTabsForRole(role: UserRole, baseNavItems: BaseNavMeta[]): DynamicTabConfig[] {
  const allowedIds =
    role === 'admin_aplikasi'
      ? baseNavItems.map((b) => b.id)
      : (DEFAULT_ROLE_PERMISSIONS[role] || []);
  return allowedIds
    .map((id, idx): DynamicTabConfig | null => {
      const meta = baseNavItems.find((b) => b.id === id);
      if (!meta) return null;
      return {
        id: meta.id,
        role,
        label: meta.label,
        shortLabel: meta.shortLabel,
        icon: 'Layers',
        order: idx,
        hidden: false,
        isCustom: false,
      };
    })
    .filter((x): x is DynamicTabConfig => x !== null);
}

export const SystemBuilderModule: React.FC<SystemBuilderModuleProps> = ({
  token,
  user,
  baseNavItems,
  rolePermissions,
  onRbacSaved,
  onNotify,
}) => {
  const { config, saving, storageSource, saveConfig, triggerWorkflow } = useDynamicConfig();
  const [activeTab, setActiveTab] = useState<BuilderTab>('menus');
  const [showSql, setShowSql] = useState(false);

  // Guard ketat: HANYA admin_aplikasi yang boleh mengakses System & UI Builder
  if (user.role !== 'admin_aplikasi') {
    return (
      <div className="dark-metallic-card p-6 text-center space-y-2">
        <Shield className="w-8 h-8 text-rose-400 mx-auto" />
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Akses Khusus Admin Aplikasi</h2>
        <p className="text-xs text-[#94A3B8]">
          Modul System &amp; UI Builder hanya tersedia untuk peran Admin Aplikasi (Super Admin).
        </p>
      </div>
    );
  }

  // ===== TAB 1: MENU & TAB PER ROLE =====
  const [selectedRole, setSelectedRole] = useState<UserRole>('direktur_utama');
  const [newTabLabel, setNewTabLabel] = useState('');
  const [newTabShort, setNewTabShort] = useState('');
  const [newTabIcon, setNewTabIcon] = useState<DynamicIconKey>('Star');

  const effectiveRoleTabs = useMemo<DynamicTabConfig[]>(() => {
    const saved = config.roleMenus[selectedRole];
    if (saved && saved.length > 0) {
      return [...saved].sort((a, b) => a.order - b.order);
    }
    return getDefaultTabsForRole(selectedRole, baseNavItems);
  }, [config.roleMenus, selectedRole, baseNavItems]);

  const persistRoleTabs = async (role: UserRole, nextTabs: DynamicTabConfig[]) => {
    const ordered = nextTabs.map((t, idx) => ({ ...t, order: idx }));
    await saveConfig({
      ...config,
      roleMenus: {
        ...config.roleMenus,
        [role]: ordered,
      },
    });
  };

  const handleAddTab = async () => {
    if (!newTabLabel.trim()) {
      onNotify('Masukkan nama tab baru terlebih dahulu.', 'error');
      return;
    }
    const id = `custom_${slugifyId(newTabLabel)}_${Date.now().toString(36).slice(-3)}`;
    const nextTabs: DynamicTabConfig[] = [
      ...effectiveRoleTabs,
      {
        id,
        role: selectedRole,
        label: newTabLabel.trim(),
        shortLabel: (newTabShort.trim() || newTabLabel.trim()).slice(0, 14),
        icon: newTabIcon,
        order: effectiveRoleTabs.length,
        hidden: false,
        isCustom: true,
      },
    ];
    try {
      await persistRoleTabs(selectedRole, nextTabs);
      setNewTabLabel('');
      setNewTabShort('');
      onNotify(`Tab "${newTabLabel.trim()}" ditambahkan ke ${ROLE_LABELS[selectedRole]} secara real-time!`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleMoveTab = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= effectiveRoleTabs.length) return;
    const copy = [...effectiveRoleTabs];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    try {
      await persistRoleTabs(selectedRole, copy);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleUpdateTabField = async (
    tabId: string,
    patch: Partial<DynamicTabConfig>
  ) => {
    const copy = effectiveRoleTabs.map((t) => (t.id === tabId ? { ...t, ...patch } : t));
    try {
      await persistRoleTabs(selectedRole, copy);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleDeleteTab = async (tabId: string) => {
    const copy = effectiveRoleTabs.filter((t) => t.id !== tabId);
    try {
      await persistRoleTabs(selectedRole, copy);
      onNotify('Tab berhasil dihapus dari konfigurasi role.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  // ===== TAB 2: BUILDER SECTION, CARD & TOMBOL DINAMIS =====
  const [widgetRole, setWidgetRole] = useState<UserRole>('direktur_utama');
  const widgetTabOptions = useMemo(() => {
    const saved = config.roleMenus[widgetRole];
    if (saved && saved.length > 0) return [...saved].sort((a, b) => a.order - b.order);
    return getDefaultTabsForRole(widgetRole, baseNavItems);
  }, [config.roleMenus, widgetRole, baseNavItems]);
  const [widgetTabId, setWidgetTabId] = useState<string>('dashboard');
  const resolvedWidgetTabId = widgetTabOptions.some((t) => t.id === widgetTabId)
    ? widgetTabId
    : widgetTabOptions[0]?.id || 'dashboard';

  const [wType, setWType] = useState<DynamicWidgetType>('kpi_card');
  const [wTitle, setWTitle] = useState('');
  const [wSubtitle, setWSubtitle] = useState('');
  const [wColSpan, setWColSpan] = useState<1 | 2>(1);
  // KPI state
  const [kpiSource, setKpiSource] = useState<DynamicKpiDataSource>('total_proyek');
  const [kpiManualValue, setKpiManualValue] = useState('0');
  const [kpiAccent, setKpiAccent] = useState<'silver' | 'emerald' | 'sky' | 'amber' | 'rose'>('sky');
  // Form / Table fields state
  const [draftFields, setDraftFields] = useState<DynamicFieldDef[]>([
    { id: 'f1', label: 'Nama Item', type: 'text', required: true },
    { id: 'f2', label: 'Jumlah / Catatan', type: 'text', required: false },
  ]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<DynamicFieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  // Action button state
  const [btnLabel, setBtnLabel] = useState('Hubungi WA');
  const [btnActionType, setBtnActionType] = useState<DynamicActionType>('whatsapp');
  const [btnTargetUrl, setBtnTargetUrl] = useState('https://');
  const [btnPhone, setBtnPhone] = useState('6281234567890');
  const [btnMessage, setBtnMessage] = useState('Halo tim PT SMSI, mohon update progres hari ini.');
  const [btnTargetTab, setBtnTargetTab] = useState('progres_pekerjaan');
  const [btnWorkflowId, setBtnWorkflowId] = useState('');

  const activeWidgets = useMemo(
    () =>
      (config.widgets || [])
        .filter((w) => w.role === widgetRole && w.tabId === resolvedWidgetTabId)
        .sort((a, b) => a.order - b.order),
    [config.widgets, widgetRole, resolvedWidgetTabId]
  );

  const handleAddField = () => {
    if (!newFieldLabel.trim()) return;
    setDraftFields((prev) => [
      ...prev,
      {
        id: `f_${Date.now().toString(36)}`,
        label: newFieldLabel.trim(),
        type: newFieldType,
        options:
          newFieldType === 'select'
            ? newFieldOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
      },
    ]);
    setNewFieldLabel('');
    setNewFieldOptions('');
  };

  const handleAddWidget = async () => {
    if (!wTitle.trim()) {
      onNotify('Masukkan judul section/kartu terlebih dahulu.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const id = `wdg-${Date.now().toString(36)}`;
    const newWidget: DynamicWidgetConfig = {
      id,
      role: widgetRole,
      tabId: resolvedWidgetTabId,
      type: wType,
      title: wTitle.trim(),
      subtitle: wSubtitle.trim() || undefined,
      order: activeWidgets.length,
      colSpan: wType === 'custom_form' || wType === 'editable_table' ? 2 : wColSpan,
      fields: wType === 'custom_form' || wType === 'editable_table' ? draftFields : undefined,
      kpi:
        wType === 'kpi_card'
          ? {
              value: kpiManualValue,
              subtitle: wSubtitle.trim() || 'Data dinamis real-time',
              accent: kpiAccent,
              dataSource: kpiSource,
            }
          : undefined,
      actionButton:
        wType === 'action_button'
          ? {
              label: btnLabel.trim() || 'Jalankan Aksi',
              actionType: btnActionType,
              targetUrl: btnActionType === 'link' ? btnTargetUrl.trim() : undefined,
              phone: btnActionType === 'whatsapp' ? btnPhone.trim() : undefined,
              messageTemplate: btnActionType === 'whatsapp' ? btnMessage.trim() : undefined,
              targetTabId: btnActionType === 'navigate_tab' ? btnTargetTab : undefined,
              workflowId: btnActionType === 'trigger_workflow' ? btnWorkflowId : undefined,
            }
          : undefined,
      dataTableKey: `tbl_${slugifyId(wTitle)}_${id.slice(-4)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await saveConfig({
        ...config,
        widgets: [...(config.widgets || []), newWidget],
      });
      setWTitle('');
      setWSubtitle('');
      onNotify(`Komponen "${newWidget.title}" ditambahkan ke ${ROLE_LABELS[widgetRole]}!`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleDeleteWidget = async (id: string) => {
    try {
      await saveConfig({
        ...config,
        widgets: (config.widgets || []).filter((w) => w.id !== id),
      });
      onNotify('Komponen berhasil dihapus.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  // ===== TAB 3: WORKFLOW & NOTIFIKASI =====
  const [wfName, setWfName] = useState('');
  const [wfSourceRole, setWfSourceRole] = useState<UserRole>('laden');
  const [wfTrigger, setWfTrigger] = useState('');
  const [wfTargetRole, setWfTargetRole] = useState<UserRole>('staf_teknik');
  const [wfEffects, setWfEffects] = useState<DynamicWorkflowEffect[]>([
    'forward_dashboard',
    'send_notification',
  ]);
  const [wfCashflowType, setWfCashflowType] = useState<'MASUK' | 'KELUAR'>('KELUAR');
  const [wfCashflowCategory, setWfCashflowCategory] = useState('Operasional Otomatis');
  const [wfNominal, setWfNominal] = useState('');

  const toggleWfEffect = (eff: DynamicWorkflowEffect) => {
    setWfEffects((prev) =>
      prev.includes(eff) ? prev.filter((e) => e !== eff) : [...prev, eff]
    );
  };

  const handleAddWorkflow = async () => {
    if (!wfName.trim() || !wfTrigger.trim()) {
      onNotify('Isi nama alur dan aksi pemicu terlebih dahulu.', 'error');
      return;
    }
    const rule: DynamicWorkflowRule = {
      id: `wf-${Date.now().toString(36)}`,
      name: wfName.trim(),
      sourceRole: wfSourceRole,
      triggerAction: wfTrigger.trim(),
      targetRole: wfTargetRole,
      effects: wfEffects.length > 0 ? wfEffects : ['send_notification'],
      cashflowType: wfEffects.includes('record_cashflow') ? wfCashflowType : undefined,
      cashflowCategory: wfEffects.includes('record_cashflow') ? wfCashflowCategory : undefined,
      defaultNominal: wfEffects.includes('record_cashflow') ? Number(wfNominal || 0) : undefined,
      active: true,
      createdAt: new Date().toISOString(),
    };
    try {
      await saveConfig({
        ...config,
        workflows: [rule, ...(config.workflows || [])],
      });
      setWfName('');
      setWfTrigger('');
      setWfNominal('');
      onNotify(`Aturan workflow "${rule.name}" berhasil disimpan.`);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleToggleWorkflow = async (id: string) => {
    try {
      await saveConfig({
        ...config,
        workflows: (config.workflows || []).map((r) =>
          r.id === id ? { ...r, active: !r.active } : r
        ),
      });
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    try {
      await saveConfig({
        ...config,
        workflows: (config.workflows || []).filter((r) => r.id !== id),
      });
      onNotify('Aturan workflow dihapus.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  // ===== TAB 4: MATRIKS HAK AKSES RBAC CEPAT =====
  const [rbacRole, setRbacRole] = useState<UserRole>('manager_teknik');
  const [savingRbac, setSavingRbac] = useState(false);

  const getRbacValue = (role: UserRole, modId: string, action: RbacAction): boolean => {
    if (role === 'admin_aplikasi') return true;
    const explicit = config.rbacActions[role]?.[modId]?.[action];
    if (typeof explicit === 'boolean') return explicit;
    if (action === 'view') {
      return (rolePermissions[role] || DEFAULT_ROLE_PERMISSIONS[role] || []).includes(
        modId as ModuleId
      );
    }
    return true;
  };

  const handleToggleRbac = async (role: UserRole, modId: string, action: RbacAction) => {
    if (role === 'admin_aplikasi') return;
    const currentVal = getRbacValue(role, modId, action);
    const nextVal = !currentVal;
    const prevRoleMap = config.rbacActions[role] || {};
    const prevModMap = prevRoleMap[modId] || {};

    const nextConfig = {
      ...config,
      rbacActions: {
        ...config.rbacActions,
        [role]: {
          ...prevRoleMap,
          [modId]: {
            ...prevModMap,
            [action]: nextVal,
          },
        },
      },
    };

    try {
      await saveConfig(nextConfig);

      // Sinkronkan juga hak 'view' langsung ke /api/rbac agar sidebar semua perangkat langsung berubah
      if (action === 'view') {
        setSavingRbac(true);
        const curList = rolePermissions[role] || DEFAULT_ROLE_PERMISSIONS[role] || [];
        const updatedList = nextVal
          ? Array.from(new Set([...curList, modId as ModuleId]))
          : curList.filter((m) => m !== modId);
        const nextMatrix: Record<UserRole, ModuleId[]> = {
          ...rolePermissions,
          [role]: updatedList,
        };
        try {
          const res = await apiFetch<{ role_permissions: Record<UserRole, ModuleId[]> }>(
            '/api/rbac',
            { method: 'PUT', token, body: { role_permissions: nextMatrix } }
          );
          onRbacSaved(res.role_permissions || nextMatrix);
        } catch {
          onRbacSaved(nextMatrix);
        } finally {
          setSavingRbac(false);
        }
      }
      onNotify(
        `Hak ${RBAC_ACTIONS.find((a) => a.key === action)?.label} pada modul ${modId} untuk ${ROLE_LABELS[role]}: ${nextVal ? 'AKTIF' : 'NONAKTIF'}.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(DYNAMIC_CONFIG_SQL_SNIPPET);
      onNotify('Skrip SQL app_dynamic_config disalin ke clipboard.');
    } catch {
      onNotify('Gagal menyalin SQL, silakan pilih teks secara manual.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <FeatureHeader
        icon={Sliders}
        title="System & UI Builder"
        subtitle="Pusat Kendali Tanpa Kode (Khusus Admin Aplikasi) · Perubahan tersinkronisasi real-time ke seluruh PC & PWA HP."
        user={user}
      />

      {/* Bar Info Penyimpanan + Tombol SQL */}
      <div className="dark-metallic-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs text-[#CBD5E1]">
          Sumber Konfigurasi:{' '}
          <strong className="text-[#F8FAFC] font-mono-num">public.{storageSource}</strong>
          <span className="ml-2 text-[#94A3B8]">· Versi v{config.version}</span>
          {saving && (
            <span className="ml-2 inline-flex items-center gap-1 text-sky-400">
              <Loader2 className="w-3 h-3 animate-spin" /> Menyimpan...
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowSql((s) => !s)}
          className="btn-neu min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5 text-sky-400" />
          <span>{showSql ? 'Tutup SQL Tabel' : 'SQL Tabel Native'}</span>
        </button>
      </div>

      {showSql && (
        <div className="dark-metallic-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#F8FAFC]">
              Skrip SQL Opsional (Supabase SQL Editor)
            </p>
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="btn-silver-neu-3d min-h-[34px] px-3 py-1 !rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin SQL</span>
            </button>
          </div>
          <pre className="neu-inset rounded-xl p-3 text-[11px] text-sky-200 overflow-x-auto leading-relaxed">
            {DYNAMIC_CONFIG_SQL_SNIPPET}
          </pre>
        </div>
      )}

      {/* Navigasi 4 Tab Kendali */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(
          [
            { id: 'menus', label: '1. Menu & Tab per Role', icon: LayoutList },
            { id: 'widgets', label: '2. Section, Card & Tombol', icon: Layers },
            { id: 'workflows', label: '3. Workflow & Notifikasi', icon: GitBranch },
            { id: 'rbac', label: '4. Matriks RBAC Cepat', icon: Shield },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[46px] px-3.5 py-2.5 !rounded-2xl text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-transform active:scale-[0.98] ${
                active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PENGATUR MENU & TAB PER ROLE */}
      {activeTab === 'menus' && (
        <div className="space-y-4">
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] block">
                Pilih Akun / Role (12 Peran)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {ALL_ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRole(r)}
                    className={`min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-bold text-left truncate cursor-pointer ${
                      selectedRole === r ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>

            {/* Tambah Tab Baru */}
            <div className="neu-inset rounded-2xl p-4 space-y-3 border border-slate-500/30">
              <h3 className="text-xs font-extrabold text-[#F8FAFC] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-sky-400" />
                <span>Tambah Tab Baru untuk {ROLE_LABELS[selectedRole]}</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={newTabLabel}
                  onChange={(e) => setNewTabLabel(e.target.value)}
                  placeholder="Nama Lengkap Tab"
                  className="md:col-span-2 min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
                <input
                  type="text"
                  value={newTabShort}
                  onChange={(e) => setNewTabShort(e.target.value)}
                  placeholder="Label Pendek (HP)"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
                <select
                  value={newTabIcon}
                  onChange={(e) => setNewTabIcon(e.target.value as DynamicIconKey)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                >
                  {DYNAMIC_ICON_KEYS.map((ik) => (
                    <option key={ik} value={ik}>
                      Ikon: {ik}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddTab()}
                className="btn-silver-neu-3d min-h-[40px] px-4 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Tab Real-Time</span>
              </button>
            </div>

            {/* Daftar Urutan Tab */}
            <div className="space-y-2">
              {effectiveRoleTabs.map((tab, idx) => {
                const TabIcon = getDynamicIcon(tab.icon);
                return (
                  <div
                    key={tab.id}
                    className={`neu-inset rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center gap-2.5 border ${
                      tab.hidden ? 'border-rose-500/30 opacity-65' : 'border-slate-500/25'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-600/40 flex items-center justify-center shrink-0">
                        <TabIcon className="w-4 h-4 text-sky-300" />
                      </span>
                      <input
                        type="text"
                        defaultValue={tab.label}
                        onBlur={(e) => {
                          if (e.target.value.trim() && e.target.value !== tab.label) {
                            void handleUpdateTabField(tab.id, { label: e.target.value.trim() });
                          }
                        }}
                        className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900/75 border border-slate-600/35 text-xs font-bold text-[#F8FAFC] outline-none"
                      />
                      <select
                        value={tab.icon}
                        onChange={(e) =>
                          void handleUpdateTabField(tab.id, {
                            icon: e.target.value as DynamicIconKey,
                          })
                        }
                        className="min-h-[36px] px-2 py-1 rounded-lg bg-slate-900/75 border border-slate-600/35 text-[11px] text-[#CBD5E1] outline-none"
                      >
                        {DYNAMIC_ICON_KEYS.map((ik) => (
                          <option key={ik} value={ik}>
                            {ik}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveTab(idx, -1)}
                        className="btn-neu p-2 !rounded-lg cursor-pointer disabled:opacity-40"
                        title="Naikkan urutan"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === effectiveRoleTabs.length - 1}
                        onClick={() => void handleMoveTab(idx, 1)}
                        className="btn-neu p-2 !rounded-lg cursor-pointer disabled:opacity-40"
                        title="Turunkan urutan"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateTabField(tab.id, { hidden: !tab.hidden })}
                        className="btn-neu min-h-[34px] px-2.5 py-1 !rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {tab.hidden ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-rose-400" />
                            <span>Sembunyi</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Tampil</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTab(tab.id)}
                        className="btn-neu p-2 !rounded-lg text-rose-400 cursor-pointer"
                        title="Hapus tab"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUILDER SECTION, CARD & TOMBOL DINAMIS */}
      {activeTab === 'widgets' && (
        <div className="space-y-4">
          <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#CBD5E1]">Role Target</label>
                <select
                  value={widgetRole}
                  onChange={(e) => setWidgetRole(e.target.value as UserRole)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs font-bold text-[#F8FAFC] outline-none"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#CBD5E1]">Tab Target</label>
                <select
                  value={resolvedWidgetTabId}
                  onChange={(e) => setWidgetTabId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs font-bold text-[#F8FAFC] outline-none"
                >
                  {widgetTabOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} {t.isCustom ? '(Kustom)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="neu-inset rounded-2xl p-4 space-y-3 border border-slate-500/30">
              <h3 className="text-xs font-extrabold text-[#F8FAFC]">
                Tambah Section / Kartu Baru
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'kpi_card', label: 'Kartu KPI Angka' },
                    { id: 'custom_form', label: 'Form Input & Upload' },
                    { id: 'editable_table', label: 'Tabel Data Editable' },
                    { id: 'action_button', label: 'Tombol Aksi / WA' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWType(opt.id)}
                    className={`min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-extrabold cursor-pointer ${
                      wType === opt.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={wTitle}
                  onChange={(e) => setWTitle(e.target.value)}
                  placeholder="Judul Kartu / Section"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
                <input
                  type="text"
                  value={wSubtitle}
                  onChange={(e) => setWSubtitle(e.target.value)}
                  placeholder="Subjudul / Keterangan (opsional)"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
                {(wType === 'kpi_card' || wType === 'action_button') && (
                  <select
                    value={wColSpan}
                    onChange={(e) => setWColSpan(Number(e.target.value) as 1 | 2)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  >
                    <option value={1}>Lebar: Setengah Baris (1/2)</option>
                    <option value={2}>Lebar: Penuh (1 Baris)</option>
                  </select>
                )}
              </div>

              {/* Konfigurasi KPI */}
              {wType === 'kpi_card' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <select
                    value={kpiSource}
                    onChange={(e) => setKpiSource(e.target.value as DynamicKpiDataSource)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  >
                    {KPI_SOURCE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {kpiSource === 'manual' && (
                    <input
                      type="text"
                      value={kpiManualValue}
                      onChange={(e) => setKpiManualValue(e.target.value)}
                      placeholder="Nilai Angka (mis. 120 Unit)"
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    />
                  )}
                  <select
                    value={kpiAccent}
                    onChange={(e) =>
                      setKpiAccent(e.target.value as 'silver' | 'emerald' | 'sky' | 'amber' | 'rose')
                    }
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  >
                    <option value="silver">Aksen: Silver</option>
                    <option value="emerald">Aksen: Hijau</option>
                    <option value="sky">Aksen: Biru</option>
                    <option value="amber">Aksen: Amber</option>
                    <option value="rose">Aksen: Merah</option>
                  </select>
                </div>
              )}

              {/* Konfigurasi Kolom Form / Tabel Editable */}
              {(wType === 'custom_form' || wType === 'editable_table') && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[11px] font-bold text-[#94A3B8]">
                    Daftar Kolom ({draftFields.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {draftFields.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-600/40 text-[11px] text-[#F8FAFC]"
                      >
                        {f.label} ({f.type})
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFields((prev) => prev.filter((x) => x.id !== f.id))
                          }
                          className="text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      placeholder="Nama Kolom Baru"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    />
                    <select
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as DynamicFieldType)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    >
                      <option value="text">Teks</option>
                      <option value="number">Angka</option>
                      <option value="date">Tanggal</option>
                      <option value="select">Pilihan Dropdown</option>
                      <option value="textarea">Catatan Panjang</option>
                      {wType === 'custom_form' && <option value="file">Upload File/Foto</option>}
                    </select>
                    {newFieldType === 'select' && (
                      <input
                        type="text"
                        value={newFieldOptions}
                        onChange={(e) => setNewFieldOptions(e.target.value)}
                        placeholder="Opsi (pisah koma)"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                      />
                    )}
                    <button
                      type="button"
                      onClick={handleAddField}
                      className="btn-neu min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-bold text-[#F8FAFC] cursor-pointer"
                    >
                      + Tambah Kolom
                    </button>
                  </div>
                </div>
              )}

              {/* Konfigurasi Tombol Aksi / Link / WA Gateway */}
              {wType === 'action_button' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={btnLabel}
                    onChange={(e) => setBtnLabel(e.target.value)}
                    placeholder="Label Tombol"
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  />
                  <select
                    value={btnActionType}
                    onChange={(e) => setBtnActionType(e.target.value as DynamicActionType)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                  >
                    <option value="whatsapp">WA Gateway (wa.me)</option>
                    <option value="link">Link Eksternal</option>
                    <option value="navigate_tab">Buka Tab Internal</option>
                    <option value="trigger_workflow">Jalankan Workflow</option>
                  </select>
                  {btnActionType === 'whatsapp' && (
                    <>
                      <input
                        type="text"
                        value={btnPhone}
                        onChange={(e) => setBtnPhone(e.target.value)}
                        placeholder="Nomor WA (62812...)"
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                      />
                      <input
                        type="text"
                        value={btnMessage}
                        onChange={(e) => setBtnMessage(e.target.value)}
                        placeholder="Template Pesan WA"
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                      />
                    </>
                  )}
                  {btnActionType === 'link' && (
                    <input
                      type="url"
                      value={btnTargetUrl}
                      onChange={(e) => setBtnTargetUrl(e.target.value)}
                      placeholder="https://..."
                      className="md:col-span-2 min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    />
                  )}
                  {btnActionType === 'navigate_tab' && (
                    <select
                      value={btnTargetTab}
                      onChange={(e) => setBtnTargetTab(e.target.value)}
                      className="md:col-span-2 min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    >
                      {baseNavItems.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {btnActionType === 'trigger_workflow' && (
                    <select
                      value={btnWorkflowId}
                      onChange={(e) => setBtnWorkflowId(e.target.value)}
                      className="md:col-span-2 min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                    >
                      <option value="">-- Pilih Aturan Workflow --</option>
                      {(config.workflows || []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddWidget()}
                className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Simpan &amp; Tampilkan Real-Time</span>
              </button>
            </div>

            {/* Daftar Komponen pada Tab Terpilih */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#94A3B8]">
                Komponen Terpasang pada Tab Ini ({activeWidgets.length})
              </p>
              {activeWidgets.length === 0 ? (
                <div className="neu-inset rounded-xl p-5 text-center text-xs text-[#94A3B8]">
                  Belum ada komponen dinamis pada tab ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {activeWidgets.map((w) => (
                    <div
                      key={w.id}
                      className="neu-inset rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-[#F8FAFC] truncate">{w.title}</p>
                        <p className="text-[11px] text-[#94A3B8]">
                          Tipe: {w.type} · Lebar: {w.colSpan === 2 ? 'Penuh' : '1/2'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWidget(w.id)}
                        className="btn-neu p-2 !rounded-lg text-rose-400 cursor-pointer shrink-0"
                        title="Hapus komponen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WORKFLOW & NOTIFIKASI */}
      {activeTab === 'workflows' && (
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="neu-inset rounded-2xl p-4 space-y-3 border border-slate-500/30">
            <h3 className="text-xs font-extrabold text-[#F8FAFC]">
              Buat Aturan Alur Antar-Divisi Baru
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={wfName}
                onChange={(e) => setWfName(e.target.value)}
                placeholder="Nama Alur (mis. Persetujuan Pengajuan Darurat)"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
              />
              <input
                type="text"
                value={wfTrigger}
                onChange={(e) => setWfTrigger(e.target.value)}
                placeholder="Aksi / Tombol Pemicu"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
              />
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Role Sumber</label>
                <select
                  value={wfSourceRole}
                  onChange={(e) => setWfSourceRole(e.target.value as UserRole)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#94A3B8]">Role Tujuan / Approver</label>
                <select
                  value={wfTargetRole}
                  onChange={(e) => setWfTargetRole(e.target.value as UserRole)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-[#94A3B8]">Efek Otomatis:</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {WORKFLOW_EFFECT_OPTIONS.map((eff) => {
                  const active = wfEffects.includes(eff.key);
                  return (
                    <button
                      key={eff.key}
                      type="button"
                      onClick={() => toggleWfEffect(eff.key)}
                      className={`min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${active ? '' : 'opacity-25'}`} />
                      <span className="truncate">{eff.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {wfEffects.includes('record_cashflow') && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <select
                  value={wfCashflowType}
                  onChange={(e) => setWfCashflowType(e.target.value as 'MASUK' | 'KELUAR')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                >
                  <option value="KELUAR">Arus Kas: KELUAR</option>
                  <option value="MASUK">Arus Kas: MASUK</option>
                </select>
                <input
                  type="text"
                  value={wfCashflowCategory}
                  onChange={(e) => setWfCashflowCategory(e.target.value)}
                  placeholder="Kategori Arus Kas"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
                <input
                  type="number"
                  value={wfNominal}
                  onChange={(e) => setWfNominal(e.target.value)}
                  placeholder="Nominal Default (Rp)"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-600/40 text-xs text-[#F8FAFC] outline-none"
                />
              </div>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddWorkflow()}
              className="btn-silver-neu-3d min-h-[42px] px-5 py-2 !rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Simpan Aturan Alur</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {(config.workflows || []).length === 0 ? (
              <div className="neu-inset rounded-xl p-6 text-center text-xs text-[#94A3B8]">
                Belum ada aturan workflow kustom yang ditambahkan.
              </div>
            ) : (
              (config.workflows || []).map((rule) => (
                <div
                  key={rule.id}
                  className={`neu-inset rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 border ${
                    rule.active ? 'border-emerald-500/30' : 'border-slate-600/30 opacity-65'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#F8FAFC]">{rule.name}</h4>
                    <p className="text-[11px] text-[#CBD5E1]">
                      <strong>{ROLE_LABELS[rule.sourceRole]}</strong> →{' '}
                      <span className="text-sky-300">{rule.triggerAction}</span> →{' '}
                      <strong className="text-emerald-400">{ROLE_LABELS[rule.targetRole]}</strong>
                    </p>
                    <p className="text-[10px] text-[#94A3B8]">
                      Efek:{' '}
                      {rule.effects
                        .map((e) => WORKFLOW_EFFECT_OPTIONS.find((o) => o.key === e)?.label || e)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void triggerWorkflow(rule)}
                      className="btn-neu min-h-[34px] px-3 py-1 !rounded-lg text-[11px] font-bold inline-flex items-center gap-1 text-sky-300 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Uji</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleWorkflow(rule.id)}
                      className="btn-neu min-h-[34px] px-3 py-1 !rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {rule.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWorkflow(rule.id)}
                      className="btn-neu p-2 !rounded-lg text-rose-400 cursor-pointer"
                      title="Hapus workflow"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MATRIKS HAK AKSES RBAC CEPAT */}
      {activeTab === 'rbac' && (
        <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">
                Matriks Hak Akses RBAC 1-Klik (12 Akun)
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                Atur hak Lihat, Tambah, Edit, Hapus, dan Approve per modul. Perubahan langsung berlaku real-time.
              </p>
            </div>
            {savingRbac && (
              <span className="text-xs text-sky-400 inline-flex items-center gap-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sinkron RBAC...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {ALL_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRbacRole(r)}
                className={`min-h-[38px] px-3 py-1.5 !rounded-xl text-xs font-bold text-left truncate cursor-pointer ${
                  rbacRole === r ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-600/40 text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  <th className="py-2.5 px-2">Modul</th>
                  {RBAC_ACTIONS.map((a) => (
                    <th key={a.key} className="py-2.5 px-2 text-center w-24">
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OPERATIONAL_MODULES.map((modId) => {
                  const meta = baseNavItems.find((b) => b.id === modId);
                  return (
                    <tr key={modId} className="border-b border-slate-700/30 last:border-b-0">
                      <td className="py-2.5 px-2 font-bold text-[#F8FAFC]">
                        {meta?.label || modId}
                      </td>
                      {RBAC_ACTIONS.map((a) => {
                        const enabled = getRbacValue(rbacRole, modId, a.key);
                        const locked = rbacRole === 'admin_aplikasi';
                        return (
                          <td key={a.key} className="py-2 px-2 text-center">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => void handleToggleRbac(rbacRole, modId, a.key)}
                              className={`min-w-[64px] min-h-[32px] px-2.5 py-1 !rounded-lg text-[10px] font-extrabold cursor-pointer disabled:opacity-60 ${
                                enabled ? 'btn-silver-neu-3d' : 'btn-neu text-[#94A3B8]'
                              }`}
                            >
                              {enabled ? 'ON' : 'OFF'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
