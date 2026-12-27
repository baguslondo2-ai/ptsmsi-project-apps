import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Droplets,
  Gauge,
  Info,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import type { CraneCondition } from '../types';
import {
  formatIndonesianDate,
  type ComponentCountdown,
  type FleetUnitHealth,
} from '../utils/fleetMaintenance';

export type BlueprintVariant =
  | 'truk_crane'
  | 'truk_standar'
  | 'pickup'
  | 'mpv'
  | 'hatchback';

type HotspotId = 'ban_depan' | 'ban_belakang' | 'mesin' | 'gardan' | 'crane';

interface HotspotDef {
  id: HotspotId;
  label: string;
  shortLabel: string;
  x: number;
  y: number;
  statusColor: string;
  ringColor: string;
}

interface FleetBlueprintViewerProps {
  health: FleetUnitHealth;
  saving?: boolean;
  readOnly?: boolean;
  onQuickCraneUpdate?: (status: CraneCondition) => void;
  onQuickReplaceToday?: (
    field: 'tgl_ganti_oli_mesin' | 'tgl_ganti_oli_gardan' | 'tgl_ganti_ban'
  ) => void;
}

function resolveBlueprintVariant(health: FleetUnitHealth): BlueprintVariant {
  if (health.hasCrane || /crane/i.test(health.unit.nama_unit)) {
    return 'truk_crane';
  }
  const cat = health.unit.kategori_armada;
  if (cat === 'Truk') return 'truk_standar';
  if (cat === 'Pick Up') return 'pickup';
  if (cat === 'Innova B' || cat === 'Innova G') return 'mpv';
  return 'hatchback';
}

const VARIANT_META: Record<BlueprintVariant, { label: string; spec: string }> = {
  truk_crane: {
    label: 'Blueprint Truk Crane Hidrolik',
    spec: 'Profil Samping · Kabin, Sasis, Lengan Crane & Roda Ganda',
  },
  truk_standar: {
    label: 'Blueprint Truk Bak / Box Standar',
    spec: 'Profil Samping · Kabin, Sasis, Bak Muatan & Roda Ganda',
  },
  pickup: {
    label: 'Blueprint Mobil Pick Up',
    spec: 'Profil Samping · Kabin Depan, Bak Terbuka & Suspensi',
  },
  mpv: {
    label: 'Blueprint MPV Operasional',
    spec: 'Profil Samping · Bodi 3-Baris, Kabin Mesin & Gardan Belakang',
  },
  hatchback: {
    label: 'Blueprint City Car / LCGC',
    spec: 'Profil Samping · Hatchback Kompak, Mesin & Roda',
  },
};

const STATUS_BADGE: Record<ComponentCountdown['status'], string> = {
  normal: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  warning: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  critical: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
  overdue: 'bg-rose-600/25 text-rose-200 border-rose-500/60',
};

const STATUS_LABEL: Record<ComponentCountdown['status'], string> = {
  normal: 'Normal / Prima',
  warning: 'Mendekati Servis',
  critical: 'Kritis (H-7)',
  overdue: 'Lewat Jadwal',
};

const CRANE_BADGE: Record<CraneCondition, string> = {
  Normal: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Perlu Servis': 'bg-amber-500/15 text-amber-300 border-amber-500/45',
  Kritis: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
};

function statusColors(status: ComponentCountdown['status']): {
  dot: string;
  ring: string;
} {
  if (status === 'overdue' || status === 'critical') {
    return { dot: '#FB7185', ring: '#F43F5E' };
  }
  if (status === 'warning') {
    return { dot: '#FBBF24', ring: '#F59E0B' };
  }
  return { dot: '#34D399', ring: '#10B981' };
}

function craneColors(condition: CraneCondition): { dot: string; ring: string } {
  if (condition === 'Kritis') return { dot: '#FB7185', ring: '#F43F5E' };
  if (condition === 'Perlu Servis') return { dot: '#FBBF24', ring: '#F59E0B' };
  return { dot: '#34D399', ring: '#10B981' };
}

function formatDaysText(countdown: ComponentCountdown): string {
  if (countdown.daysRemaining < 0) {
    return `Telat ${Math.abs(countdown.daysRemaining)} hari`;
  }
  if (countdown.daysRemaining === 0) return 'Jatuh tempo hari ini';
  return `${countdown.daysRemaining} hari lagi`;
}

function renderWheel(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  isDual: boolean,
  highlighted: boolean,
  strokeColor: string,
  highlightStroke: string
) {
  const ringStroke = highlighted ? highlightStroke : strokeColor;
  const strokeW = highlighted ? 2.6 : 1.75;
  return (
    <g>
      {highlighted && (
        <circle
          cx={cx}
          cy={cy}
          r={outerR + 8}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.28}
          strokeWidth={4}
          strokeDasharray="6 4"
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        fill="#07090D"
        stroke={ringStroke}
        strokeWidth={strokeW}
      />
      <circle
        cx={cx}
        cy={cy}
        r={outerR - 7}
        fill="none"
        stroke={highlighted ? '#E2E8F0' : '#475569'}
        strokeWidth={1.1}
        strokeDasharray="4 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r={innerR}
        fill="#131720"
        stroke={ringStroke}
        strokeWidth={1.4}
      />
      {isDual && (
        <circle
          cx={cx}
          cy={cy}
          r={innerR - 6}
          fill="none"
          stroke="#94A3B8"
          strokeOpacity={0.55}
          strokeWidth={1}
          strokeDasharray="3 2"
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={6}
        fill={highlighted ? '#F8FAFC' : '#64748B'}
      />
      {/* Baut velg */}
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const bx = cx + Math.cos(rad) * (innerR * 0.55);
        const by = cy + Math.sin(rad) * (innerR * 0.55);
        return (
          <circle
            key={deg}
            cx={bx}
            cy={by}
            r={1.8}
            fill={highlighted ? '#F8FAFC' : '#94A3B8'}
          />
        );
      })}
    </g>
  );
}

