import type { UserRole } from './index';

export type DynamicIconKey =
  | 'LayoutDashboard'
  | 'Briefcase'
  | 'TrendingUp'
  | 'ClipboardCheck'
  | 'Wallet'
  | 'FileText'
  | 'Package'
  | 'CheckCircle2'
  | 'Users'
  | 'Truck'
  | 'Receipt'
  | 'Shield'
  | 'MapPin'
  | 'Wrench'
  | 'Sliders'
  | 'Layers'
  | 'Star'
  | 'Bell'
  | 'Database'
  | 'Zap'
  | 'Link'
  | 'MessageCircle'
  | 'BarChart3'
  | 'Settings';

export const DYNAMIC_ICON_KEYS: DynamicIconKey[] = [
  'LayoutDashboard',
  'Briefcase',
  'TrendingUp',
  'ClipboardCheck',
  'Wallet',
  'FileText',
  'Package',
  'CheckCircle2',
  'Users',
  'Truck',
  'Receipt',
  'Shield',
  'MapPin',
  'Wrench',
  'Sliders',
  'Layers',
  'Star',
  'Bell',
  'Database',
  'Zap',
  'Link',
  'MessageCircle',
  'BarChart3',
  'Settings',
];

export interface DynamicTabConfig {
  id: string;
  role: UserRole;
  label: string;
  shortLabel: string;
  icon: DynamicIconKey;
  order: number;
  hidden?: boolean;
  isCustom?: boolean;
}

export type DynamicWidgetType =
  | 'kpi_card'
  | 'custom_form'
  | 'editable_table'
  | 'action_button';

export type DynamicFieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'file'
  | 'textarea';

export interface DynamicFieldDef {
  id: string;
  label: string;
  type: DynamicFieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

export type DynamicKpiDataSource =
  | 'manual'
  | 'total_proyek'
  | 'proyek_selesai'
  | 'total_saldo'
  | 'pengeluaran_bulan'
  | 'total_karyawan'
  | 'total_armada'
  | 'total_persiapan';

export interface DynamicKpiConfig {
  value: string;
  subtitle: string;
  accent?: 'silver' | 'emerald' | 'sky' | 'amber' | 'rose';
  dataSource?: DynamicKpiDataSource;
}

export type DynamicActionType =
  | 'link'
  | 'whatsapp'
  | 'navigate_tab'
  | 'trigger_workflow';

export interface DynamicActionButtonConfig {
  label: string;
  actionType: DynamicActionType;
  targetUrl?: string;
  phone?: string;
  messageTemplate?: string;
  targetTabId?: string;
  workflowId?: string;
}

export interface DynamicWidgetConfig {
  id: string;
  role: UserRole;
  tabId: string;
  type: DynamicWidgetType;
  title: string;
  subtitle?: string;
  order: number;
  colSpan?: 1 | 2;
  fields?: DynamicFieldDef[];
  kpi?: DynamicKpiConfig;
  actionButton?: DynamicActionButtonConfig;
  dataTableKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type DynamicWorkflowEffect =
  | 'forward_dashboard'
  | 'send_notification'
  | 'record_cashflow';

export interface DynamicWorkflowRule {
  id: string;
  name: string;
  sourceRole: UserRole;
  triggerAction: string;
  targetRole: UserRole;
  effects: DynamicWorkflowEffect[];
  cashflowCategory?: string;
  cashflowType?: 'MASUK' | 'KELUAR';
  defaultNominal?: number;
  active: boolean;
  createdAt: string;
}

export type RbacAction = 'view' | 'create' | 'edit' | 'delete' | 'approve';

export const RBAC_ACTIONS: { key: RbacAction; label: string }[] = [
  { key: 'view', label: 'Lihat' },
  { key: 'create', label: 'Tambah' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Hapus' },
  { key: 'approve', label: 'Approve' },
];

export type RbacActionMatrix = Partial<
  Record<UserRole, Record<string, Partial<Record<RbacAction, boolean>>>>
>;

export interface AppDynamicConfig {
  version: number;
  updatedAt: string;
  updatedBy?: string;
  roleMenus: Partial<Record<UserRole, DynamicTabConfig[]>>;
  widgets: DynamicWidgetConfig[];
  workflows: DynamicWorkflowRule[];
  rbacActions: RbacActionMatrix;
}

export interface DynamicRecord {
  id: string;
  tableKey: string;
  widgetId: string;
  tabId: string;
  role: UserRole;
  data: Record<string, string | number>;
  fileUrl?: string;
  fileName?: string;
  createdBy: string;
  createdByRole: UserRole;
  createdAt: string;
  updatedAt: string;
}

export function createEmptyDynamicConfig(): AppDynamicConfig {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    roleMenus: {},
    widgets: [],
    workflows: [],
    rbacActions: {},
  };
}

export const DYNAMIC_CONFIG_SQL_SNIPPET = `-- Jalankan di Supabase SQL Editor (opsional untuk tabel native berkecepatan tinggi)
create table if not exists public.app_dynamic_config (
  id text primary key default 'global',
  config_json jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_dynamic_records (
  id text primary key,
  table_key text not null,
  widget_id text not null,
  tab_id text not null,
  role text not null,
  data jsonb not null default '{}'::jsonb,
  file_url text,
  file_name text,
  created_by text not null,
  created_by_role text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter publication supabase_realtime add table public.app_dynamic_config;
alter publication supabase_realtime add table public.app_dynamic_records;`;
