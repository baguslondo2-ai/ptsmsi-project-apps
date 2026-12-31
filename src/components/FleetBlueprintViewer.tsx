import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Droplets,
  Gauge,
  Info,
  Play,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import type { CraneCondition } from '../types';
import { GranmaxCadSvg } from './GranmaxCadSvg';
import { InnovaCadSvg } from './InnovaCadSvg';
import { PickupCadSvg } from './PickupCadSvg';
import { TrukCraneCadSvg } from './TrukCraneCadSvg';
import { YarisCadSvg } from './YarisCadSvg';
import {
  formatIndonesianDate,
  type ComponentCountdown,
  type FleetUnitHealth,
} from '../utils/fleetMaintenance';

export type BlueprintVariant =
  | 'truk_crane'
  | 'truk_standar'
  | 'pickup'
  | 'granmax'
  | 'mpv'
  | 'yaris'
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
  showSpecsAlways?: boolean;
  onQuickCraneUpdate?: (status: CraneCondition) => void;
  onQuickReplaceToday?: (
    field:
      | 'tgl_ganti_oli_mesin'
      | 'tgl_ganti_oli_matic'
      | 'tgl_ganti_oli_gardan'
      | 'tgl_ganti_ban'
  ) => void;
  onOpenQuickService?: () => void;
}

function resolveBlueprintVariant(health: FleetUnitHealth): BlueprintVariant {
  const rawKode = String(health.unit.kode_unit || health.unit.code_unit || '');
  const kode = rawKode.trim().toUpperCase().replace(/[\s_-]+/g, ' ');
  const nama = String(health.unit.nama_unit || '');
  const cat = health.unit.kategori_armada;

  // 1. Daihatsu Gran Max (GranMax / PKP-03) — cek SEBELUM Pick Up agar tidak salah rute
  if (
    /^GRAN\s*MAX(\b|\d)/.test(kode) ||
    kode === 'PKP 03' ||
    /gran\s*max|granmax|blind\s*van|mini\s*van/i.test(nama)
  ) {
    return 'granmax';
  }
  // 2. Truk Crane — Kode KB, KST, HST, NY (serta TRK-* / punya_crane)
  if (
    /^(KB|KST|HST|NY)(\b|\s|\d)/.test(kode) ||
    health.hasCrane ||
    /^TRK(\b|\s|\d)/.test(kode) ||
    cat === 'Truk' ||
    /crane|aerial|bucket\s*lift|truk|truck|hino|canter|dutro|dyna/i.test(nama)
  ) {
    return 'truk_crane';
  }
  // 3. Pick Up — Kode L3B, L3L (serta PKP-01, PKP-02)
  if (
    /^(L3B|L3L)(\b|\s|\d)/.test(kode) ||
    kode === 'PKP 01' ||
    kode === 'PKP 02' ||
    /^PKP(\b|\s|\d)/.test(kode) ||
    cat === 'Pick Up' ||
    /pick\s*up|l300|colt|carry/i.test(nama)
  ) {
    return 'pickup';
  }
  // 4. Toyota Kijang Innova — Kode Innova G, Innova B (serta INV-G1 / INV-B1)
  if (
    /^INNOVA\s*[GB]?(\b|\d)/.test(kode) ||
    /^INV\s*[GB]?(\b|\d)/.test(kode) ||
    cat === 'Innova B' ||
    cat === 'Innova G' ||
    /innova|venturer/i.test(nama)
  ) {
    return 'mpv';
  }
  // 5. Toyota Yaris Hatchback — Kode Yaris (serta YRS-01)
  if (/^YARIS(\b|\d)/.test(kode) || /^YRS(\b|\d)/.test(kode) || cat === 'Yaris' || /yaris/i.test(nama)) {
    return 'yaris';
  }
  return 'hatchback';
}