export const FleetBlueprintViewer: React.FC<FleetBlueprintViewerProps> = ({
  health,
  saving = false,
  readOnly = false,
  onQuickCraneUpdate,
  onQuickReplaceToday,
}) => {
  const variant = useMemo(() => resolveBlueprintVariant(health), [health]);
  const [pinnedHotspot, setPinnedHotspot] = useState<HotspotId | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<HotspotId | null>(null);

  const activeHotspot = hoveredHotspot ?? pinnedHotspot;
  const meta = VARIANT_META[variant];

  const banTone = statusColors(health.ban.status);
  const oliMesinTone = statusColors(health.oliMesin.status);
  const oliGardanTone = statusColors(health.oliGardan.status);
  const craneTone = craneColors(health.craneCondition);

  const hotspots = useMemo<HotspotDef[]>(() => {
    switch (variant) {
      case 'truk_crane':
        return [
          {
            id: 'mesin',
            label: 'Kabin & Mesin (Oli Mesin)',
            shortLabel: 'Kabin / Mesin',
            x: 162,
            y: 164,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'crane',
            label: 'Lengan Hidrolik Crane',
            shortLabel: 'Lengan Crane',
            x: 344,
            y: 78,
            statusColor: craneTone.dot,
            ringColor: craneTone.ring,
          },
          {
            id: 'gardan',
            label: 'Gardan / Sasis & Bak',
            shortLabel: 'Gardan / Sasis',
            x: 472,
            y: 198,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 178,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang Ganda',
            shortLabel: 'Ban Belakang',
            x: 562,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'truk_standar':
        return [
          {
            id: 'mesin',
            label: 'Kabin & Mesin (Oli Mesin)',
            shortLabel: 'Kabin / Mesin',
            x: 168,
            y: 164,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Bak Muatan & Gardan/Sasis',
            shortLabel: 'Bak / Gardan',
            x: 458,
            y: 160,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 184,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang Ganda',
            shortLabel: 'Ban Belakang',
            x: 556,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'pickup':
        return [
          {
            id: 'mesin',
            label: 'Kabin & Mesin (Oli Mesin)',
            shortLabel: 'Kabin / Mesin',
            x: 204,
            y: 160,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Bak Terbuka & Gardan/Sasis',
            shortLabel: 'Bak / Gardan',
            x: 482,
            y: 174,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 204,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang',
            shortLabel: 'Ban Belakang',
            x: 540,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'mpv':
        return [
          {
            id: 'mesin',
            label: 'Kap Depan & Mesin (Oli Mesin)',
            shortLabel: 'Mesin / Oli',
            x: 174,
            y: 162,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Sasis Tengah & Gardan Belakang',
            shortLabel: 'Sasis / Gardan',
            x: 452,
            y: 196,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 206,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang',
            shortLabel: 'Ban Belakang',
            x: 536,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'hatchback':
      default:
        return [
          {
            id: 'mesin',
            label: 'Kap Depan & Mesin (Oli Mesin)',
            shortLabel: 'Mesin / Oli',
            x: 198,
            y: 168,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Sasis & Transmisi / Gardan',
            shortLabel: 'Sasis / Gardan',
            x: 422,
            y: 202,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 230,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang',
            shortLabel: 'Ban Belakang',
            x: 520,
            y: 234,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
    }
  }, [
    variant,
    banTone.dot,
    banTone.ring,
    oliMesinTone.dot,
    oliMesinTone.ring,
    oliGardanTone.dot,
    oliGardanTone.ring,
    craneTone.dot,
    craneTone.ring,
  ]);

  const activeDef = activeHotspot
    ? hotspots.find((h) => h.id === activeHotspot) || null
    : null;

  const isWheelHighlight =
    activeHotspot === 'ban_depan' || activeHotspot === 'ban_belakang';
  const isFrontWheelHighlight = activeHotspot === 'ban_depan';
  const isRearWheelHighlight = activeHotspot === 'ban_belakang';
  const isMesinHighlight = activeHotspot === 'mesin';
  const isGardanHighlight = activeHotspot === 'gardan';
  const isCraneHighlight = activeHotspot === 'crane';

  const baseStroke = '#8B9BB0';
  const highlightStroke = '#FFFFFF';
  const secondaryStroke = '#475569';

  const toggleHotspot = (id: HotspotId) => {
    setPinnedHotspot((prev) => (prev === id ? null : id));
  };

  // Position desktop floating popover cleanly inside canvas without horizontal clipping
  const popoverStyle = useMemo<React.CSSProperties>(() => {
    if (!activeDef) return {};
    const leftPct = (activeDef.x / 760) * 100;
    const topPct = (activeDef.y / 292) * 100;
    const alignRight = leftPct > 52;
    const showAbove = topPct > 52;
    return {
      left: alignRight ? undefined : `${Math.max(2, leftPct - 2)}%`,
      right: alignRight ? `${Math.max(2, 100 - leftPct - 2)}%` : undefined,
      top: showAbove ? undefined : `${Math.min(72, topPct + 6)}%`,
      bottom: showAbove ? `${Math.min(74, 100 - topPct + 7)}%` : undefined,
    };
  }, [activeDef]);

  const renderPopoverContent = (def: HotspotDef) => {
    const isTire = def.id === 'ban_depan' || def.id === 'ban_belakang';
    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-400/20">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              {health.unit.kode_unit} · {health.unit.plat_nomor}
            </p>
            <p className="text-sm font-extrabold text-[#F8FAFC] leading-tight">
              {def.label}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPinnedHotspot(null);
              setHoveredHotspot(null);
            }}
            aria-label="Tutup rincian"
            className="p-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {isTire ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Status Ban</span>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                  STATUS_BADGE[health.ban.status]
                }`}
              >
                {STATUS_LABEL[health.ban.status]}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15">
                <p className="text-[10px] text-[#94A3B8]">Terakhir Ganti</p>
                <p className="font-bold text-[#F8FAFC] mt-0.5">
                  {formatIndonesianDate(health.ban.lastReplacedDate)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15">
                <p className="text-[10px] text-[#94A3B8]">Sisa Pemakaian</p>
                <p className="font-mono-num font-bold text-[#F8FAFC] mt-0.5">
                  {formatDaysText(health.ban)}
                </p>
              </div>
            </div>
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#94A3B8]">
                Anjuran Ganti (12 Bln)
              </span>
              <span className="text-[11px] font-extrabold text-[#F8FAFC]">
                {health.ban.dueDateFormatted}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Oli Mesin */}
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  Oli Mesin (90h)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                    STATUS_BADGE[health.oliMesin.status]
                  }`}
                >
                  {formatDaysText(health.oliMesin)}
                </span>
              </div>
              <p className="text-[10px] text-[#94A3B8]">
                Anjuran ganti: <strong className="text-[#E2E8F0]">{health.oliMesin.dueDateFormatted}</strong>
              </p>
            </div>

            {/* Oli Gardan */}
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  Oli Gardan (180h)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                    STATUS_BADGE[health.oliGardan.status]
                  }`}
                >
                  {formatDaysText(health.oliGardan)}
                </span>
              </div>
              <p className="text-[10px] text-[#94A3B8]">
                Anjuran ganti: <strong className="text-[#E2E8F0]">{health.oliGardan.dueDateFormatted}</strong>
              </p>
            </div>

            {/* Kondisi Crane (if applicable) */}
            {health.hasCrane && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  Kondisi Crane
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                    CRANE_BADGE[health.craneCondition]
                  }`}
                >
                  {health.craneCondition}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Main Blueprint Card (.dark-metallic-card) */}
      <div className="dark-metallic-card p-4 sm:p-5 space-y-3.5">
        {/* Blueprint Header */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              {meta.label} · {health.unit.kode_unit}
            </p>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              {health.unit.nama_unit}{' '}
              <span className="text-[#94A3B8] font-semibold">
                · {health.unit.plat_nomor}
              </span>
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">{meta.spec}</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-slate-400/20 text-[11px] text-[#CBD5E1] self-start sm:self-center">
            <Info className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
            <span>Arahkan kursor / ketuk titik komponen</span>
          </div>
        </div>

        {/* SVG Stage */}
        <div
          className="relative z-10 rounded-2xl border border-slate-400/20 bg-[#06080C] overflow-hidden"
          onClick={() => {
            if (pinnedHotspot) setPinnedHotspot(null);
          }}
        >
          <svg
            viewBox="0 0 760 292"
            role="img"
            aria-label={`${meta.label} untuk ${health.unit.nama_unit}`}
            className="w-full h-auto block select-none"
          >
            <defs>
              <pattern
                id={`bp-grid-${variant}`}
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 28 0 L 0 0 0 28"
                  fill="none"
                  stroke="#94A3B8"
                  strokeOpacity="0.08"
                  strokeWidth="0.7"
                />
              </pattern>
              <linearGradient
                id="bp-metal-body"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#1E2430" stopOpacity="0.92" />
                <stop offset="55%" stopColor="#10131A" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#080A0E" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient
                id="bp-glass"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#475569" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#0F172A" stopOpacity="0.58" />
              </linearGradient>
            </defs>

            {/* Technical Blueprint Grid & Ground Line */}
            <rect width="760" height="292" fill={`url(#bp-grid-${variant})`} />
            <line
              x1="44"
              y1="268"
              x2="716"
              y2="268"
              stroke="#94A3B8"
              strokeOpacity="0.28"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />
            <text
              x="52"
              y="26"
              fill="#64748B"
              fontSize="10"
              fontFamily="Space Grotesk, ui-monospace, monospace"
              letterSpacing="1.6"
            >
              SKALA TEKNIS · {health.unit.kode_unit} · SIDE PROFILE
            </text>
            <text
              x="708"
              y="26"
              textAnchor="end"
              fill="#64748B"
              fontSize="10"
              fontFamily="Space Grotesk, ui-monospace, monospace"
              letterSpacing="1.2"
            >
              {health.unit.plat_nomor}
            </text>

            {/* ===== VARIANT 1: TRUK CRANE ===== */}
            {variant === 'truk_crane' && (
              <g>
                {/* Sasis & Gardan */}
                <g
                  opacity={isGardanHighlight ? 1 : 0.96}
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.4 : 1.5}
                >
                  <rect
                    x="110"
                    y="198"
                    width="552"
                    height="18"
                    rx="3"
                    fill="#0E1219"
                  />
                  {/* Tangki solar & aki */}
                  <rect
                    x="275"
                    y="214"
                    width="68"
                    height="18"
                    rx="4"
                    fill="#0A0D12"
                    stroke={isGardanHighlight ? highlightStroke : secondaryStroke}
                    strokeWidth={isGardanHighlight ? 2 : 1.2}
                  />
                  {/* Differential / Gardan line */}
                  <line
                    x1="178"
                    y1="234"
                    x2="562"
                    y2="234"
                    stroke={isGardanHighlight ? '#F8FAFC' : '#475569'}
                    strokeWidth={isGardanHighlight ? 2.2 : 1.4}
                    strokeDasharray="6 4"
                  />
                  {/* Stabilizer Outrigger Jack */}
                  <rect
                    x="252"
                    y="212"
                    width="14"
                    height="46"
                    rx="2"
                    fill="#141923"
                  />
                  <line x1="245" y1="258" x2="273" y2="258" strokeWidth="2.5" />
                </g>

                {/* Bak Flatbed Belakang */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.3 : 1.6}
                >
                  <rect
                    x="328"
                    y="174"
                    width="334"
                    height="26"
                    rx="3"
                    fill="url(#bp-metal-body)"
                  />
                  {[368, 428, 488, 548, 608].map((rx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1="174"
                      x2={rx}
                      y2="200"
                      stroke={isGardanHighlight ? '#E2E8F0' : secondaryStroke}
                      strokeWidth="1.2"
                    />
                  ))}
                  {/* Papan depan bak */}
                  <line
                    x1="328"
                    y1="138"
                    x2="328"
                    y2="174"
                    strokeWidth="2.2"
                  />
                </g>

                {/* Kabin & Mesin Depan */}
                <g
                  stroke={isMesinHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isMesinHighlight ? 2.5 : 1.75}
                >
                  <path
                    d="M 102 204 L 102 152 L 130 98 L 222 98 L 222 204 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  {/* Kaca depan & samping */}
                  <path
                    d="M 114 148 L 136 108 L 208 108 L 208 148 Z"
                    fill="url(#bp-glass)"
                    stroke={isMesinHighlight ? '#E2E8F0' : secondaryStroke}
                    strokeWidth="1.3"
                  />
                  {/* Garis pintu & grille */}
                  <line
                    x1="158"
                    y1="108"
                    x2="158"
                    y2="200"
                    stroke={isMesinHighlight ? '#CBD5E1' : secondaryStroke}
                    strokeWidth="1.1"
                  />
                  <rect
                    x="94"
                    y="196"
                    width="34"
                    height="16"
                    rx="4"
                    fill="#141821"
                  />
                  <rect
                    x="102"
                    y="168"
                    width="12"
                    height="18"
                    rx="2"
                    fill="#CBD5E1"
                    fillOpacity="0.22"
                    stroke="none"
                  />
                  {/* Arch roda depan */}
                  <path
                    d="M 136 218 A 42 42 0 0 1 220 218"
                    fill="none"
                    stroke={isMesinHighlight ? highlightStroke : baseStroke}
                    strokeWidth="1.8"
                  />
                </g>

                {/* Lengan Hidrolik Crane */}
                <g
                  stroke={isCraneHighlight ? highlightStroke : '#CBD5E1'}
                  strokeWidth={isCraneHighlight ? 2.8 : 1.9}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                >
                  {/* Base Turret */}
                  <rect
                    x="248"
                    y="148"
                    width="36"
                    height="50"
                    rx="3"
                    fill="#171C26"
                  />
                  {/* Main Boom Arm */}
                  <path
                    d="M 262 152 L 348 76 L 364 88 L 278 162 Z"
                    fill="url(#bp-metal-body)"
                  />
                  {/* Telescopic Extension Boom */}
                  <path
                    d="M 348 78 L 542 104 L 540 116 L 352 92 Z"
                    fill="#131823"
                  />
                  {/* Hydraulic Piston Cylinder */}
                  <line
                    x1="280"
                    y1="176"
                    x2="332"
                    y2="112"
                    stroke={isCraneHighlight ? '#FFFFFF' : '#94A3B8'}
                    strokeWidth={isCraneHighlight ? 4 : 3}
                  />
                  <line
                    x1="316"
                    y1="132"
                    x2="338"
                    y2="104"
                    stroke={isCraneHighlight ? '#FFFFFF' : '#E2E8F0'}
                    strokeWidth="1.8"
                  />
                  {/* Hook Cable & Block */}
                  <line
                    x1="538"
                    y1="116"
                    x2="538"
                    y2="148"
                    stroke={isCraneHighlight ? '#FFFFFF' : '#94A3B8'}
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                  />
                  <rect
                    x="530"
                    y="148"
                    width="16"
                    height="12"
                    rx="2"
                    fill="#1E293B"
                  />
                  <path
                    d="M 538 160 L 538 168 A 5 5 0 1 1 533 166"
                    fill="none"
                    strokeWidth="1.8"
                  />
                  {/* Joint pins */}
                  <circle cx="268" cy="154" r="4.5" fill="#F8FAFC" />
                  <circle cx="352" cy="84" r="4.5" fill="#F8FAFC" />
                </g>

                {/* Wheels */}
                {renderWheel(
                  178,
                  234,
                  34,
                  18,
                  false,
                  isFrontWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
                {renderWheel(
                  562,
                  234,
                  34,
                  18,
                  true,
                  isRearWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
              </g>
            )}

            {/* ===== VARIANT 2: TRUK BAK / BOX STANDAR ===== */}
            {variant === 'truk_standar' && (
              <g>
                {/* Sasis & Gardan */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.4 : 1.5}
                >
                  <rect
                    x="108"
                    y="198"
                    width="552"
                    height="18"
                    rx="3"
                    fill="#0E1219"
                  />
                  <rect
                    x="276"
                    y="214"
                    width="74"
                    height="18"
                    rx="4"
                    fill="#0A0D12"
                    stroke={isGardanHighlight ? highlightStroke : secondaryStroke}
                  />
                  <line
                    x1="184"
                    y1="234"
                    x2="556"
                    y2="234"
                    stroke={isGardanHighlight ? '#F8FAFC' : '#475569'}
                    strokeWidth={isGardanHighlight ? 2.2 : 1.4}
                    strokeDasharray="6 4"
                  />
                </g>

                {/* Bak Kargo Terbuka / Box */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.5 : 1.75}
                >
                  <rect
                    x="266"
                    y="96"
                    width="396"
                    height="104"
                    rx="6"
                    fill="url(#bp-metal-body)"
                  />
                  {/* Panel vertikal box / rangka */}
                  {[332, 398, 464, 530, 596].map((rx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1="96"
                      x2={rx}
                      y2="200"
                      stroke={isGardanHighlight ? '#CBD5E1' : secondaryStroke}
                      strokeWidth="1.2"
                      strokeOpacity="0.65"
                    />
                  ))}
                  <line
                    x1="266"
                    y1="148"
                    x2="662"
                    y2="148"
                    stroke={isGardanHighlight ? '#E2E8F0' : secondaryStroke}
                    strokeWidth="1.2"
                  />
                </g>

                {/* Kabin & Mesin Depan */}
                <g
                  stroke={isMesinHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isMesinHighlight ? 2.5 : 1.75}
                >
                  <path
                    d="M 106 204 L 106 150 L 136 96 L 238 96 L 238 204 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 118 148 L 142 108 L 222 108 L 222 148 Z"
                    fill="url(#bp-glass)"
                    stroke={isMesinHighlight ? '#E2E8F0' : secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <line
                    x1="168"
                    y1="108"
                    x2="168"
                    y2="200"
                    stroke={isMesinHighlight ? '#CBD5E1' : secondaryStroke}
                    strokeWidth="1.1"
                  />
                  <rect
                    x="98"
                    y="196"
                    width="34"
                    height="16"
                    rx="4"
                    fill="#141821"
                  />
                  <path
                    d="M 142 218 A 42 42 0 0 1 226 218"
                    fill="none"
                    stroke={isMesinHighlight ? highlightStroke : baseStroke}
                    strokeWidth="1.8"
                  />
                </g>

                {renderWheel(
                  184,
                  234,
                  34,
                  18,
                  false,
                  isFrontWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
                {renderWheel(
                  556,
                  234,
                  34,
                  18,
                  true,
                  isRearWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
              </g>
            )}

            {/* ===== VARIANT 3: PICK UP ===== */}
            {variant === 'pickup' && (
              <g>
                {/* Sasis */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.4 : 1.5}
                >
                  <rect
                    x="132"
                    y="204"
                    width="498"
                    height="14"
                    rx="3"
                    fill="#0E1219"
                  />
                  <line
                    x1="204"
                    y1="234"
                    x2="540"
                    y2="234"
                    stroke={isGardanHighlight ? '#F8FAFC' : '#475569'}
                    strokeWidth={isGardanHighlight ? 2.2 : 1.4}
                    strokeDasharray="6 4"
                  />
                </g>

                {/* Bak Terbuka */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isGardanHighlight ? 2.5 : 1.75}
                >
                  <path
                    d="M 332 146 L 634 146 L 634 206 L 332 206 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  <line
                    x1="332"
                    y1="166"
                    x2="634"
                    y2="166"
                    stroke={isGardanHighlight ? '#E2E8F0' : secondaryStroke}
                    strokeWidth="1.2"
                  />
                  {/* Guard rail belakang kabin */}
                  <path
                    d="M 338 146 L 338 98 L 352 98 L 352 146"
                    fill="none"
                    strokeWidth="1.8"
                  />
                  {[398, 466, 534, 602].map((rx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1="146"
                      x2={rx}
                      y2="206"
                      stroke={isGardanHighlight ? '#CBD5E1' : secondaryStroke}
                      strokeWidth="1"
                      strokeOpacity="0.5"
                    />
                  ))}
                </g>

                {/* Kabin & Mesin Depan */}
                <g
                  stroke={isMesinHighlight ? highlightStroke : baseStroke}
                  strokeWidth={isMesinHighlight ? 2.5 : 1.75}
                >
                  <path
                    d="M 122 206 L 122 158 L 160 144 L 194 94 L 318 94 L 318 206 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 176 142 L 204 104 L 304 104 L 304 142 Z"
                    fill="url(#bp-glass)"
                    stroke={isMesinHighlight ? '#E2E8F0' : secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <line
                    x1="214"
                    y1="144"
                    x2="214"
                    y2="204"
                    stroke={isMesinHighlight ? '#CBD5E1' : secondaryStroke}
                    strokeWidth="1.1"
                  />
                  <rect
                    x="116"
                    y="196"
                    width="32"
                    height="14"
                    rx="4"
                    fill="#141821"
                  />
                </g>

                {renderWheel(
                  204,
                  234,
                  32,
                  16,
                  false,
                  isFrontWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
                {renderWheel(
                  540,
                  234,
                  32,
                  16,
                  false,
                  isRearWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
              </g>
            )}

            {/* ===== VARIANT 4: MPV (INNOVA B / G) ===== */}
            {variant === 'mpv' && (
              <g>
                {/* Garis Sasis & Gardan */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : secondaryStroke}
                  strokeWidth={isGardanHighlight ? 2.5 : 1.4}
                >
                  <line x1="158" y1="218" x2="588" y2="218" />
                  <line
                    x1="206"
                    y1="234"
                    x2="536"
                    y2="234"
                    stroke={isGardanHighlight ? '#F8FAFC' : '#475569'}
                    strokeDasharray="6 4"
                  />
                </g>

                {/* Bodi Utama MPV */}
                <g
                  stroke={
                    isMesinHighlight || isGardanHighlight
                      ? highlightStroke
                      : baseStroke
                  }
                  strokeWidth={
                    isMesinHighlight || isGardanHighlight ? 2.3 : 1.75
                  }
                >
                  <path
                    d="M 118 214 L 122 170 L 146 150 L 222 138 L 288 86 L 560 86 L 620 138 L 634 174 L 628 214 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  {/* Highlight area mesin depan */}
                  {isMesinHighlight && (
                    <path
                      d="M 122 170 L 146 150 L 222 138 L 236 208 L 120 208 Z"
                      fill="#FFFFFF"
                      fillOpacity="0.09"
                      stroke="#FFFFFF"
                      strokeWidth="2.4"
                    />
                  )}
                  {/* Highlight area sasis/gardan belakang */}
                  {isGardanHighlight && (
                    <rect
                      x="342"
                      y="168"
                      width="240"
                      height="44"
                      rx="8"
                      fill="#FFFFFF"
                      fillOpacity="0.08"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  )}
                  {/* Jendela 3-Baris */}
                  <path
                    d="M 244 136 L 296 96 L 386 96 L 386 136 Z"
                    fill="url(#bp-glass)"
                    stroke={secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <path
                    d="M 398 96 L 492 96 L 492 136 L 398 136 Z"
                    fill="url(#bp-glass)"
                    stroke={secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <path
                    d="M 504 96 L 552 96 L 598 136 L 504 136 Z"
                    fill="url(#bp-glass)"
                    stroke={secondaryStroke}
                    strokeWidth="1.3"
                  />
                  {/* Garis karakter samping */}
                  <path
                    d="M 164 166 L 592 158"
                    fill="none"
                    stroke={secondaryStroke}
                    strokeWidth="1.2"
                  />
                  {/* Handle pintu */}
                  <line x1="348" y1="152" x2="372" y2="152" strokeWidth="2" />
                  <line x1="454" y1="150" x2="478" y2="150" strokeWidth="2" />
                  {/* Antena sirip hiu */}
                  <path d="M 526 86 L 542 74 L 548 86" fill="#1E293B" />
                </g>

                {renderWheel(
                  206,
                  234,
                  32,
                  16,
                  false,
                  isFrontWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
                {renderWheel(
                  536,
                  234,
                  32,
                  16,
                  false,
                  isRearWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
              </g>
            )}

            {/* ===== VARIANT 5: HATCHBACK / LCGC / YARIS ===== */}
            {variant === 'hatchback' && (
              <g>
                {/* Garis Sasis & Gardan */}
                <g
                  stroke={isGardanHighlight ? highlightStroke : secondaryStroke}
                  strokeWidth={isGardanHighlight ? 2.5 : 1.4}
                >
                  <line x1="176" y1="218" x2="564" y2="218" />
                  <line
                    x1="230"
                    y1="234"
                    x2="520"
                    y2="234"
                    stroke={isGardanHighlight ? '#F8FAFC' : '#475569'}
                    strokeDasharray="6 4"
                  />
                </g>

                {/* Bodi Hatchback Kompak */}
                <g
                  stroke={
                    isMesinHighlight || isGardanHighlight
                      ? highlightStroke
                      : baseStroke
                  }
                  strokeWidth={
                    isMesinHighlight || isGardanHighlight ? 2.3 : 1.75
                  }
                >
                  <path
                    d="M 148 214 L 154 168 L 188 150 L 248 140 L 314 96 L 502 96 L 552 138 L 598 168 L 592 214 Z"
                    fill="url(#bp-metal-body)"
                    strokeLinejoin="round"
                  />
                  {/* Rear spoiler */}
                  <path d="M 498 96 L 522 86 L 516 98" fill="#1E293B" />
                  {isMesinHighlight && (
                    <path
                      d="M 154 168 L 188 150 L 248 140 L 260 208 L 150 208 Z"
                      fill="#FFFFFF"
                      fillOpacity="0.09"
                      stroke="#FFFFFF"
                      strokeWidth="2.4"
                    />
                  )}
                  {isGardanHighlight && (
                    <rect
                      x="320"
                      y="174"
                      width="206"
                      height="38"
                      rx="8"
                      fill="#FFFFFF"
                      fillOpacity="0.08"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  )}
                  {/* Kaca depan & belakang */}
                  <path
                    d="M 272 138 L 320 106 L 398 106 L 398 138 Z"
                    fill="url(#bp-glass)"
                    stroke={secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <path
                    d="M 410 106 L 492 106 L 534 138 L 410 138 Z"
                    fill="url(#bp-glass)"
                    stroke={secondaryStroke}
                    strokeWidth="1.3"
                  />
                  <line
                    x1="192"
                    y1="170"
                    x2="554"
                    y2="160"
                    stroke={secondaryStroke}
                    strokeWidth="1.2"
                  />
                  <line x1="358" y1="154" x2="380" y2="154" strokeWidth="2" />
                  <line x1="454" y1="152" x2="476" y2="152" strokeWidth="2" />
                </g>

                {renderWheel(
                  230,
                  234,
                  30,
                  15,
                  false,
                  isFrontWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
                {renderWheel(
                  520,
                  234,
                  30,
                  15,
                  false,
                  isRearWheelHighlight,
                  baseStroke,
                  highlightStroke
                )}
              </g>
            )}

            {/* Subtle Wheel Status Hint Label when hovering any wheel */}
            {isWheelHighlight && (
              <text
                x="380"
                y="282"
                textAnchor="middle"
                fill="#E2E8F0"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="Space Grotesk, ui-monospace, monospace"
                letterSpacing="0.8"
              >
                KONDISI BAN: {STATUS_LABEL[health.ban.status].toUpperCase()} ·{' '}
                {formatDaysText(health.ban).toUpperCase()}
              </text>
            )}

            {/* ===== INTERACTIVE PULSE HOTSPOTS ===== */}
            {hotspots.map((hs) => {
              const isSelected = activeHotspot === hs.id;
              return (
                <g
                  key={hs.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Lihat status ${hs.label}`}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setHoveredHotspot(hs.id)}
                  onMouseLeave={() => setHoveredHotspot(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleHotspot(hs.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleHotspot(hs.id);
                    }
                  }}
                >
                  {/* Large invisible hit target for easy mobile tap */}
                  <circle cx={hs.x} cy={hs.y} r="24" fill="transparent" />
                  {/* Lightweight pulsing ring */}
                  <circle
                    cx={hs.x}
                    cy={hs.y}
                    r={isSelected ? 12 : 9}
                    fill="none"
                    stroke={isSelected ? '#FFFFFF' : hs.ringColor}
                    strokeWidth="2"
                    className="smsi-hotspot-ring"
                  />
                  {/* Outer halo */}
                  <circle
                    cx={hs.x}
                    cy={hs.y}
                    r={isSelected ? 11 : 8}
                    fill={hs.ringColor}
                    fillOpacity={isSelected ? 0.35 : 0.22}
                    stroke={isSelected ? '#FFFFFF' : hs.statusColor}
                    strokeWidth={isSelected ? 2 : 1.5}
                  />
                  {/* Core dot */}
                  <circle
                    cx={hs.x}
                    cy={hs.y}
                    r={isSelected ? 4.5 : 3.5}
                    fill={isSelected ? '#FFFFFF' : hs.statusColor}
                  />
                </g>
              );
            })}
          </svg>

          {/* Desktop Floating Dark-Glass Popover (hover / click) */}
          {activeDef && (
            <div
              onClick={(e) => e.stopPropagation()}
              onMouseEnter={() => setHoveredHotspot(activeDef.id)}
              onMouseLeave={() => setHoveredHotspot(null)}
              style={popoverStyle}
              className="hidden sm:block absolute z-20 w-[276px] p-3.5 rounded-2xl bg-[#0B0E14]/95 border border-slate-300/35 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.88)]"
            >
              {renderPopoverContent(activeDef)}
            </div>
          )}
        </div>

        {/* Mobile Docked Popover (never clips on small phones) */}
        {activeDef && (
          <div className="sm:hidden relative z-10 p-3.5 rounded-2xl bg-[#0B0E14]/95 border border-slate-300/35 shadow-[0_14px_30px_-8px_rgba(0,0,0,0.85)]">
            {renderPopoverContent(activeDef)}
          </div>
        )}

        {/* Quick Hotspot Pills (Thumb-friendly selector) */}
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {hotspots.map((hs) => {
            const isSelected = activeHotspot === hs.id;
            return (
              <button
                key={hs.id}
                type="button"
                onClick={() => toggleHotspot(hs.id)}
                className={`${
                  isSelected ? 'btn-silver-neu-3d' : 'btn-neu'
                } min-h-[34px] px-3 py-1.5 !rounded-xl text-[11px] font-bold inline-flex items-center gap-2 cursor-pointer`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: hs.statusColor }}
                />
                <span>{hs.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Grid Directly Below Blueprint (.dark-metallic-card) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          health.hasCrane ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
        } gap-3`}
      >
        {(
          [
            {
              key: 'oli_mesin',
              title: 'Kondisi Oli Mesin',
              cycle: 'Siklus 90 Hari (3 Bln)',
              icon: Droplets,
              countdown: health.oliMesin,
              field: 'tgl_ganti_oli_mesin' as const,
            },
            {
              key: 'oli_gardan',
              title: 'Kondisi Oli Gardan',
              cycle: 'Siklus 180 Hari (6 Bln)',
              icon: Gauge,
              countdown: health.oliGardan,
              field: 'tgl_ganti_oli_gardan' as const,
            },
            {
              key: 'ban',
              title: 'Kondisi Ban',
              cycle: 'Siklus 365 Hari (12 Bln)',
              icon: CircleDot,
              countdown: health.ban,
              field: 'tgl_ganti_ban' as const,
            },
          ] as const
        ).map(({ key, title, cycle, icon: IconComp, countdown, field }) => (
          <div key={key} className="dark-metallic-card p-4 space-y-2.5 flex flex-col">
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-slate-400/25 flex items-center justify-center shrink-0">
                  <IconComp className="w-4 h-4 text-[#E2E8F0]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#F8FAFC] truncate">
                    {title}
                  </p>
                  <p className="text-[10px] text-[#94A3B8]">{cycle}</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold shrink-0 ${
                  STATUS_BADGE[countdown.status]
                }`}
              >
                {STATUS_LABEL[countdown.status]}
              </span>
            </div>

            <div className="relative z-10 neu-inset p-2.5 space-y-1">
              <p className="text-lg font-mono-num font-bold text-[#F8FAFC] leading-tight">
                {formatDaysText(countdown)}
              </p>
              <div className="flex items-center justify-between gap-2 text-[10px] text-[#94A3B8]">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 shrink-0" />
                  Anjuran Ganti
                </span>
                <span className="font-bold text-[#E2E8F0]">
                  {countdown.dueDateFormatted}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-[#94A3B8]">
                <span>Terakhir Ganti</span>
                <span className="font-semibold text-[#CBD5E1]">
                  {formatIndonesianDate(countdown.lastReplacedDate)}
                </span>
              </div>
            </div>

            {!readOnly && onQuickReplaceToday && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onQuickReplaceToday(field)}
                className="relative z-10 mt-auto btn-neu py-1.5 !rounded-xl text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                Tandai Sudah Ganti Hari Ini
              </button>
            )}
          </div>
        ))}

        {/* Card 4: Kondisi Crane (only for Truk Crane units) */}
        {health.hasCrane && (
          <div className="dark-metallic-card p-4 space-y-2.5 flex flex-col">
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-slate-400/25 flex items-center justify-center shrink-0">
                  {health.craneCondition === 'Normal' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  ) : health.craneCondition === 'Perlu Servis' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-300" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#F8FAFC] truncate">
                    Kondisi Crane
                  </p>
                  <p className="text-[10px] text-[#94A3B8]">
                    Hidrolik Boom &amp; Hoist
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold shrink-0 ${
                  CRANE_BADGE[health.craneCondition]
                }`}
              >
                {health.craneCondition}
              </span>
            </div>

            <div className="relative z-10 neu-inset p-2.5 space-y-1 text-[11px] text-[#CBD5E1]">
              <p className="font-bold text-[#F8FAFC]">
                {health.craneCondition === 'Normal'
                  ? 'Siap operasi beban normal'
                  : health.craneCondition === 'Perlu Servis'
                    ? 'Jadwalkan inspeksi hidrolik'
                    : 'Stop operasi berat — darurat'}
              </p>
              <p className="text-[10px] text-[#94A3B8] leading-snug">
                Status Perlu Servis/Kritis otomatis memberi notifikasi ke 3 Direktur &amp; Admin Aplikasi.
              </p>
            </div>

            {!readOnly && onQuickCraneUpdate && (
              <div className="relative z-10 mt-auto grid grid-cols-3 gap-1.5">
                {(['Normal', 'Perlu Servis', 'Kritis'] as CraneCondition[]).map(
                  (status) => {
                    const active = health.craneCondition === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={saving}
                        onClick={() => onQuickCraneUpdate(status)}
                        className={`min-h-[32px] px-1.5 py-1 !rounded-xl text-[10px] font-extrabold cursor-pointer disabled:opacity-50 ${
                          active
                            ? status === 'Kritis'
                              ? 'bg-rose-500/30 border border-rose-400 text-rose-200'
                              : status === 'Perlu Servis'
                                ? 'bg-amber-500/25 border border-amber-400 text-amber-200'
                                : 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
                            : 'btn-neu'
                        }`}
                      >
                        {status === 'Perlu Servis' ? 'Servis' : status}
                      </button>
                    );
                  }
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