const VARIANT_META: Record<BlueprintVariant, { label: string; spec: string }> = {
  truk_crane: {
    label: 'Blueprint CAD · Mitsubishi Canter FE71 Standard Crane Truck',
    spec: '7.425 × 2.190 × 2.750 mm · Mesin 4D34-2AT4 (110 PS) · Crane 2–3 Ton, Jangkauan ± 7–8 m',
  },
  truk_standar: {
    label: 'Blueprint Truk Bak / Box Standar',
    spec: 'Profil Samping · Kabin, Sasis, Bak Muatan & Roda Ganda',
  },
  pickup: {
    label: 'Blueprint CAD · Mitsubishi Colt L300 Pick Up',
    spec: '5.470 × 1.655 × 1.910 mm · Mesin 4D56 2.5L Diesel (73 PS) · Beban Maks 1.750 kg',
  },
  granmax: {
    label: 'Blueprint CAD · Daihatsu Gran Max Mini Van',
    spec: '4.395 × 1.465 × 1.915 mm · Mesin 1.5L 3SZ-VE (97 PS) · Beban Maks 1.445 kg',
  },
  mpv: {
    label: 'Blueprint CAD · Toyota Kijang Innova (Format 3 Jenis Oli)',
    spec: '4.830 × 1.830 × 1.795 mm · 2.0L/2.4L Diesel/Bensin · RWD · 7 Orang',
  },
  yaris: {
    label: 'Blueprint CAD · Toyota Yaris Hatchback',
    spec: '4.200 × 1.695 × 1.500 mm · Mesin 1.5L 4 Silinder (106 PS) · FWD · 5 Orang',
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
  showSpecsAlways = false,
  onQuickCraneUpdate,
  onQuickReplaceToday,
  onOpenQuickService,
}) => {
  const variant = useMemo(() => resolveBlueprintVariant(health), [health]);
  const [pinnedHotspot, setPinnedHotspot] = useState<HotspotId | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<HotspotId | null>(null);
  const [boomRaised, setBoomRaised] = useState(false);
  const [boomTesting, setBoomTesting] = useState(false);
  const boomTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      boomTimersRef.current.forEach((id) => window.clearTimeout(id));
      boomTimersRef.current = [];
    };
  }, []);

  const handleTestBoom = () => {
    if (boomTesting) return;
    boomTimersRef.current.forEach((id) => window.clearTimeout(id));
    boomTimersRef.current = [];
    setBoomTesting(true);
    setBoomRaised(true);
    const lowerTimer = window.setTimeout(() => {
      setBoomRaised(false);
    }, 1050);
    const doneTimer = window.setTimeout(() => {
      setBoomTesting(false);
    }, 2000);
    boomTimersRef.current = [lowerTimer, doneTimer];
  };

  const isCraneBlueprint = variant === 'truk_crane';
  const isInnovaBlueprint = variant === 'mpv';
  const isYarisBlueprint = variant === 'yaris';
  const isPickupBlueprint = variant === 'pickup';
  const isGranmaxBlueprint = variant === 'granmax';
  const isCadBlueprint =
    isCraneBlueprint ||
    isInnovaBlueprint ||
    isYarisBlueprint ||
    isPickupBlueprint ||
    isGranmaxBlueprint;
  const showSpecsPanel = isCadBlueprint || showSpecsAlways;
  const isInnovaMaticView = isInnovaBlueprint || health.isInnovaMaticFormat;
  const showNonCraneCard =
    showSpecsAlways && !health.hasCrane && !isCraneBlueprint && !isInnovaMaticView;
  const vbWidth = isCadBlueprint ? 920 : 760;
  const vbHeight = isCraneBlueprint
    ? 496
    : isInnovaBlueprint || isYarisBlueprint || isPickupBlueprint || isGranmaxBlueprint
      ? 426
      : 292;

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
            label: 'Kabin & Mesin 4D34-2AT4 (110 PS)',
            shortLabel: 'Kabin / Mesin',
            x: 238,
            y: 286,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'crane',
            label: 'Lengan Crane Teleskopik & Hook',
            shortLabel: 'Lengan Crane',
            x: 500,
            y: 186,
            statusColor: craneTone.dot,
            ringColor: craneTone.ring,
          },
          {
            id: 'gardan',
            label: 'Bak, Sasis, Gardan & Outrigger',
            shortLabel: 'Bak / Gardan',
            x: 522,
            y: 314,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 266,
            y: 364,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang Ganda',
            shortLabel: 'Ban Belakang',
            x: 522,
            y: 364,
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
            label: 'Kabin Bawah & Mesin (Oli Mesin)',
            shortLabel: 'Kabin / Mesin',
            x: 245,
            y: 212,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Bak Kargo & Gardan RWD',
            shortLabel: 'Bak / Gardan',
            x: 528,
            y: 222,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 279,
            y: 282,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang',
            shortLabel: 'Ban Belakang',
            x: 599,
            y: 282,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'granmax':
        return [
          {
            id: 'mesin',
            label: 'Kabin Mesin & Semi-Bonnet (Oli Mesin)',
            shortLabel: 'Kabin / Mesin',
            x: 245,
            y: 204,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Ruang Kargo, Sliding Door & Gardan',
            shortLabel: 'Kargo / Gardan',
            x: 545,
            y: 218,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan',
            shortLabel: 'Ban Depan',
            x: 283,
            y: 281,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang',
            shortLabel: 'Ban Belakang',
            x: 658,
            y: 281,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'mpv':
        return [
          {
            id: 'mesin',
            label: 'Kap Mesin & Ruang Mesin (RWD)',
            shortLabel: 'Kap / Mesin',
            x: 224,
            y: 214,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Kolong Gardan, Sasis & Bodi',
            shortLabel: 'Gardan / Bodi',
            x: 516,
            y: 266,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan (Pelek Palang)',
            shortLabel: 'Ban Depan',
            x: 268,
            y: 278,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang (Pelek Palang)',
            shortLabel: 'Ban Belakang',
            x: 667,
            y: 278,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
        ];
      case 'yaris':
        return [
          {
            id: 'mesin',
            label: 'Kap Mesin & Ruang Mesin 1.5L (FWD)',
            shortLabel: 'Kap / Mesin',
            x: 222,
            y: 222,
            statusColor: oliMesinTone.dot,
            ringColor: oliMesinTone.ring,
          },
          {
            id: 'gardan',
            label: 'Transmisi / Gardan, Sasis & Bodi',
            shortLabel: 'Transmisi / Bodi',
            x: 518,
            y: 268,
            statusColor: oliGardanTone.dot,
            ringColor: oliGardanTone.ring,
          },
          {
            id: 'ban_depan',
            label: 'Ban Depan (Pelek Palang)',
            shortLabel: 'Ban Depan',
            x: 271,
            y: 282,
            statusColor: banTone.dot,
            ringColor: banTone.ring,
          },
          {
            id: 'ban_belakang',
            label: 'Ban Belakang (Pelek Palang)',
            shortLabel: 'Ban Belakang',
            x: 684,
            y: 282,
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
    const leftPct = (activeDef.x / vbWidth) * 100;
    const topPct = (activeDef.y / vbHeight) * 100;
    const alignRight = leftPct > 50;
    const showAbove = topPct > 52;
    return {
      left: alignRight ? undefined : `${Math.max(2, leftPct - 2)}%`,
      right: alignRight ? `${Math.max(2, 100 - leftPct - 2)}%` : undefined,
      top: showAbove ? undefined : `${Math.min(72, topPct + 5)}%`,
      bottom: showAbove ? `${Math.min(74, 100 - topPct + 6)}%` : undefined,
    };
  }, [activeDef, vbWidth, vbHeight]);

  const tirePressureHint =
    variant === 'truk_crane' || variant === 'truk_standar'
      ? '± 95–100 PSI (Standar Truk)'
      : variant === 'pickup' || variant === 'granmax'
        ? '± 36–40 PSI (Kargo / Pick Up)'
        : '± 32–34 PSI (Penumpang)';

  const renderPopoverContent = (def: HotspotDef) => {
    const isTire = def.id === 'ban_depan' || def.id === 'ban_belakang';
    const isBoomHotspot = def.id === 'crane' && isCraneBlueprint;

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
              <span className="text-[#94A3B8]">Kondisi Ban</span>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                  STATUS_BADGE[health.ban.status]
                }`}
              >
                {STATUS_LABEL[health.ban.status]}
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#94A3B8]">Tekanan Anjuran</span>
              <span className="text-[11px] font-bold text-[#E2E8F0]">
                {tirePressureHint}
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
                <p className="text-[10px] text-[#94A3B8]">Sisa Umur Pakai</p>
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
        ) : isBoomHotspot ? (
          <div className="space-y-2">
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-[#CBD5E1]" />
                Truck Mounted Crane
              </span>
              <span
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                  CRANE_BADGE[health.craneCondition]
                }`}
              >
                {health.craneCondition}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15">
                <p className="text-[10px] text-[#94A3B8]">Sudut Angkat</p>
                <p className="font-mono-num font-bold text-[#F8FAFC] mt-0.5">
                  0° – 75°
                </p>
              </div>
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15">
                <p className="text-[10px] text-[#94A3B8]">Jangkauan Boom</p>
                <p className="font-mono-num font-bold text-[#F8FAFC] mt-0.5">
                  ± 7 – 8 m
                </p>
              </div>
            </div>
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#94A3B8]">Kapasitas Angkat</span>
              <span className="text-[11px] font-extrabold text-[#F8FAFC]">
                2 – 3 Ton
              </span>
            </div>
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#94A3B8]">Mesin / Tangki</span>
              <span className="text-[11px] font-extrabold text-[#E2E8F0]">
                4D34-2AT4 · 100 L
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
                  Oli Mesin (3 Bln / 90h)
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
                Anjuran ganti:{' '}
                <strong className="text-[#E2E8F0]">
                  {health.oliMesin.dueDateFormatted}
                </strong>
              </p>
            </div>

            {/* Oli Transmisi Matic (Khusus Innova G / Innova B — Format 3 Jenis Oli) */}
            {isInnovaMaticView && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-sky-300" />
                    Oli Matic (6 Bln / 180h)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${
                      STATUS_BADGE[health.oliMatic.status]
                    }`}
                  >
                    {formatDaysText(health.oliMatic)}
                  </span>
                </div>
                <p className="text-[10px] text-[#94A3B8]">
                  Anjuran ganti:{' '}
                  <strong className="text-[#E2E8F0]">
                    {health.oliMatic.dueDateFormatted}
                  </strong>
                </p>
              </div>
            )}

            {/* Oli Gardan */}
            <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#CBD5E1]" />
                  Oli Gardan (6 Bln / 180h)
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
                Anjuran ganti:{' '}
                <strong className="text-[#E2E8F0]">
                  {health.oliGardan.dueDateFormatted}
                </strong>
              </p>
            </div>

            {/* Stabilisator / Kondisi Crane */}
            {(health.hasCrane || isCraneBlueprint) && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#94A3B8]">
                  Kapasitas &amp; Jangkauan
                </span>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.05] text-[10px] font-extrabold text-[#E2E8F0]">
                  2–3 Ton · ± 7–8 m
                </span>
              </div>
            )}

            {/* Penggerak RWD & Transmisi (Khusus Toyota Innova B / G) */}
            {isInnovaBlueprint && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#94A3B8]">
                  Penggerak &amp; Transmisi
                </span>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.05] text-[10px] font-extrabold text-[#E2E8F0]">
                  RWD · Manual / AT
                </span>
              </div>
            )}

            {/* Penggerak FWD & Transmisi (Khusus Toyota Yaris 1) */}
            {isYarisBlueprint && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#94A3B8]">
                  Penggerak &amp; Transmisi
                </span>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.05] text-[10px] font-extrabold text-[#E2E8F0]">
                  FWD · Manual / CVT
                </span>
              </div>
            )}

            {/* Kapasitas Beban Bak & Penggerak (Khusus Pick Up Bak Terbuka) */}
            {isPickupBlueprint && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#94A3B8]">
                  Kapasitas Beban Bak
                </span>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.05] text-[10px] font-extrabold text-[#E2E8F0]">
                  ± 1.750 kg · 4×2 RWD
                </span>
              </div>
            )}

            {/* Kapasitas Angkut Maksimal & Penggerak (Khusus Daihatsu Gran Max) */}
            {isGranmaxBlueprint && (
              <div className="p-2 rounded-xl bg-white/[0.04] border border-slate-400/15 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#94A3B8]">
                  Kapasitas Angkut Maksimal
                </span>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.05] text-[10px] font-extrabold text-[#E2E8F0]">
                  ± 1.445 kg · 4×2 RWD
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
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {isCraneBlueprint && (
              <button
                type="button"
                onClick={handleTestBoom}
                disabled={boomTesting}
                className="btn-silver-neu-3d min-h-[36px] px-3.5 py-1.5 !rounded-full inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer disabled:opacity-75"
              >
                <Play className="w-3.5 h-3.5 shrink-0" />
                <span>{boomTesting ? 'Menguji Boom...' : 'Uji Gerak Boom'}</span>
              </button>
            )}
            {!readOnly && onOpenQuickService && (
              <button
                type="button"
                onClick={onOpenQuickService}
                className="btn-silver-neu-3d min-h-[36px] px-3.5 py-1.5 !rounded-full inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>Catat Servis Unit Ini</span>
              </button>
            )}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] border border-slate-400/20 text-[11px] text-[#CBD5E1]">
              <Info className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
              <span>Hover / ketuk titik komponen</span>
            </div>
          </div>
        </div>

        {/* SVG Stage */}
        <div
          className="relative z-10 rounded-2xl border border-slate-400/25 bg-[#06080C] overflow-hidden"
          onClick={() => {
            if (pinnedHotspot) setPinnedHotspot(null);
          }}
        >
          <svg
            viewBox={`0 0 ${vbWidth} ${vbHeight}`}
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

            {/* Technical Blueprint Grid */}
            <rect
              width={vbWidth}
              height={vbHeight}
              fill={`url(#bp-grid-${variant})`}
            />

            {/* Header & Ground Line for Non-CAD Vehicles */}
            {!isCadBlueprint && (
              <>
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
              </>
            )}

            {/* ===== VARIANT 1: TRUK CRANE / AERIAL WORK PLATFORM (CAD SVG) ===== */}
            {variant === 'truk_crane' && (
              <TrukCraneCadSvg
                kodeUnit={health.unit.kode_unit}
                namaUnit={health.unit.nama_unit}
                platNomor={health.unit.plat_nomor}
                boomRaised={boomRaised}
                isFrontWheelHighlight={isFrontWheelHighlight}
                isRearWheelHighlight={isRearWheelHighlight}
                isMesinHighlight={isMesinHighlight}
                isGardanHighlight={isGardanHighlight}
                isCraneHighlight={isCraneHighlight}
              />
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

            {/* ===== VARIANT 3: PICK UP BAK TERBUKA (CAD SVG — L300 / CARRY / GRANMAX) ===== */}
            {variant === 'pickup' && (
              <PickupCadSvg
                kodeUnit={health.unit.kode_unit}
                namaUnit={health.unit.nama_unit}
                platNomor={health.unit.plat_nomor}
                isFrontWheelHighlight={isFrontWheelHighlight}
                isRearWheelHighlight={isRearWheelHighlight}
                isMesinHighlight={isMesinHighlight}
                isGardanHighlight={isGardanHighlight}
              />
            )}

            {/* ===== VARIANT 3B: DAIHATSU GRAN MAX MINI VAN / KARGO (PKP-03 — CAD SVG) ===== */}
            {variant === 'granmax' && (
              <GranmaxCadSvg
                kodeUnit={health.unit.kode_unit}
                namaUnit={health.unit.nama_unit}
                platNomor={health.unit.plat_nomor}
                isFrontWheelHighlight={isFrontWheelHighlight}
                isRearWheelHighlight={isRearWheelHighlight}
                isMesinHighlight={isMesinHighlight}
                isGardanHighlight={isGardanHighlight}
              />
            )}

            {/* ===== VARIANT 4: MPV (TOYOTA INNOVA B / G — CAD SVG) ===== */}
            {variant === 'mpv' && (
              <InnovaCadSvg
                kodeUnit={health.unit.kode_unit}
                namaUnit={health.unit.nama_unit}
                platNomor={health.unit.plat_nomor}
                isFrontWheelHighlight={isFrontWheelHighlight}
                isRearWheelHighlight={isRearWheelHighlight}
                isMesinHighlight={isMesinHighlight}
                isGardanHighlight={isGardanHighlight}
              />
            )}

            {/* ===== VARIANT 5A: HATCHBACK TOYOTA YARIS 1 (CAD SVG) ===== */}
            {variant === 'yaris' && (
              <YarisCadSvg
                kodeUnit={health.unit.kode_unit}
                namaUnit={health.unit.nama_unit}
                platNomor={health.unit.plat_nomor}
                isFrontWheelHighlight={isFrontWheelHighlight}
                isRearWheelHighlight={isRearWheelHighlight}
                isMesinHighlight={isMesinHighlight}
                isGardanHighlight={isGardanHighlight}
              />
            )}

            {/* ===== VARIANT 5B: HATCHBACK / LCGC ===== */}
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

            {/* Subtle Wheel Status Hint Label when hovering any wheel (non-CAD mode) */}
            {isWheelHighlight && !isCadBlueprint && (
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
              const isBoomDot = hs.id === 'crane' && isCraneBlueprint;
              return (
                <g
                  key={hs.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Lihat status ${hs.label}`}
                  className={`cursor-pointer outline-none${
                    isBoomDot
                      ? ` smsi-boom-arm${boomRaised ? ' is-raised' : ''}`
                      : ''
                  }`}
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

      {/* Summary Grid + Panel Spesifikasi & Kondisi Unit (.dark-metallic-card) */}
      <div
        className={
          showSpecsPanel
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch'
            : 'block'
        }
      >
        {/* Tabel Ringkas SPESIFIKASI UTAMA UNIT */}
        {showSpecsPanel && (
          <div className="lg:col-span-5 dark-metallic-card p-4 sm:p-5 space-y-3 flex flex-col">
            <div className="relative z-10 flex items-center justify-between gap-2 pb-2.5 border-b border-slate-400/20">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  Data Teknis · {health.unit.kode_unit}
                </p>
                <h4 className="text-sm font-extrabold text-[#F8FAFC] uppercase tracking-wide">
                  {isCraneBlueprint
                    ? 'Spesifikasi & Kondisi Unit'
                    : isPickupBlueprint || isGranmaxBlueprint
                      ? 'Spesifikasi Utama Unit'
                      : 'Tabel Spesifikasi Teknis'}
                </h4>
              </div>
              <span className="px-2 py-0.5 rounded-lg border border-slate-400/30 bg-white/[0.05] text-[10px] font-mono-num font-bold text-[#CBD5E1]">
                {isCadBlueprint ? 'SKALA 1:50' : 'STANDAR UNIT'}
              </span>
            </div>

            <div className="relative z-10 neu-inset p-2.5 divide-y divide-slate-400/15 text-[11px] flex-1">
              {(isCraneBlueprint
                ? [
                    { label: 'Model', value: 'Mitsubishi Canter FE71' },
                    { label: 'Dimensi (P × L × T)', value: '7.425 × 2.190 × 2.750 mm' },
                    { label: 'Wheelbase', value: '3.360 mm' },
                    { label: 'Overhang Dpn / Blk', value: '1.995 / 2.070 mm' },
                    { label: 'Tinggi Bak', value: '1.020 mm' },
                    { label: 'Mesin', value: '4D34-2AT4 (110 PS)' },
                    { label: 'Torsi Maks', value: '26 kg.m / 1.600 rpm' },
                    { label: 'Transmisi / Tangki', value: '5-Speed Manual · 100 L' },
                    { label: 'Tipe Crane', value: 'Truck Mounted Crane' },
                    { label: 'Kapasitas Angkat', value: '2 – 3 Ton' },
                    { label: 'Jangkauan / Sudut', value: '± 7–8 m · 0°–75°' },
                  ]
                : isYarisBlueprint
                  ? [
                      { label: 'Jenis Kendaraan', value: 'Hatchback' },
                      { label: 'Unit / Tipe', value: 'Toyota Yaris' },
                      { label: 'Dimensi (P × L × T)', value: '4.200 × 1.695 × 1.500 mm' },
                      { label: 'Wheelbase', value: '2.550 mm' },
                      { label: 'Overhang Dpn / Blk', value: '855 / 795 mm' },
                      { label: 'Mesin', value: '1.5L 4 Silinder — 106 PS' },
                      { label: 'Torsi Maks', value: '± 140 Nm' },
                      { label: 'Transmisi', value: 'Manual / CVT' },
                      { label: 'Penggerak', value: 'FWD' },
                      { label: 'Kapasitas', value: '5 Orang' },
                    ]
                  : isInnovaBlueprint
                    ? [
                        { label: 'Jenis Kendaraan', value: 'MPV' },
                        { label: 'Unit / Tipe', value: 'Toyota Kijang Innova' },
                        { label: 'Dimensi (P × L × T)', value: '4.830 × 1.830 × 1.795 mm' },
                        { label: 'Wheelbase', value: '2.750 mm' },
                        { label: 'Overhang Dpn / Blk', value: '1.010 / 1.070 mm' },
                        { label: 'Mesin', value: '2.0L / 2.4L Diesel / Bensin' },
                        { label: 'Tenaga / Torsi', value: '± 149–174 PS · 360–420 Nm' },
                        { label: 'Transmisi', value: 'Manual / Automatic' },
                        { label: 'Penggerak', value: 'RWD' },
                        { label: 'Kapasitas', value: '7 Orang' },
                      ]
                    : isGranmaxBlueprint
                      ? [
                          { label: 'Jenis Kendaraan', value: 'Mini Van / Kargo' },
                          { label: 'Unit / Tipe', value: 'Daihatsu Gran Max' },
                          { label: 'Dimensi (P × L × T)', value: '4.395 × 1.465 × 1.915 mm' },
                          { label: 'Wheelbase', value: '2.655 mm' },
                          { label: 'Overhang Dpn / Blk', value: '875 / 865 mm' },
                          { label: 'Mesin', value: '1.5L 3SZ-VE — 97 PS' },
                          { label: 'Torsi Maks', value: '13,9 kgm / 4.400 rpm' },
                          { label: 'Transmisi', value: '5-Speed Manual' },
                          { label: 'Penggerak', value: '4×2 RWD' },
                          { label: 'Beban Maks', value: '1.445 kg' },
                        ]
                      : isPickupBlueprint
                        ? [
                            { label: 'Jenis Kendaraan', value: 'Pick Up Bak Terbuka' },
                            { label: 'Unit / Tipe', value: 'Mitsubishi Colt L300' },
                            { label: 'Dimensi (P × L × T)', value: '5.470 × 1.655 × 1.910 mm' },
                            { label: 'Wheelbase', value: '2.560 mm' },
                            { label: 'Overhang Dpn / Blk', value: '1.205 / 1.705 mm' },
                            { label: 'Mesin', value: '4D56 2.5L Diesel' },
                            { label: 'Tenaga / Torsi', value: '73 PS · 15,5 kgm' },
                            { label: 'Transmisi', value: '5-Speed Manual' },
                            { label: 'Penggerak', value: '4×2 RWD' },
                            { label: 'Beban Maks', value: '1.750 kg' },
                          ]
                        : variant === 'truk_standar'
                          ? [
                              { label: 'Kode / Plat', value: `${health.unit.kode_unit} · ${health.unit.plat_nomor}` },
                              { label: 'Jenis Kendaraan', value: 'Truk Bak / Box Operasional' },
                              { label: 'Unit / Tipe', value: health.unit.nama_unit },
                              { label: 'Konfigurasi Roda', value: 'Roda Ganda Belakang' },
                              { label: 'Tekanan Ban Anjuran', value: '± 95–100 PSI' },
                              { label: 'Kondisi Unit', value: health.unit.kondisi || 'Baik' },
                              { label: 'Crane / Hidrolik', value: health.hasCrane ? 'Dilengkapi Crane' : 'Non-Crane (Standar)' },
                            ]
                          : [
                              { label: 'Kode / Plat', value: `${health.unit.kode_unit} · ${health.unit.plat_nomor}` },
                              { label: 'Jenis Kendaraan', value: health.unit.kategori_armada || 'City Car / LCGC' },
                              { label: 'Unit / Tipe', value: health.unit.nama_unit },
                              { label: 'Tekanan Ban Anjuran', value: '± 32–34 PSI' },
                              { label: 'Siklus Oli Mesin', value: '90 Hari (3 Bulan)' },
                              { label: 'Siklus Oli Gardan', value: '180 Hari (6 Bulan)' },
                              { label: 'Kondisi Unit', value: health.unit.kondisi || 'Baik' },
                            ]
              ).map((row) => (
                <div
                  key={row.label}
                  className="py-1.5 flex items-center justify-between gap-3"
                >
                  <span className="text-[#94A3B8] font-medium">{row.label}</span>
                  <span className="text-[#F8FAFC] font-bold text-right">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            <p className="relative z-10 text-[10px] text-[#94A3B8] leading-snug">
              Terhubung ke peringatan otomatis H-7 untuk Direktur Keuangan, Direktur Utama &amp; Manager Teknik.
            </p>
          </div>
        )}

        {/* Status Real-Time Cards (4 kartu seimbang 2×2 untuk Truk Crane, Innova G/B 3-Oli, dan Driver) */}
        <div
          className={
            isCraneBlueprint || isInnovaMaticView || showNonCraneCard
              ? 'lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3'
              : isYarisBlueprint || isPickupBlueprint || isGranmaxBlueprint
                ? 'lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3'
                : `grid grid-cols-1 sm:grid-cols-2 ${
                    health.hasCrane ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
                  } gap-3`
          }
        >
          {(isInnovaMaticView
            ? [
                {
                  key: 'oli_mesin',
                  title: 'Oli Mesin',
                  cycle: 'Siklus 90 Hari (3 Bln)',
                  icon: Droplets,
                  countdown: health.oliMesin,
                  field: 'tgl_ganti_oli_mesin' as const,
                },
                {
                  key: 'oli_matic',
                  title: 'Oli Transmisi Matic',
                  cycle: 'Siklus 180 Hari (6 Bln)',
                  icon: Droplets,
                  countdown: health.oliMatic,
                  field: 'tgl_ganti_oli_matic' as const,
                },
                {
                  key: 'oli_gardan',
                  title: 'Oli Gardan',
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
              ]
            : [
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
                  title: isYarisBlueprint
                    ? 'Oli Transmisi / Gardan'
                    : 'Kondisi Oli Gardan',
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
              ]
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
                <p className="text-lg font-mono-num font-bold dark-metallic-number leading-tight">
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
                  className="relative z-10 mt-auto btn-silver-neu-3d py-2 !rounded-full text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                >
                  Reset Ganti {countdown.label} Hari Ini
                </button>
              )}
            </div>
          ))}

          {/* Card 4: Kondisi Crane / Hidrolik (untuk unit Truk Crane) */}
          {(health.hasCrane || isCraneBlueprint) && (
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
                      Truck Mounted Crane 2–3 Ton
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
                    ? 'Siap operasi · 2–3 Ton (± 7–8 m)'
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
                          className={`min-h-[32px] px-1.5 py-1 !rounded-full text-[10px] font-extrabold cursor-pointer disabled:opacity-50 ${
                            active
                              ? 'btn-silver-neu-3d'
                              : 'btn-neu text-[#CBD5E1]'
                          }`}
                        >
                          {status === 'Perlu Servis' ? 'Perlu Servis' : status}
                        </button>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          )}

          {/* Card 4 (Non-Crane fallback when showSpecsAlways so Driver always sees 4 balanced component cards) */}
          {showNonCraneCard && (
            <div className="dark-metallic-card p-4 space-y-2.5 flex flex-col">
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-slate-400/25 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-[#CBD5E1]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#F8FAFC] truncate">
                      Status Crane / Bodi
                    </p>
                    <p className="text-[10px] text-[#94A3B8]">
                      Konfigurasi Unit Standar
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-lg border border-slate-400/35 bg-white/[0.06] text-[10px] font-extrabold text-[#CBD5E1] shrink-0">
                  Non-Crane
                </span>
              </div>

              <div className="relative z-10 neu-inset p-2.5 space-y-1 text-[11px] text-[#CBD5E1]">
                <p className="font-bold text-[#F8FAFC]">
                  Non-Crane (Standar)
                </p>
                <p className="text-[10px] text-[#94A3B8] leading-snug">
                  Unit ini tidak dilengkapi boom crane hidrolik. Fokus pemeriksaan harian pada oli mesin, oli gardan, dan kondisi ban.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
