import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CandlestickChart,
  PieChart as PieChartIcon,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { AppDataset } from '../../types';
import { formatRupiah, formatTanggal, NAMA_BULAN } from '../../utils/format';

export interface CategorySlice {
  name: string;
  total: number;
}

const SLICE_PALETTE = [
  { top: '#CBD5E1', topEnd: '#FFFFFF', side: '#64748B' }, // Silver White
  { top: '#64748B', topEnd: '#94A3B8', side: '#334155' }, // Silver Metalik
  { top: '#16A34A', topEnd: '#22C55E', side: '#14532D' }, // Hijau Surplus
  { top: '#DC2626', topEnd: '#EF4444', side: '#991B1B' }, // Merah Defisit
  { top: '#334155', topEnd: '#475569', side: '#0F172A' }, // Slate Steel
  { top: '#94A3B8', topEnd: '#E2E8F0', side: '#475569' }, // Platinum
  { top: '#15803D', topEnd: '#16A34A', side: '#064E3B' }, // Hijau Dalam
  { top: '#B91C1C', topEnd: '#DC2626', side: '#7F1D1D' }, // Merah Tua
];

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)} Jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toFixed(0)} Rb`;
  return `${sign}Rp ${abs}`;
}

function shortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const mIdx = Number(parts[1]) - 1;
  const bulanShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${Number(parts[2])} ${bulanShort[mIdx] || parts[1]}`;
}

// ============================================================================
// 1. CANDLESTICK CHART 2D KEUANGAN PERUSAHAAN (ALA METATRADER / MT4-MT5)
// ============================================================================
interface CandleBar {
  date: string;
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  masuk: number;
  keluar: number;
  net: number;
  trxCount: number;
  isBullish: boolean;
}

export const CandlestickCashChart: React.FC<{
  data: AppDataset;
  bulan: number;
  tahun: number;
}> = ({ data, bulan, tahun }) => {
  const { isDark } = useTheme();
  const [scope, setScope] = useState<'ALL' | 'MONTH'>('ALL');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [cursorSvg, setCursorSvg] = useState<{ x: number; y: number } | null>(null);

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const { allCandles, currentSaldo } = useMemo(() => {
    const totalSaldoAktual = data.rekening.reduce((s, r) => s + r.saldo_berjalan, 0);
    const sorted = [...data.arus_kas].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
      return a.created_at.localeCompare(b.created_at);
    });

    const totalNetHistory = sorted.reduce(
      (sum, k) => sum + (k.tipe === 'MASUK' ? k.nominal : -k.nominal),
      0
    );
    let running = totalSaldoAktual - totalNetHistory;

    const byDate = new Map<string, typeof sorted>();
    for (const item of sorted) {
      const list = byDate.get(item.tanggal) || [];
      list.push(item);
      byDate.set(item.tanggal, list);
    }

    const candles: CandleBar[] = [];
    for (const [date, items] of byDate.entries()) {
      const open = running;
      let high = open;
      let low = open;
      let masuk = 0;
      let keluar = 0;

      for (const trx of items) {
        if (trx.tipe === 'MASUK') {
          masuk += trx.nominal;
          running += trx.nominal;
        } else {
          keluar += trx.nominal;
          running -= trx.nominal;
        }
        if (running > high) high = running;
        if (running < low) low = running;
      }

      // Perhitungkan potensi puncak/lembah jika ada pemasukan dan pengeluaran di hari yang sama
      if (masuk > 0) high = Math.max(high, open + masuk, running);
      if (keluar > 0) low = Math.min(low, open - keluar, running);

      const close = running;
      candles.push({
        date,
        label: shortDateLabel(date),
        open,
        high,
        low,
        close,
        masuk,
        keluar,
        net: close - open,
        trxCount: items.length,
        isBullish: close >= open,
      });
    }

    return { allCandles: candles, currentSaldo: totalSaldoAktual };
  }, [data.arus_kas, data.rekening]);

  const candles = useMemo(() => {
    if (scope === 'MONTH') {
      const filtered = allCandles.filter((c) => c.date.startsWith(monthPrefix));
      return filtered;
    }
    return allCandles.slice(-28);
  }, [allCandles, monthPrefix, scope]);

  const svgW = 1080;
  const svgH = 330;
  const padL = 22;
  const padR = 112; // Ruang sumbu harga di kanan ala MT4/MT5
  const padT = 24;
  const padB = 36;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { minVal, maxVal } = useMemo(() => {
    if (candles.length === 0) {
      return { minVal: 0, maxVal: Math.max(currentSaldo, 10_000_000) };
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of candles) {
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
    }
    const span = Math.max(hi - lo, Math.max(Math.abs(hi) * 0.08, 10_000_000));
    return {
      minVal: lo - span * 0.14,
      maxVal: hi + span * 0.14,
    };
  }, [candles, currentSaldo]);

  const valToY = (v: number) => {
    const ratio = (v - minVal) / Math.max(1, maxVal - minVal);
    return padT + plotH - ratio * plotH;
  };

  const yToVal = (y: number) => {
    const ratio = (padT + plotH - y) / plotH;
    return minVal + ratio * (maxVal - minVal);
  };

  const activeCandle =
    hoverIdx !== null && candles[hoverIdx]
      ? candles[hoverIdx]
      : candles[candles.length - 1] || null;

  const yTicks = useMemo(() => {
    const count = 5;
    const arr: number[] = [];
    for (let i = 0; i <= count; i++) {
      arr.push(minVal + ((maxVal - minVal) * i) / count);
    }
    return arr;
  }, [minVal, maxVal]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (candles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = svgW / rect.width;
    const scaleY = svgH / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    if (x >= padL && x <= svgW - padR && y >= padT && y <= svgH - padB) {
      const slotW = plotW / candles.length;
      const idx = Math.min(candles.length - 1, Math.max(0, Math.floor((x - padL) / slotW)));
      setHoverIdx(idx);
      setCursorSvg({ x, y });
    } else {
      setHoverIdx(null);
      setCursorSvg(null);
    }
  };

  const latestCloseY = activeCandle
    ? valToY(candles[candles.length - 1]?.close ?? currentSaldo)
    : valToY(currentSaldo);

  return (
    <div className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6 space-y-4">
      <div className="relative z-10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_6px_14px_-3px_rgba(0,0,0,0.65)]">
              <CandlestickChart className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                Candlestick Pergerakan Saldo Kas Perusahaan (MT5 Terminal)
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Real-time OHLC saldo kas dari transaksi masuk &amp; keluar · Hijau = Surplus (Close &ge; Open) · Merah = Defisit (Close &lt; Open)
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                scope === 'ALL' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Semua Periode ({allCandles.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('MONTH')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                scope === 'MONTH' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {NAMA_BULAN[bulan - 1]} {tahun}
            </button>
          </div>
        </div>

        {/* OHLC MetaTrader Telemetry Bar */}
        {activeCandle && (
          <div className="neu-inset px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-bold text-[#F8FAFC]">
                {formatTanggal(activeCandle.date)}
              </span>
              <span className="text-[#94A3B8]">
                O:{' '}
                <strong className="font-mono-num text-[#F8FAFC]">
                  {formatRupiah(activeCandle.open)}
                </strong>
              </span>
              <span className="text-[#94A3B8]">
                H:{' '}
                <strong className="font-mono-num text-[#22C55E]">
                  {formatRupiah(activeCandle.high)}
                </strong>
              </span>
              <span className="text-[#94A3B8]">
                L:{' '}
                <strong className="font-mono-num text-[#EF4444]">
                  {formatRupiah(activeCandle.low)}
                </strong>
              </span>
              <span className="text-[#94A3B8]">
                C:{' '}
                <strong
                  className={`font-mono-num ${
                    activeCandle.isBullish ? 'text-[#22C55E]' : 'text-[#EF4444]'
                  }`}
                >
                  {formatRupiah(activeCandle.close)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1 font-mono-num font-extrabold ${
                  activeCandle.net >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {activeCandle.net >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {activeCandle.net >= 0 ? '+' : ''}
                  {formatRupiah(activeCandle.net)}
                </span>
              </span>
              <span className="text-[#94A3B8] font-mono-num">
                ({activeCandle.trxCount} trx)
              </span>
            </div>
          </div>
        )}

        {candles.length === 0 ? (
          <div className="h-64 neu-inset flex items-center justify-center text-xs text-[#94A3B8] text-center px-4">
            Belum ada mutasi transaksi kas pada periode {NAMA_BULAN[bulan - 1]} {tahun}.
          </div>
        ) : (
          <div className={`w-full overflow-x-auto rounded-2xl border p-2 ${isDark ? 'border-slate-300/20 bg-[#090A0D] shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)]' : 'border-slate-300/60 bg-slate-900 shadow-inner'}`}>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full min-w-[600px] h-auto select-none cursor-crosshair"
              onMouseMove={handleMouseMove}
              onMouseLeave={() => {
                setHoverIdx(null);
                setCursorSvg(null);
              }}
              role="img"
              aria-label="Grafik Candlestick Pergerakan Saldo Kas PT SMSI"
            >
              {/* Plot Frame */}
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={plotH}
                fill="#090A0D"
                stroke="rgba(226, 232, 240, 0.18)"
                strokeWidth="1"
              />

              {/* Horizontal Grid Lines + Right Y-Axis Price Scale */}
              {yTicks.map((val, i) => {
                const y = valToY(val);
                return (
                  <g key={i}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="rgba(255, 255, 255, 0.08)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={svgW - padR + 8}
                      y={y + 3.5}
                      fontSize="10"
                      fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                      fontWeight="600"
                      fill="#94A3B8"
                    >
                      {formatCompactRp(val)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Grid Lines & X-Axis Dates */}
              {candles.map((c, idx) => {
                const slotW = plotW / candles.length;
                const cx = padL + idx * slotW + slotW / 2;
                const showLabel =
                  candles.length <= 10 ||
                  idx === 0 ||
                  idx === candles.length - 1 ||
                  idx % Math.ceil(candles.length / 7) === 0;
                return (
                  <g key={c.date}>
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={padT + plotH}
                      stroke="rgba(255, 255, 255, 0.04)"
                      strokeWidth="1"
                    />
                    {showLabel && (
                      <text
                        x={cx}
                        y={svgH - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                        fontWeight="600"
                        fill="#94A3B8"
                      >
                        {c.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Current Close Horizontal Price Line (MT4/MT5 Style - Silver White) */}
              <line
                x1={padL}
                y1={latestCloseY}
                x2={svgW - padR}
                y2={latestCloseY}
                stroke="#F8FAFC"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <rect
                x={svgW - padR + 3}
                y={latestCloseY - 10}
                width={padR - 8}
                height={20}
                rx="4"
                fill="#F8FAFC"
              />
              <text
                x={svgW - padR + 9}
                y={latestCloseY + 3.5}
                fontSize="9.5"
                fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                fontWeight="700"
                fill="#050507"
              >
                {formatCompactRp(candles[candles.length - 1]?.close ?? currentSaldo)}
              </text>

              {/* Candlesticks (Wick + Body) */}
              {candles.map((c, idx) => {
                const slotW = plotW / candles.length;
                const cx = padL + idx * slotW + slotW / 2;
                const bodyW = Math.min(28, Math.max(8, slotW * 0.56));
                const yHigh = valToY(c.high);
                const yLow = valToY(c.low);
                const yOpen = valToY(c.open);
                const yClose = valToY(c.close);
                const bodyTop = Math.min(yOpen, yClose);
                const bodyH = Math.max(4, Math.abs(yClose - yOpen));
                const fill = c.isBullish ? '#22C55E' : '#EF4444';
                const stroke = c.isBullish ? '#4ADE80' : '#F87171';
                const isHovered = hoverIdx === idx;

                return (
                  <g key={c.date}>
                    {isHovered && (
                      <rect
                        x={padL + idx * slotW}
                        y={padT}
                        width={slotW}
                        height={plotH}
                        fill="rgba(255, 255, 255, 0.06)"
                      />
                    )}
                    {/* Upper & Lower Shadow Wick */}
                    <line
                      x1={cx}
                      y1={yHigh}
                      x2={cx}
                      y2={yLow}
                      stroke={stroke}
                      strokeWidth={isHovered ? 2.4 : 1.8}
                    />
                    {/* Candle Body */}
                    <rect
                      x={cx - bodyW / 2}
                      y={bodyTop}
                      width={bodyW}
                      height={bodyH}
                      rx="2"
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isHovered ? 1.8 : 1.1}
                    />
                  </g>
                );
              })}

              {/* Interactive Crosshair */}
              {cursorSvg && hoverIdx !== null && candles[hoverIdx] && (
                <g pointerEvents="none">
                  <line
                    x1={padL}
                    y1={cursorSvg.y}
                    x2={svgW - padR}
                    y2={cursorSvg.y}
                    stroke="#94A3B8"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <line
                    x1={
                      padL +
                      hoverIdx * (plotW / candles.length) +
                      plotW / candles.length / 2
                    }
                    y1={padT}
                    x2={
                      padL +
                      hoverIdx * (plotW / candles.length) +
                      plotW / candles.length / 2
                    }
                    y2={padT + plotH}
                    stroke="#64748B"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  {/* Crosshair Y-Axis Label */}
                  <rect
                    x={svgW - padR + 3}
                    y={cursorSvg.y - 9}
                    width={padR - 8}
                    height={18}
                    rx="4"
                    fill="#64748B"
                  />
                  <text
                    x={svgW - padR + 9}
                    y={cursorSvg.y + 3}
                    fontSize="9"
                    fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {formatCompactRp(yToVal(cursorSvg.y))}
                  </text>
                </g>
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. LINE CHART 3D (TREN ARUS KAS MASUK VS KELUAR)
// ============================================================================
export const CashFlowLine3DChart: React.FC<{
  data: AppDataset;
  bulan: number;
  tahun: number;
}> = ({ data, bulan, tahun }) => {
  const [scope, setScope] = useState<'ALL' | 'MONTH'>('ALL');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const points = useMemo(() => {
    const map = new Map<string, { date: string; masuk: number; keluar: number }>();
    const sorted = [...data.arus_kas]
      .filter((k) => (scope === 'MONTH' ? k.tanggal.startsWith(monthPrefix) : true))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    for (const k of sorted) {
      const existing = map.get(k.tanggal) || { date: k.tanggal, masuk: 0, keluar: 0 };
      if (k.tipe === 'MASUK') existing.masuk += k.nominal;
      else existing.keluar += k.nominal;
      map.set(k.tanggal, existing);
    }

    const list = Array.from(map.values());
    return scope === 'ALL' ? list.slice(-20) : list;
  }, [data.arus_kas, monthPrefix, scope]);

  const svgW = 960;
  const svgH = 300;
  const padL = 82;
  const padR = 28;
  const padT = 26;
  const padB = 38;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxVal = useMemo(() => {
    let m = 10_000_000;
    for (const p of points) {
      if (p.masuk > m) m = p.masuk;
      if (p.keluar > m) m = p.keluar;
    }
    return m * 1.15;
  }, [points]);

  const getX = (idx: number) => {
    if (points.length <= 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };
  const getY = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const buildPath = (accessor: (p: (typeof points)[number]) => number) => {
    if (points.length === 0) return '';
    return points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(accessor(p)).toFixed(1)}`)
      .join(' ');
  };

  const buildAreaPath = (accessor: (p: (typeof points)[number]) => number) => {
    if (points.length === 0) return '';
    const line = buildPath(accessor);
    const lastX = getX(points.length - 1).toFixed(1);
    const firstX = getX(0).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const masukPath = buildPath((p) => p.masuk);
  const keluarPath = buildPath((p) => p.keluar);
  const masukArea = buildAreaPath((p) => p.masuk);
  const keluarArea = buildAreaPath((p) => p.keluar);

  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : points[points.length - 1] || null;

  return (
    <div className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6">
      <div className="relative z-10 flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(0,0,0,0.6)]">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                Line Chart 3D: Tren Kas Masuk vs Keluar
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Kedalaman kurva 3D perbandingan pemasukan &amp; pengeluaran real-time dari public.arus_kas
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start">
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                scope === 'ALL' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setScope('MONTH')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                scope === 'MONTH' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Bulan Ini
            </button>
          </div>
        </div>

        {/* Live Legend / Active Tooltip Strip */}
        {activePoint && (
          <div className="neu-inset px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#F8FAFC]">{formatTanggal(activePoint.date)}</span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-[#22C55E]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
                Masuk: {formatRupiah(activePoint.masuk)}
              </span>
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-[#EF4444]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
                Keluar: {formatRupiah(activePoint.keluar)}
              </span>
            </div>
          </div>
        )}

        {points.length === 0 ? (
          <div className="h-60 neu-inset flex items-center justify-center text-xs text-[#94A3B8] text-center px-4">
            Belum ada data tren arus kas pada periode ini.
          </div>
        ) : (
          <div className="w-full overflow-x-auto rounded-2xl border border-slate-300/25 bg-[#090A0D] p-2 shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)]">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[560px] h-auto select-none">
              <defs>
                <linearGradient id="gradMasukArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="gradKeluarArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0.02" />
                </linearGradient>
                <radialGradient id="sphereMasuk" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#4ADE80" />
                  <stop offset="55%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#14532D" />
                </radialGradient>
                <radialGradient id="sphereKeluar" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#F87171" />
                  <stop offset="55%" stopColor="#EF4444" />
                  <stop offset="100%" stopColor="#991B1B" />
                </radialGradient>
                <filter id="lineExtrudeShadow" x="-10%" y="-10%" width="120%" height="140%">
                  <feDropShadow dx="0" dy="5" stdDeviation="3" floodColor="#000000" floodOpacity="0.65" />
                </filter>
              </defs>

              {/* Horizontal Grid + Y Axis */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const v = maxVal * t;
                const y = getY(v);
                return (
                  <g key={i}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="rgba(255, 255, 255, 0.08)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                      fontWeight="600"
                      fill="#94A3B8"
                    >
                      {formatCompactRp(v)}
                    </text>
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {points.map((p, idx) => {
                const x = getX(idx);
                const show =
                  points.length <= 8 ||
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx % Math.ceil(points.length / 6) === 0;
                return (
                  <g key={p.date}>
                    {hoverIdx === idx && (
                      <line
                        x1={x}
                        y1={padT}
                        x2={x}
                        y2={padT + plotH}
                        stroke="#94A3B8"
                        strokeDasharray="3 3"
                        strokeWidth="1.2"
                      />
                    )}
                    {show && (
                      <text
                        x={x}
                        y={svgH - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                        fontWeight="600"
                        fill="#94A3B8"
                      >
                        {shortDateLabel(p.date)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Soft Gradient Area Fills */}
              {points.length > 1 && (
                <>
                  <path d={masukArea} fill="url(#gradMasukArea)" />
                  <path d={keluarArea} fill="url(#gradKeluarArea)" />
                </>
              )}

              {/* 3D Extruded Curve Paths with Dark Drop Shadow */}
              {points.length > 1 && (
                <g filter="url(#lineExtrudeShadow)">
                  <path
                    d={masukPath}
                    fill="none"
                    stroke="#050507"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0, 2)"
                    opacity="0.6"
                  />
                  <path
                    d={masukPath}
                    fill="none"
                    stroke="#22C55E"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={keluarPath}
                    fill="none"
                    stroke="#050507"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0, 2)"
                    opacity="0.6"
                  />
                  <path
                    d={keluarPath}
                    fill="none"
                    stroke="#EF4444"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}

              {/* 3D Spherical Node Markers */}
              {points.map((p, idx) => {
                const x = getX(idx);
                const ym = getY(p.masuk);
                const yk = getY(p.keluar);
                const isActive = hoverIdx === idx;
                return (
                  <g
                    key={p.date}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    {/* Hit area */}
                    <rect
                      x={x - 16}
                      y={padT}
                      width={32}
                      height={plotH}
                      fill="transparent"
                    />
                    <circle
                      cx={x}
                      cy={ym + 2.5}
                      r={isActive ? 6.5 : 5}
                      fill="rgba(0, 0, 0, 0.55)"
                    />
                    <circle
                      cx={x}
                      cy={ym}
                      r={isActive ? 6.5 : 5}
                      fill="url(#sphereMasuk)"
                    />
                    <circle
                      cx={x}
                      cy={yk + 2.5}
                      r={isActive ? 6.5 : 5}
                      fill="rgba(0, 0, 0, 0.55)"
                    />
                    <circle
                      cx={x}
                      cy={yk}
                      r={isActive ? 6.5 : 5}
                      fill="url(#sphereKeluar)"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. HELPER IKON KATEGORI VECTOR SVG (UNTUK 3D BAR & 3D PIE CHART)
// ============================================================================
type VisualCategoryIcon = 'proyek' | 'kas' | 'pengeluaran' | 'armada' | 'tim' | 'material';

function resolveCategoryIconType(label: string): VisualCategoryIcon {
  const s = label.toLowerCase();
  if (/armada|servis|oli|ban|crane|bbm|kendaraan|truk|mobil/.test(s)) return 'armada';
  if (/gaji|payroll|tim|sdm|karyawan|upah|lembur|makan/.test(s)) return 'tim';
  if (/material|gudang|alat|kabel|tiang|trafo|fasilitas|stok/.test(s)) return 'material';
  if (/kas|saldo|bank|rekening|masuk|piutang|termin/.test(s)) return 'kas';
  if (/proyek|kontrak|sutm|sktm|pln|jaringan|instalasi/.test(s)) return 'proyek';
  return 'pengeluaran';
}

const CategoryVectorGlyph: React.FC<{
  kind: VisualCategoryIcon;
  cx: number;
  cy: number;
  size?: number;
  color?: string;
}> = ({ kind, cx, cy, size = 12, color = '#F8FAFC' }) => {
  const s = size / 24;
  const tx = cx - size / 2;
  const ty = cy - size / 2;

  return (
    <g
      transform={`translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${s.toFixed(3)})`}
      fill="none"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'proyek' && (
        <>
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </>
      )}
      {kind === 'kas' && (
        <>
          <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
          <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
        </>
      )}
      {kind === 'armada' && (
        <>
          <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
          <path d="M15 18H9" />
          <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
          <circle cx="17" cy="18" r="2" />
          <circle cx="7" cy="18" r="2" />
        </>
      )}
      {kind === 'tim' && (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      )}
      {kind === 'material' && (
        <>
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </>
      )}
      {kind === 'pengeluaran' && (
        <>
          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
          <path d="M8 7h8" />
          <path d="M8 11h8" />
          <path d="M8 15h5" />
        </>
      )}
    </g>
  );
};

// ============================================================================
// 4. PIE CHART 3D EXPLODED ISOMETRIC (KOMPOSISI BIAYA & DISTRIBUSI ANGGARAN)
// ============================================================================
const PIE_3D_COLORS = [
  { top: '#3B82F6', topEnd: '#93C5FD', side: '#1E3A8A', accent: '#60A5FA' }, // Biru Baja
  { top: '#16A34A', topEnd: '#4ADE80', side: '#14532D', accent: '#22C55E' }, // Hijau Surplus
  { top: '#DC2626', topEnd: '#F87171', side: '#7F1D1D', accent: '#EF4444' }, // Merah Beban
  { top: '#D97706', topEnd: '#FBBF24', side: '#78350F', accent: '#F59E0B' }, // Emas Armada
  { top: '#0284C7', topEnd: '#38BDF8', side: '#0C4A6E', accent: '#38BDF8' }, // Cyan Tim
  { top: '#94A3B8', topEnd: '#F8FAFC', side: '#475569', accent: '#E2E8F0' }, // Platinum Silver
  { top: '#059669', topEnd: '#34D399', side: '#064E3B', accent: '#10B981' }, // Emerald
  { top: '#64748B', topEnd: '#CBD5E1', side: '#1E293B', accent: '#94A3B8' }, // Slate
];

interface PieGeometrySlice {
  name: string;
  total: number;
  pct: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  icon: VisualCategoryIcon;
  palette: (typeof PIE_3D_COLORS)[number];
}

function ellipsePt(cx: number, cy: number, rx: number, ry: number, angle: number) {
  return {
    x: cx + rx * Math.cos(angle),
    y: cy + ry * Math.sin(angle),
  };
}

function buildTopSlicePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  start: number,
  end: number
): string {
  const span = end - start;
  if (span >= Math.PI * 2 - 0.001) {
    return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
  }
  const p1 = ellipsePt(cx, cy, rx, ry, start);
  const p2 = ellipsePt(cx, cy, rx, ry, end);
  const largeArc = span > Math.PI ? 1 : 0;
  return `M ${cx.toFixed(2)} ${cy.toFixed(2)} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rx} ${ry} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
}

function buildSideWallPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  depth: number,
  start: number,
  end: number
): string {
  const p1 = ellipsePt(cx, cy, rx, ry, start);
  const p2 = ellipsePt(cx, cy, rx, ry, end);
  const largeArc = end - start > Math.PI ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rx} ${ry} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p2.x.toFixed(2)} ${(p2.y + depth).toFixed(2)}`,
    `A ${rx} ${ry} 0 ${largeArc} 0 ${p1.x.toFixed(2)} ${(p1.y + depth).toFixed(2)}`,
    'Z',
  ].join(' ');
}

function buildRadialCutWallPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  depth: number,
  angle: number
): string {
  const edge = ellipsePt(cx, cy, rx, ry, angle);
  return [
    `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
    `L ${edge.x.toFixed(2)} ${edge.y.toFixed(2)}`,
    `L ${edge.x.toFixed(2)} ${(edge.y + depth).toFixed(2)}`,
    `L ${cx.toFixed(2)} ${(cy + depth).toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const ExpensePie3DChart: React.FC<{
  slices: CategorySlice[];
  budgetSlices?: CategorySlice[];
  bulan: number;
  tahun: number;
  selectedCategory?: string | null;
  onSelectCategory?: (category: string | null) => void;
  pieScope?: 'MONTH' | 'ALL';
  onChangePieScope?: (scope: 'MONTH' | 'ALL') => void;
  onScrollToLog?: () => void;
}> = ({
  slices,
  budgetSlices,
  bulan,
  tahun,
  selectedCategory,
  onSelectCategory,
  pieScope = 'MONTH',
  onChangePieScope,
  onScrollToLog,
}) => {
  const [hoverName, setHoverName] = useState<string | null>(null);
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const [pieMode, setPieMode] = useState<'BIAYA' | 'ANGGARAN'>('BIAYA');

  const activeFilterName = selectedCategory !== undefined ? selectedCategory : localSelected;

  const handleSliceToggle = (name: string) => {
    if (pieMode === 'ANGGARAN') {
      setHoverName((prev) => (prev === name ? null : name));
      return;
    }
    const next = activeFilterName === name ? null : name;
    if (onSelectCategory) onSelectCategory(next);
    else setLocalSelected(next);
  };

  const handleResetFilter = () => {
    if (onSelectCategory) onSelectCategory(null);
    else setLocalSelected(null);
    setHoverName(null);
  };

  const activeInputSlices =
    pieMode === 'ANGGARAN' && budgetSlices && budgetSlices.length > 0 ? budgetSlices : slices;

  const nonZero = useMemo(
    () =>
      activeInputSlices
        .filter((s) => Number.isFinite(s.total) && s.total > 0)
        .sort((a, b) => b.total - a.total),
    [activeInputSlices]
  );

  const totalSum = useMemo(() => nonZero.reduce((s, item) => s + item.total, 0), [nonZero]);

  const geomSlices: PieGeometrySlice[] = useMemo(() => {
    if (totalSum <= 0) return [];
    let angle = -Math.PI / 2;
    return nonZero.map((item, idx) => {
      const pct = totalSum > 0 ? (item.total / totalSum) * 100 : 0;
      const span = totalSum > 0 ? (item.total / totalSum) * Math.PI * 2 : 0;
      const startAngle = angle;
      const endAngle = angle + span;
      angle = endAngle;
      return {
        name: item.name,
        total: item.total,
        pct,
        startAngle,
        endAngle,
        midAngle: (startAngle + endAngle) / 2,
        icon: resolveCategoryIconType(item.name),
        palette:
          PIE_3D_COLORS[idx % PIE_3D_COLORS.length] ||
          (SLICE_PALETTE[idx % SLICE_PALETTE.length] as unknown as (typeof PIE_3D_COLORS)[number]),
      };
    });
  }, [nonZero, totalSum]);

  const svgW = 920;
  const svgH = 330;
  const cx = 460;
  const cy = 152;
  const rx = 138;
  const ry = 70;
  const depth = 26;
  const badgeW = 228;
  const badgeH = 30;

  const getSlicePop = (name: string) => {
    if (geomSlices.length <= 1) return 0;
    if (pieMode === 'BIAYA' && activeFilterName === name) return 19;
    if (hoverName === name) return 13;
    return 6;
  };

  // Front-facing side wall segments (extruded 3D thickness) + exploded spacing
  const frontWallSegments = useMemo(() => {
    const segs: Array<{
      key: string;
      slice: PieGeometrySlice;
      a1: number;
      a2: number;
      cx: number;
      cy: number;
    }> = [];

    const norm = (a: number) => {
      let v = a % (Math.PI * 2);
      if (v < 0) v += Math.PI * 2;
      return v;
    };

    for (const s of geomSlices) {
      const pop = getSlicePop(s.name);
      const ox = cx + Math.cos(s.midAngle) * pop;
      const oy = cy + Math.sin(s.midAngle) * (pop * 0.62);

      const span = s.endAngle - s.startAngle;
      if (span >= Math.PI * 2 - 0.001) {
        segs.push({ key: `${s.name}-full`, slice: s, a1: 0, a2: Math.PI, cx: ox, cy: oy });
        continue;
      }

      const startMod = norm(s.startAngle);
      const endMod = startMod + span;
      const intervals: Array<[number, number]> = [
        [0, Math.PI],
        [Math.PI * 2, Math.PI * 3],
      ];

      intervals.forEach(([lo, hi], idx) => {
        const a1 = Math.max(startMod, lo);
        const a2 = Math.min(endMod, hi);
        if (a2 - a1 > 0.002) {
          segs.push({
            key: `${s.name}-${idx}`,
            slice: s,
            a1,
            a2,
            cx: ox,
            cy: oy,
          });
        }
      });
    }

    return segs.sort((a, b) => Math.sin((a.a1 + a.a2) / 2) - Math.sin((b.a1 + b.a2) / 2));
  }, [geomSlices, hoverName, activeFilterName, pieMode]);

  // L-shaped callout leader lines merentang luas ke kiri & kanan tanpa tumpang tindih
  const calloutPositions = useMemo(() => {
    interface CalloutItem {
      slice: PieGeometrySlice;
      anchorX: number;
      anchorY: number;
      elbowX: number;
      badgeX: number;
      badgeY: number;
      isRight: boolean;
    }

    const leftItems: CalloutItem[] = [];
    const rightItems: CalloutItem[] = [];

    // Batasi maksimal 12 callout teratas agar SVG tetap super rapi & anti-tumpuk
    const shownSlices = geomSlices.slice(0, 12);

    for (const s of shownSlices) {
      const pop = getSlicePop(s.name);
      const ox = cx + Math.cos(s.midAngle) * pop;
      const oy = cy + Math.sin(s.midAngle) * (pop * 0.62);

      const anchor = ellipsePt(ox, oy, rx * 0.84, ry * 0.84, s.midAngle);
      const elbow = ellipsePt(ox, oy, rx + 36, ry + 26, s.midAngle);
      const isRight = Math.cos(s.midAngle) >= -0.02;
      const clampedY = Math.max(26, Math.min(svgH - 26, elbow.y));
      const entry: CalloutItem = {
        slice: s,
        anchorX: anchor.x,
        anchorY: anchor.y,
        elbowX: isRight
          ? Math.max(cx + rx + 26, Math.min(svgW - badgeW - 32, elbow.x))
          : Math.min(cx - rx - 26, Math.max(badgeW + 32, elbow.x)),
        badgeX: isRight ? svgW - badgeW - 12 : 12,
        badgeY: clampedY,
        isRight,
      };
      if (isRight) rightItems.push(entry);
      else leftItems.push(entry);
    }

    const resolveOverlap = (arr: CalloutItem[]) => {
      arr.sort((a, b) => a.badgeY - b.badgeY);
      const minGap = 38;
      for (let i = 1; i < arr.length; i += 1) {
        if (arr[i].badgeY - arr[i - 1].badgeY < minGap) {
          arr[i].badgeY = arr[i - 1].badgeY + minGap;
        }
      }
      if (arr.length > 0 && arr[arr.length - 1].badgeY > svgH - 24) {
        const shift = arr[arr.length - 1].badgeY - (svgH - 24);
        for (let i = arr.length - 1; i >= 0; i -= 1) {
          arr[i].badgeY = Math.max(22, arr[i].badgeY - shift);
        }
        // Pass kedua untuk memastikan tidak ada tumpukan saat digeser ke atas
        for (let i = arr.length - 2; i >= 0; i -= 1) {
          if (arr[i + 1].badgeY - arr[i].badgeY < minGap) {
            arr[i].badgeY = Math.max(22, arr[i + 1].badgeY - minGap);
          }
        }
      }
    };

    resolveOverlap(rightItems);
    resolveOverlap(leftItems);
    return [...rightItems, ...leftItems];
  }, [geomSlices, hoverName, activeFilterName, pieMode]);

  const highlightedName = hoverName || (pieMode === 'BIAYA' ? activeFilterName : null);
  const hoveredSlice = geomSlices.find((s) => s.name === highlightedName) || geomSlices[0] || null;
  const hasBudgetOption = Boolean(budgetSlices && budgetSlices.length > 0);
  const hasSelectedFilter = Boolean(pieMode === 'BIAYA' && activeFilterName);

  const truncateLabel = (txt: string, maxLen = 17) =>
    txt.length > maxLen ? `${txt.slice(0, maxLen - 1)}…` : txt;

  return (
    <div className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6">
      <div className="relative z-10 flex flex-col justify-between gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(0,0,0,0.6)]">
              <PieChartIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                {pieMode === 'ANGGARAN'
                  ? '3D Exploded Pie Chart: Distribusi Anggaran Proyek'
                  : '3D Exploded Pie Chart: Proporsi Pengeluaran per Kategori'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {pieMode === 'ANGGARAN'
                  ? `Alokasi kontrak & modal kerja · Total ${formatRupiah(totalSum)}`
                  : `${pieScope === 'ALL' ? 'Semua Periode' : `${NAMA_BULAN[bulan - 1]} ${tahun}`} · Total ${formatRupiah(totalSum)} · Klik/tap irisan untuk memfilter Log Pengeluaran`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pieMode === 'BIAYA' && onChangePieScope && (
              <div className="neu-inset p-1 flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangePieScope('MONTH')}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                    pieScope === 'MONTH' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {NAMA_BULAN[bulan - 1]}
                </button>
                <button
                  type="button"
                  onClick={() => onChangePieScope('ALL')}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                    pieScope === 'ALL' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Semua
                </button>
              </div>
            )}

            {hasBudgetOption && (
              <div className="neu-inset p-1 flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPieMode('BIAYA');
                    setHoverName(null);
                  }}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                    pieMode === 'BIAYA' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Komposisi Biaya
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPieMode('ANGGARAN');
                    setHoverName(null);
                  }}
                  className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                    pieMode === 'ANGGARAN' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Distribusi Anggaran
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filter Aktif Banner + Tombol Putih 3D Reset */}
        {hasSelectedFilter && activeFilterName && (
          <div className="neu-inset px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 border border-white/25">
            <div className="text-xs text-[#E2E8F0]">
              <span className="text-[#94A3B8]">Filter kategori aktif: </span>
              <span className="font-extrabold text-white">{activeFilterName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onScrollToLog && (
                <button
                  type="button"
                  onClick={onScrollToLog}
                  className="btn-neu min-h-[34px] px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Lihat Log Pengeluaran
                </button>
              )}
              <button
                type="button"
                onClick={handleResetFilter}
                className="btn-silver-neu-3d min-h-[34px] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                Tampilkan Semua Kategori
              </button>
            </div>
          </div>
        )}

        {geomSlices.length === 0 ? (
          <div className="h-64 neu-inset rounded-2xl flex flex-col items-center justify-center text-xs text-[#94A3B8] text-center px-4 gap-2">
            <span className="dark-metallic-number text-2xl font-extrabold">0%</span>
            <span>
              Belum ada data {pieMode === 'ANGGARAN' ? 'distribusi anggaran proyek' : `pengeluaran pada ${pieScope === 'ALL' ? 'semua periode' : `${NAMA_BULAN[bulan - 1]} ${tahun}`}`}.
            </span>
            {pieMode === 'BIAYA' && pieScope === 'MONTH' && onChangePieScope && (
              <button
                type="button"
                onClick={() => onChangePieScope('ALL')}
                className="btn-silver-neu-3d mt-1 min-h-[34px] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
              >
                Tampilkan Semua Periode
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Stage SVG 3D Exploded Pie Lebar dengan L-Shaped Callout Lines */}
            <div className="relative w-full overflow-x-auto rounded-2xl border border-slate-300/20 bg-[#090A0D] p-2 sm:p-3 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)]">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full min-w-[600px] h-auto select-none"
                role="img"
                aria-label="3D Exploded Pie Chart Proporsi Pengeluaran per Kategori PT SMSI"
              >
                <defs>
                  {geomSlices.map((s, idx) => (
                    <linearGradient
                      key={s.name}
                      id={`pieTop-${pieMode}-${idx}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.palette.topEnd} />
                      <stop offset="100%" stopColor={s.palette.top} />
                    </linearGradient>
                  ))}
                  <filter id="pieFloorShadow3D" x="-15%" y="-15%" width="130%" height="145%">
                    <feDropShadow dx="0" dy="10" stdDeviation="6" floodColor="#000000" floodOpacity="0.72" />
                  </filter>
                </defs>

                {/* Base 3D Floor Shadow */}
                <ellipse
                  cx={cx}
                  cy={cy + depth + 14}
                  rx={rx + 18}
                  ry={ry + 7}
                  fill="rgba(0, 0, 0, 0.58)"
                />

                {/* Radial Cut Side Walls for Exploded 3D Depth */}
                {geomSlices.length > 1 &&
                  geomSlices.map((s) => {
                    const pop = getSlicePop(s.name);
                    const ox = cx + Math.cos(s.midAngle) * pop;
                    const oy = cy + Math.sin(s.midAngle) * (pop * 0.62);
                    const isDimmed = hasSelectedFilter && activeFilterName !== s.name;
                    return (
                      <g key={`cut-${s.name}`} opacity={isDimmed ? 0.35 : 0.92}>
                        <path
                          d={buildRadialCutWallPath(ox, oy, rx, ry, depth, s.startAngle)}
                          fill={s.palette.side}
                        />
                        <path
                          d={buildRadialCutWallPath(ox, oy, rx, ry, depth, s.endAngle)}
                          fill={s.palette.side}
                        />
                      </g>
                    );
                  })}

                {/* Outer 3D Extruded Side Walls */}
                <g filter="url(#pieFloorShadow3D)">
                  {frontWallSegments.map((seg) => {
                    const isDimmed = hasSelectedFilter && activeFilterName !== seg.slice.name;
                    return (
                      <path
                        key={seg.key}
                        d={buildSideWallPath(
                          seg.cx,
                          seg.cy,
                          rx,
                          ry,
                          depth,
                          seg.a1,
                          seg.a2
                        )}
                        fill={seg.slice.palette.side}
                        stroke={
                          hasSelectedFilter && activeFilterName === seg.slice.name
                            ? 'rgba(255, 255, 255, 0.55)'
                            : 'rgba(255, 255, 255, 0.16)'
                        }
                        strokeWidth={
                          hasSelectedFilter && activeFilterName === seg.slice.name ? '1.3' : '0.9'
                        }
                        opacity={isDimmed ? 0.4 : 1}
                        className="cursor-pointer transition-opacity duration-200"
                        onClick={() => handleSliceToggle(seg.slice.name)}
                      />
                    );
                  })}
                </g>

                {/* Top Tilted Isometric Exploded Slices + Inner Icons */}
                {geomSlices.map((s, idx) => {
                  const pop = getSlicePop(s.name);
                  const ox = cx + Math.cos(s.midAngle) * pop;
                  const oy = cy + Math.sin(s.midAngle) * (pop * 0.62);
                  const isSelected = pieMode === 'BIAYA' && activeFilterName === s.name;
                  const isActive = isSelected || hoverName === s.name;
                  const isDimmed = hasSelectedFilter && !isSelected;
                  const iconPt = ellipsePt(ox, oy, rx * 0.54, ry * 0.54, s.midAngle);
                  const showInnerIcon = s.endAngle - s.startAngle >= 0.36;

                  return (
                    <g
                      key={s.name}
                      onMouseEnter={() => setHoverName(s.name)}
                      onMouseLeave={() => setHoverName(null)}
                      onClick={() => handleSliceToggle(s.name)}
                      opacity={isDimmed ? 0.44 : 1}
                      className="cursor-pointer transition-opacity duration-200"
                      role="button"
                      tabIndex={0}
                      aria-label={`Filter kategori ${s.name} ${s.pct.toFixed(1)}%`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSliceToggle(s.name);
                        }
                      }}
                    >
                      <path
                        d={buildTopSlicePath(ox, oy, rx, ry, s.startAngle, s.endAngle)}
                        fill={`url(#pieTop-${pieMode}-${idx})`}
                        stroke={isSelected ? '#FFFFFF' : isActive ? '#F8FAFC' : 'rgba(255, 255, 255, 0.42)'}
                        strokeWidth={isSelected ? '2.4' : isActive ? '1.8' : '1'}
                      />
                      {showInnerIcon && (
                        <g opacity={isActive ? 1 : 0.92}>
                          <circle
                            cx={iconPt.x}
                            cy={iconPt.y}
                            r="11"
                            fill="rgba(9, 10, 14, 0.6)"
                            stroke="rgba(255, 255, 255, 0.4)"
                            strokeWidth="0.9"
                          />
                          <CategoryVectorGlyph
                            kind={s.icon}
                            cx={iconPt.x}
                            cy={iconPt.y}
                            size={12.5}
                            color="#FFFFFF"
                          />
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Wide L-Shaped Callout Leader Lines + Anchor Dots + Percentage Badges */}
                {calloutPositions.map((c) => {
                  const isSelected = pieMode === 'BIAYA' && activeFilterName === c.slice.name;
                  const isActive = isSelected || hoverName === c.slice.name;
                  const isDimmed = hasSelectedFilter && !isSelected;
                  const edgeConnectX = c.isRight ? c.badgeX : c.badgeX + badgeW;
                  const pctStr =
                    c.slice.pct >= 10 || Number.isInteger(Number(c.slice.pct.toFixed(1)))
                      ? `${c.slice.pct.toFixed(c.slice.pct < 10 ? 1 : 0)}%`
                      : `${c.slice.pct.toFixed(1)}%`;

                  return (
                    <g
                      key={`callout-${c.slice.name}`}
                      onMouseEnter={() => setHoverName(c.slice.name)}
                      onMouseLeave={() => setHoverName(null)}
                      onClick={() => handleSliceToggle(c.slice.name)}
                      opacity={isDimmed ? 0.5 : 1}
                      className="cursor-pointer transition-opacity duration-200"
                    >
                      <polyline
                        points={`${c.anchorX.toFixed(1)},${c.anchorY.toFixed(1)} ${c.elbowX.toFixed(1)},${c.badgeY.toFixed(1)} ${edgeConnectX.toFixed(1)},${c.badgeY.toFixed(1)}`}
                        fill="none"
                        stroke={isSelected ? '#FFFFFF' : isActive ? '#E2E8F0' : c.slice.palette.accent}
                        strokeWidth={isSelected ? '2.2' : isActive ? '1.8' : '1.3'}
                        opacity={isActive ? 1 : 0.85}
                      />
                      <circle
                        cx={c.anchorX}
                        cy={c.anchorY}
                        r={isSelected ? '4.2' : '3.4'}
                        fill="#FFFFFF"
                        stroke={c.slice.palette.side}
                        strokeWidth="1.5"
                      />
                      <rect
                        x={c.badgeX}
                        y={c.badgeY - badgeH / 2}
                        width={badgeW}
                        height={badgeH}
                        rx="9"
                        fill={isSelected ? '#1E293B' : isActive ? '#171C28' : '#11141C'}
                        stroke={isSelected ? '#FFFFFF' : isActive ? '#CBD5E1' : 'rgba(203, 213, 225, 0.32)'}
                        strokeWidth={isSelected ? '1.8' : isActive ? '1.3' : '0.9'}
                      />
                      <circle
                        cx={c.badgeX + 16}
                        cy={c.badgeY}
                        r="9"
                        fill="rgba(255, 255, 255, 0.06)"
                      />
                      <CategoryVectorGlyph
                        kind={c.slice.icon}
                        cx={c.badgeX + 16}
                        cy={c.badgeY}
                        size={11.5}
                        color={c.slice.palette.accent}
                      />
                      <text
                        x={c.badgeX + 31}
                        y={c.badgeY - 2}
                        textAnchor="start"
                        fontSize="10.5"
                        fontWeight="700"
                        fill="#F8FAFC"
                      >
                        {truncateLabel(c.slice.name, 19)}
                      </text>
                      <text
                        x={c.badgeX + 31}
                        y={c.badgeY + 10}
                        textAnchor="start"
                        fontSize="9.5"
                        fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                        fontWeight="600"
                        fill="#94A3B8"
                      >
                        {formatCompactRp(c.slice.total)}
                      </text>
                      <text
                        x={c.badgeX + badgeW - 10}
                        y={c.badgeY + 4}
                        textAnchor="end"
                        fontSize="12"
                        fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                        fontWeight="800"
                        fill={isSelected ? '#FFFFFF' : c.slice.palette.accent}
                      >
                        {pctStr}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Hover / Selection Telemetry Bar */}
            {hoveredSlice && (
              <div className="neu-inset px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs border border-slate-300/20">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: hoveredSlice.palette.accent }}
                  />
                  <span className="font-bold text-[#F8FAFC] truncate">{hoveredSlice.name}</span>
                  {pieMode === 'BIAYA' && (
                    <span className="text-[11px] text-[#94A3B8] hidden sm:inline">
                      {activeFilterName === hoveredSlice.name
                        ? '· Sedang memfilter Log Pengeluaran'
                        : '· Klik untuk memfilter Log Pengeluaran'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5 font-mono-num shrink-0">
                  <span className="font-extrabold text-white">
                    {formatRupiah(hoveredSlice.total)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-extrabold text-[#E2E8F0]">
                    {hoveredSlice.pct.toFixed(1)}%
                  </span>
                </div>
              </div>
            )}

            {/* Touch-Friendly Legend Grid (mudah di-tap di HP RAM 4GB maupun Desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {geomSlices.map((s) => {
                const isSelected = pieMode === 'BIAYA' && activeFilterName === s.name;
                const isActive = isSelected || hoverName === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onMouseEnter={() => setHoverName(s.name)}
                    onMouseLeave={() => setHoverName(null)}
                    onClick={() => handleSliceToggle(s.name)}
                    className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors border text-left ${
                      isSelected
                        ? 'bg-white/15 border-white text-white shadow-[0_0_0_1px_rgba(255,255,255,0.35)]'
                        : isActive
                          ? 'bg-white/10 border-slate-300/40'
                          : 'border-slate-500/20 bg-white/[0.02] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: s.palette.top }}
                      />
                      <span className="font-bold text-[#F8FAFC] truncate">{s.name}</span>
                    </div>
                    <span className="font-mono-num font-bold text-[#CBD5E1] shrink-0 text-[11px]">
                      {formatCompactRp(s.total)} · {s.pct.toFixed(1)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 5. 3D ISOMETRIC BAR CHART EKSEKUTIF (ANGGARAN, REALISASI & 5 KATEGORI UTAMA)
// ============================================================================
interface ExecutiveBarItem {
  id: string;
  label: string;
  sublabel: string;
  value: number;
  secondaryValue?: number;
  pct: number;
  icon: VisualCategoryIcon;
  palette: { frontTop: string; frontBot: string; side: string; top: string; accent: string };
}

const CATEGORY_3D_COLORS: Record<
  VisualCategoryIcon,
  { frontTop: string; frontBot: string; side: string; top: string; accent: string }
> = {
  proyek: {
    frontTop: '#E2E8F0',
    frontBot: '#94A3B8',
    side: '#475569',
    top: '#FFFFFF',
    accent: '#E2E8F0',
  },
  kas: {
    frontTop: '#4ADE80',
    frontBot: '#16A34A',
    side: '#14532D',
    top: '#86EFAC',
    accent: '#22C55E',
  },
  pengeluaran: {
    frontTop: '#F87171',
    frontBot: '#DC2626',
    side: '#7F1D1D',
    top: '#FCA5A5',
    accent: '#EF4444',
  },
  armada: {
    frontTop: '#FBBF24',
    frontBot: '#D97706',
    side: '#78350F',
    top: '#FDE68A',
    accent: '#F59E0B',
  },
  tim: {
    frontTop: '#38BDF8',
    frontBot: '#0284C7',
    side: '#0C4A6E',
    top: '#7DD3FC',
    accent: '#38BDF8',
  },
  material: {
    frontTop: '#A78BFA',
    frontBot: '#7C3AED',
    side: '#4C1D95',
    top: '#C4B5FD',
    accent: '#A78BFA',
  },
};

export const ExecutiveBar3DChart: React.FC<{
  data: AppDataset;
  bulan: number;
  tahun: number;
  totalSaldo: number;
  pengeluaranBulan: number;
  onNavigateProyek?: () => void;
}> = ({ data, bulan, tahun, totalSaldo, pengeluaranBulan, onNavigateProyek }) => {
  const [viewMode, setViewMode] = useState<'KATEGORI' | 'PROYEK'>('KATEGORI');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const monthPrefix = `${tahun}-${String(bulan).padStart(2, '0')}`;

  const { items, maxVal, secondaryLabel } = useMemo(() => {
    if (viewMode === 'PROYEK') {
      const proyekList = (data.proyek || []).slice(0, 5);
      const totalKontrakAll = proyekList.reduce((s, p) => s + (Number(p.nilai_kontrak) || 0), 0);
      const list: ExecutiveBarItem[] = proyekList.map((p, idx) => {
        const kontrak = Math.max(0, Number(p.nilai_kontrak) || 0);
        const terpakai = Math.max(0, Number(p.dana_terpakai) || 0);
        const pct =
          kontrak > 0
            ? Math.min(100, Math.round((terpakai / kontrak) * 1000) / 10)
            : totalKontrakAll > 0
              ? Math.round((kontrak / totalKontrakAll) * 1000) / 10
              : 0;
        const iconsOrder: VisualCategoryIcon[] = ['proyek', 'kas', 'armada', 'tim', 'pengeluaran'];
        const iconKind = iconsOrder[idx % iconsOrder.length];
        return {
          id: p.id,
          label: p.kode_proyek || `PRJ-${idx + 1}`,
          sublabel: p.nama_proyek,
          value: kontrak,
          secondaryValue: terpakai,
          pct: Number.isFinite(pct) ? pct : 0,
          icon: 'proyek',
          palette: CATEGORY_3D_COLORS[iconKind],
        };
      });
      const max = Math.max(
        1,
        ...list.map((x) => Math.max(x.value, x.secondaryValue || 0))
      );
      return { items: list, maxVal: max, secondaryLabel: 'Realisasi' };
    }

    // 5 Kategori Utama: Proyek, Kas, Pengeluaran, Armada, Tim
    const proyekNilai = (data.proyek || []).reduce(
      (s, p) => s + Math.max(0, Number(p.nilai_kontrak) || 0),
      0
    );
    const proyekTerpakai = (data.proyek || []).reduce(
      (s, p) => s + Math.max(0, Number(p.dana_terpakai) || 0),
      0
    );
    const kasNilai = Math.max(0, Number(totalSaldo) || 0);
    const pengeluaranNilai = Math.max(
      0,
      Number(pengeluaranBulan) ||
        (data.pengeluaran || [])
          .filter((e) => e.status !== 'Ditolak')
          .reduce((s, e) => s + Math.max(0, Number(e.nominal) || 0), 0)
    );
    const armadaBiaya = (data.servis_armada || []).reduce(
      (s, a) => s + Math.max(0, Number(a.biaya) || 0),
      0
    );
    const timPayroll = (data.payroll || [])
      .filter((p) => p.bulan === bulan && p.tahun === tahun)
      .reduce((s, p) => s + Math.max(0, Number(p.total_bersih) || 0), 0);
    const timMakan = (data.makan_bbm || [])
      .filter((m) => (m.tanggal || '').startsWith(monthPrefix))
      .reduce((s, m) => s + Math.max(0, Number(m.nominal) || 0), 0);
    const timTotal = timPayroll + timMakan;

    const rawList = [
      {
        id: 'cat-proyek',
        label: 'Proyek',
        sublabel: `Total Nilai Kontrak (${(data.proyek || []).length} proyek)`,
        value: proyekNilai,
        secondaryValue: proyekTerpakai,
        icon: 'proyek' as VisualCategoryIcon,
      },
      {
        id: 'cat-kas',
        label: 'Kas',
        sublabel: `Total Saldo ${(data.rekening || []).length} Rekening Aktif`,
        value: kasNilai,
        icon: 'kas' as VisualCategoryIcon,
      },
      {
        id: 'cat-pengeluaran',
        label: 'Pengeluaran',
        sublabel: `Beban Operasional ${NAMA_BULAN[bulan - 1]} ${tahun}`,
        value: pengeluaranNilai,
        icon: 'pengeluaran' as VisualCategoryIcon,
      },
      {
        id: 'cat-armada',
        label: 'Armada',
        sublabel: `Biaya Servis & Operasional ${(data.armada || []).length} Unit`,
        value: armadaBiaya,
        icon: 'armada' as VisualCategoryIcon,
      },
      {
        id: 'cat-tim',
        label: 'Tim',
        sublabel: `Gaji, Makan & BBM (${(data.karyawan || []).length} personel)`,
        value: timTotal,
        icon: 'tim' as VisualCategoryIcon,
      },
    ];

    const totalSum = rawList.reduce((s, x) => s + x.value, 0);
    const list: ExecutiveBarItem[] = rawList.map((r) => {
      const pct = totalSum > 0 ? Math.round((r.value / totalSum) * 1000) / 10 : 0;
      return {
        ...r,
        pct: Number.isFinite(pct) ? pct : 0,
        palette: CATEGORY_3D_COLORS[r.icon],
      };
    });
    const max = Math.max(1, ...list.map((x) => x.value));
    return { items: list, maxVal: max, secondaryLabel: 'Terpakai' };
  }, [data, viewMode, totalSaldo, pengeluaranBulan, bulan, tahun, monthPrefix]);

  const svgW = 920;
  const svgH = 315;
  const padL = 78;
  const padR = 34;
  const padT = 50;
  const padB = 66;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const baseY = padT + plotH;

  const isoDx = 15;
  const isoDy = -10;

  const activeItem =
    hoverIdx !== null && items[hoverIdx] ? items[hoverIdx] : items[0] || null;

  const valToHeight = (val: number) => {
    if (val <= 0 || maxVal <= 0) return 10; // Minimal 3D plinth saat nilai 0
    return Math.max(18, Math.min(plotH - 8, (val / maxVal) * (plotH - 8)));
  };

  return (
    <div className="w-full dark-metallic-card !rounded-[32px] p-5 sm:p-6">
      <div className="relative z-10 flex flex-col justify-between gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(0,0,0,0.6)]">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#F8FAFC]">
                Diagram Batang 3D: Perbandingan Anggaran &amp; Realisasi Keuangan
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Kolom isometrik 3D real-time dari Supabase · {viewMode === 'KATEGORI' ? '5 Kategori Utama' : `${items.length} Proyek Aktif`}
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('KATEGORI');
                setHoverIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                viewMode === 'KATEGORI' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              5 Kategori Utama
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('PROYEK');
                setHoverIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                viewMode === 'PROYEK' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Anggaran Proyek ({(data.proyek || []).length})
            </button>
          </div>
        </div>

      {viewMode === 'PROYEK' && items.length === 0 ? (
        <div className="flex-1 min-h-[240px] neu-inset rounded-2xl flex flex-col items-center justify-center text-center gap-2 px-4">
          <BarChart3 className="w-8 h-8 text-[#94A3B8]" />
          <p className="text-sm font-extrabold text-[#F8FAFC]">
            Belum Ada Proyek Aktif (0%)
          </p>
          <p className="text-xs text-[#94A3B8] max-w-xs">
            Total kontrak dan realisasi proyek akan tampil otomatis dalam batang 3D setelah proyek diajukan ke Supabase.
          </p>
          {onNavigateProyek && (
            <button
              type="button"
              onClick={onNavigateProyek}
              className="btn-silver-neu-3d mt-1 min-h-[34px] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
            >
              Buka Modul Proyek
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto rounded-2xl border border-slate-300/20 bg-[#090A0D] p-2 sm:p-3 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)]">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[580px] h-auto select-none">
              <defs>
                {items.map((item, idx) => (
                  <linearGradient
                    key={item.id}
                    id={`execBarGrad-${viewMode}-${idx}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={item.palette.frontTop} />
                    <stop offset="100%" stopColor={item.palette.frontBot} />
                  </linearGradient>
                ))}
                <linearGradient id="execBarRealisasi" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4ADE80" />
                  <stop offset="100%" stopColor="#15803D" />
                </linearGradient>
              </defs>

              {/* Grid horizontal & sumbu Y */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const v = maxVal * t;
                const y = baseY - t * (plotH - 8);
                return (
                  <g key={i}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="rgba(255, 255, 255, 0.08)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="9.5"
                      fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                      fontWeight="600"
                      fill="#94A3B8"
                    >
                      {t === 0 ? 'Rp 0' : formatCompactRp(v)}
                    </text>
                  </g>
                );
              })}

              {/* 3D Isometric Floor Plane */}
              <polygon
                points={`${padL},${baseY} ${padL + isoDx},${baseY + isoDy} ${svgW - padR + isoDx},${baseY + isoDy} ${svgW - padR},${baseY}`}
                fill="rgba(255, 255, 255, 0.05)"
                stroke="rgba(255, 255, 255, 0.1)"
                strokeWidth="0.7"
              />

              {/* Render tiap Batang 3D Isometrik + Garis Penunjuk Persentase + Ikon Alas */}
              {items.map((item, idx) => {
                const slotW = plotW / Math.max(1, items.length);
                const centerX = padL + idx * slotW + slotW / 2;
                const barW = viewMode === 'PROYEK' ? Math.min(38, slotW * 0.25) : Math.min(54, slotW * 0.42);
                const x = viewMode === 'PROYEK' ? centerX - barW - 2 : centerX - barW / 2 - 4;
                const h = valToHeight(item.value);
                const topY = baseY - h;
                const isHover = hoverIdx === idx;

                const topPoly = `${x},${topY} ${x + isoDx},${topY + isoDy} ${x + barW + isoDx},${topY + isoDy} ${x + barW},${topY}`;
                const sidePoly = `${x + barW},${topY} ${x + barW + isoDx},${topY + isoDy} ${x + barW + isoDx},${baseY + isoDy} ${x + barW},${baseY}`;

                // Secondary Realisasi 3D bar (mode PROYEK)
                const hasSec = viewMode === 'PROYEK' && item.secondaryValue !== undefined;
                const secX = centerX + 4;
                const secH = hasSec ? valToHeight(item.secondaryValue || 0) : 0;
                const secTopY = baseY - secH;

                // Leader line anchor di atas permukaan top face
                const anchorX = x + barW / 2 + isoDx * 0.5;
                const anchorY = topY + isoDy * 0.5;
                const stagger = idx % 2 === 0 ? 20 : 28;
                const badgeY = Math.max(18, anchorY - stagger);
                const badgeW = 48;
                const badgeX = Math.min(
                  svgW - padR - badgeW + 6,
                  Math.max(padL, anchorX + (idx % 2 === 0 ? 8 : -badgeW - 8))
                );
                const lineEndX = badgeX + (badgeX > anchorX ? 0 : badgeW);
                const pctLabel =
                  item.pct === 0
                    ? '0%'
                    : Number.isInteger(item.pct)
                      ? `${item.pct}%`
                      : `${item.pct.toFixed(1)}%`;

                return (
                  <g
                    key={item.id}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={() => setHoverIdx(isHover ? null : idx)}
                    className="cursor-pointer"
                  >
                    {isHover && (
                      <rect
                        x={padL + idx * slotW + 3}
                        y={padT - 12}
                        width={slotW - 6}
                        height={plotH + 14}
                        rx="8"
                        fill="rgba(255, 255, 255, 0.05)"
                      />
                    )}

                    {/* Base Shadow */}
                    <polygon
                      points={`${x + 3},${baseY} ${x + barW + isoDx + 5},${baseY + isoDy} ${x + barW + isoDx + 9},${baseY + 4} ${x + 7},${baseY + 4}`}
                      fill="rgba(0, 0, 0, 0.55)"
                    />

                    {/* Primary 3D Isometric Prism */}
                    <rect
                      x={x}
                      y={topY}
                      width={barW}
                      height={h}
                      fill={`url(#execBarGrad-${viewMode}-${idx})`}
                      stroke={isHover ? '#FFFFFF' : 'rgba(255, 255, 255, 0.25)'}
                      strokeWidth={isHover ? '1.1' : '0.6'}
                    />
                    <polygon
                      points={sidePoly}
                      fill={item.palette.side}
                      stroke="rgba(255, 255, 255, 0.16)"
                      strokeWidth="0.6"
                    />
                    <polygon
                      points={topPoly}
                      fill={item.palette.top}
                      stroke="rgba(255, 255, 255, 0.45)"
                      strokeWidth="0.7"
                    />

                    {/* Optional Secondary Realisasi Prism (mode PROYEK) */}
                    {hasSec && (
                      <g>
                        <rect
                          x={secX}
                          y={secTopY}
                          width={barW * 0.78}
                          height={secH}
                          fill="url(#execBarRealisasi)"
                          stroke="rgba(255,255,255,0.22)"
                          strokeWidth="0.6"
                        />
                        <polygon
                          points={`${secX + barW * 0.78},${secTopY} ${secX + barW * 0.78 + 8},${secTopY - 5} ${secX + barW * 0.78 + 8},${baseY - 5} ${secX + barW * 0.78},${baseY}`}
                          fill="#14532D"
                        />
                        <polygon
                          points={`${secX},${secTopY} ${secX + 8},${secTopY - 5} ${secX + barW * 0.78 + 8},${secTopY - 5} ${secX + barW * 0.78},${secTopY}`}
                          fill="#86EFAC"
                        />
                      </g>
                    )}

                    {/* Leader Line + Anchor Dot + Percentage Badge */}
                    <polyline
                      points={`${anchorX.toFixed(1)},${anchorY.toFixed(1)} ${anchorX.toFixed(1)},${badgeY.toFixed(1)} ${lineEndX.toFixed(1)},${badgeY.toFixed(1)}`}
                      fill="none"
                      stroke={isHover ? '#FFFFFF' : item.palette.accent}
                      strokeWidth={isHover ? '1.6' : '1.1'}
                      opacity={isHover ? 1 : 0.85}
                    />
                    <circle
                      cx={anchorX}
                      cy={anchorY}
                      r="3"
                      fill="#FFFFFF"
                      stroke={item.palette.side}
                      strokeWidth="1.3"
                    />
                    <rect
                      x={badgeX}
                      y={badgeY - 11}
                      width={badgeW}
                      height="20"
                      rx="5"
                      fill={isHover ? '#1E2433' : '#11141C'}
                      stroke={isHover ? '#FFFFFF' : item.palette.accent}
                      strokeWidth={isHover ? '1.2' : '0.8'}
                    />
                    <text
                      x={badgeX + badgeW / 2}
                      y={badgeY + 2.8}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                      fontWeight="800"
                      fill="#F8FAFC"
                    >
                      {pctLabel}
                    </text>

                    {/* Base Category Icon Pod + Label */}
                    <circle
                      cx={centerX}
                      cy={baseY + 22}
                      r="12"
                      fill={isHover ? '#1E2433' : '#141821'}
                      stroke={isHover ? '#FFFFFF' : item.palette.accent}
                      strokeWidth="1"
                    />
                    <CategoryVectorGlyph
                      kind={item.icon}
                      cx={centerX}
                      cy={baseY + 22}
                      size={12}
                      color={item.palette.accent}
                    />
                    <text
                      x={centerX}
                      y={baseY + 46}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isHover ? '800' : '700'}
                      fill={isHover ? '#FFFFFF' : '#CBD5E1'}
                    >
                      {item.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Hover / Active Tooltip (Nominal Rupiah Asli + Persentase) */}
            {activeItem && (
              <div className="mt-1.5 neu-inset px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs border border-slate-300/20">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: activeItem.palette.accent }}
                  />
                  <span className="font-bold text-[#F8FAFC] truncate">
                    {activeItem.label}
                  </span>
                  <span className="text-[11px] text-[#94A3B8] truncate hidden sm:inline">
                    · {activeItem.sublabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono-num shrink-0">
                  <span className="font-extrabold text-white">
                    {formatRupiah(activeItem.value)}
                  </span>
                  {activeItem.secondaryValue !== undefined && activeItem.secondaryValue > 0 && (
                    <span className="text-[11px] text-[#4ADE80]">
                      ({secondaryLabel}: {formatCompactRp(activeItem.secondaryValue)})
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[11px] font-extrabold text-[#E2E8F0]">
                    {activeItem.pct.toFixed(1)}%
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. DIAGRAM / BAR CHART 3D ISOMETRIC (PERBANDINGAN PER MODUL / REKENING)
// ============================================================================
interface ComparisonGroup {
  label: string;
  sublabel: string;
  masukAtauAnggaran: number;
  keluarAtauRealisasi: number;
}

export const ModuleComparisonBar3DChart: React.FC<{
  data: AppDataset;
}> = ({ data }) => {
  const [mode, setMode] = useState<'REKENING' | 'MODUL'>('MODUL');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const groups: ComparisonGroup[] = useMemo(() => {
    if (mode === 'REKENING') {
      return data.rekening.map((rek) => {
        const mutasi = data.arus_kas.filter((a) => a.rekening_id === rek.id);
        const masuk = mutasi.filter((m) => m.tipe === 'MASUK').reduce((s, m) => s + m.nominal, 0);
        const keluar = mutasi.filter((m) => m.tipe === 'KELUAR').reduce((s, m) => s + m.nominal, 0);
        return {
          label: rek.nama_bank.replace(' Operasional', '').replace(' Kantor', ''),
          sublabel: rek.nama_bank,
          masukAtauAnggaran: masuk,
          keluarAtauRealisasi: keluar,
        };
      });
    }

    // Perbandingan Pemasukan/Anggaran vs Realisasi Pengeluaran per Modul Operasional
    const kasMasukProyek = data.arus_kas
      .filter(
        (k) =>
          k.tipe === 'MASUK' &&
          (k.referensi_modul === 'Manual' ||
            k.referensi_modul === 'Piutang' ||
            k.referensi_modul === 'Proyek')
      )
      .reduce((s, k) => s + k.nominal, 0);
    const piutangTotal = data.piutang.reduce((s, p) => s + p.total_piutang, 0);
    const piutangTerbayar = data.piutang.reduce((s, p) => s + p.terbayar, 0);

    const pengajuanTotal = data.pengeluaran
      .filter((e) => e.status !== 'Ditolak')
      .reduce((s, e) => s + e.nominal, 0);
    const pengajuanDibayar = data.pengeluaran
      .filter((e) => e.status === 'Dibayar')
      .reduce((s, e) => s + e.nominal, 0);

    const matJual = data.material_transaksi
      .filter((m) => m.tipe === 'PENJUALAN_SISA')
      .reduce((s, m) => s + m.total_nilai, 0);
    const matBeli = data.material_transaksi
      .filter((m) => m.tipe === 'PEMBELIAN')
      .reduce((s, m) => s + m.total_nilai, 0);

    const makanBbmTotal = data.makan_bbm.reduce((s, m) => s + m.nominal, 0);
    const makanBbmBayar = data.makan_bbm
      .filter((m) => m.status_bayar === 'Dibayar')
      .reduce((s, m) => s + m.nominal, 0);

    const armadaBiaya = data.servis_armada.reduce((s, a) => s + a.biaya, 0);
    const payrollAnggaran = data.payroll.reduce((s, p) => s + p.total_bersih, 0);
    const payrollBayar = data.payroll
      .filter((p) => p.status === 'Dibayar')
      .reduce((s, p) => s + p.total_bersih, 0);

    return [
      {
        label: 'Proyek',
        sublabel: 'Termin Masuk vs Pengajuan',
        masukAtauAnggaran: kasMasukProyek,
        keluarAtauRealisasi: pengajuanTotal,
      },
      {
        label: 'Piutang',
        sublabel: 'Total Tagihan vs Terbayar',
        masukAtauAnggaran: piutangTotal,
        keluarAtauRealisasi: piutangTerbayar,
      },
      {
        label: 'Material',
        sublabel: 'Jual Sisa vs Pembelian',
        masukAtauAnggaran: matJual,
        keluarAtauRealisasi: matBeli,
      },
      {
        label: 'Pengeluaran',
        sublabel: 'Diajukan/Disetujui vs Dibayar',
        masukAtauAnggaran: pengajuanTotal,
        keluarAtauRealisasi: pengajuanDibayar,
      },
      {
        label: 'Makan/BBM',
        sublabel: 'Tercatat vs Potong Kas',
        masukAtauAnggaran: makanBbmTotal,
        keluarAtauRealisasi: makanBbmBayar,
      },
      {
        label: 'Armada',
        sublabel: 'Perawatan & Servis Unit',
        masukAtauAnggaran: armadaBiaya,
        keluarAtauRealisasi: armadaBiaya,
      },
      {
        label: 'Payroll',
        sublabel: 'Total Slip vs Dibayar',
        masukAtauAnggaran: payrollAnggaran,
        keluarAtauRealisasi: payrollBayar,
      },
    ];
  }, [data, mode]);

  const svgW = 760;
  const svgH = 300;
  const padL = 78;
  const padR = 28;
  const padT = 26;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxVal = useMemo(() => {
    let m = 10_000_000;
    for (const g of groups) {
      if (g.masukAtauAnggaran > m) m = g.masukAtauAnggaran;
      if (g.keluarAtauRealisasi > m) m = g.keluarAtauRealisasi;
    }
    return m * 1.15;
  }, [groups]);

  const valToY = (v: number) => padT + plotH - (v / maxVal) * plotH;
  const baseY = padT + plotH;

  // Isometric prism offset
  const isoDx = 9;
  const isoDy = -6;

  const drawIsoColumn = (
    x: number,
    w: number,
    val: number,
    colors: { frontTop: string; frontBot: string; side: string; top: string },
    gradId: string
  ) => {
    const topY = valToY(val);
    const h = Math.max(4, baseY - topY);
    const actualTopY = baseY - h;

    const topPoly = [
      `${x},${actualTopY}`,
      `${x + isoDx},${actualTopY + isoDy}`,
      `${x + w + isoDx},${actualTopY + isoDy}`,
      `${x + w},${actualTopY}`,
    ].join(' ');

    const sidePoly = [
      `${x + w},${actualTopY}`,
      `${x + w + isoDx},${actualTopY + isoDy}`,
      `${x + w + isoDx},${baseY + isoDy}`,
      `${x + w},${baseY}`,
    ].join(' ');

    return (
      <g>
        {/* Floor Shadow */}
        <polygon
          points={`${x + 3},${baseY} ${x + w + isoDx + 4},${baseY + isoDy} ${x + w + isoDx + 8},${baseY + 4} ${x + 6},${baseY + 4}`}
          fill="rgba(15, 23, 42, 0.16)"
        />
        {/* Front Face */}
        <rect
          x={x}
          y={actualTopY}
          width={w}
          height={h}
          fill={`url(#${gradId})`}
          stroke="rgba(15, 23, 42, 0.28)"
          strokeWidth="0.8"
        />
        {/* Right 3D Dark Side Face */}
        <polygon
          points={sidePoly}
          fill={colors.side}
          stroke="rgba(15, 23, 42, 0.35)"
          strokeWidth="0.8"
        />
        {/* Top 3D Cap Face */}
        <polygon
          points={topPoly}
          fill={colors.top}
          stroke="rgba(15, 23, 42, 0.24)"
          strokeWidth="0.8"
        />
      </g>
    );
  };

  const activeGroup = hoverIdx !== null && groups[hoverIdx] ? groups[hoverIdx] : groups[0] || null;
  const labelPrimary = mode === 'REKENING' ? 'Pemasukan' : 'Anggaran / Tagihan / Masuk';
  const labelSecondary = mode === 'REKENING' ? 'Pengeluaran' : 'Realisasi / Dibayar';

  const isRekening = mode === 'REKENING';

  return (
    <div className="silver-frame-3d">
      <div className="neu-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#16181E] text-[#F8FAFC] border border-slate-300/35 flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(0,0,0,0.6)]">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Diagram Batang 3D: Perbandingan Anggaran &amp; Realisasi Keuangan
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Kolom isometrik 3D real-time per modul operasional maupun per rekening bank
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setMode('MODUL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                mode === 'MODUL' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Per Modul Operasional
            </button>
            <button
              type="button"
              onClick={() => setMode('REKENING')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                mode === 'REKENING' ? 'btn-silver-neu-3d' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Per Rekening Bank
            </button>
          </div>
        </div>

        {/* Active Hover Summary Bar */}
        {activeGroup && (
          <div className="neu-inset px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-bold text-[#F8FAFC]">{activeGroup.label}</span>{' '}
              <span className="text-[#94A3B8]">({activeGroup.sublabel})</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span
                className={`flex items-center gap-1.5 font-mono-num font-bold ${
                  isRekening ? 'text-[#22C55E]' : 'text-[#F8FAFC]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-sm ${
                    isRekening ? 'bg-[#22C55E]' : 'bg-[#F8FAFC]'
                  }`}
                />
                {labelPrimary}: {formatRupiah(activeGroup.masukAtauAnggaran)}
              </span>
              <span
                className={`flex items-center gap-1.5 font-mono-num font-bold ${
                  isRekening ? 'text-[#EF4444]' : 'text-[#94A3B8]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-sm ${
                    isRekening ? 'bg-[#EF4444]' : 'bg-[#64748B]'
                  }`}
                />
                {labelSecondary}: {formatRupiah(activeGroup.keluarAtauRealisasi)}
              </span>
            </div>
          </div>
        )}

        <div className="w-full overflow-x-auto rounded-2xl border border-slate-300/35 bg-slate-950 p-2 shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)]">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[540px] h-auto select-none">
            <defs>
              <linearGradient id="isoGreenFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22C55E" />
                <stop offset="100%" stopColor="#16A34A" />
              </linearGradient>
              <linearGradient id="isoRedFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#DC2626" />
              </linearGradient>
              <linearGradient id="isoObsidianFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#CBD5E1" />
              </linearGradient>
              <linearGradient id="isoSilverFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#64748B" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid + Y Axis */}
            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
              const v = maxVal * t;
              const y = valToY(v);
              return (
                <g key={i}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="'Space Grotesk', 'JetBrains Mono', monospace"
                    fontWeight="600"
                    fill="#94A3B8"
                  >
                    {formatCompactRp(v)}
                  </text>
                </g>
              );
            })}

            {/* Base 3D Floor Plane */}
            <polygon
              points={`${padL},${baseY} ${padL + 10},${baseY - 6} ${svgW - padR + 10},${baseY - 6} ${svgW - padR},${baseY}`}
              fill="rgba(255, 255, 255, 0.05)"
            />

            {/* Grouped 3D Isometric Columns */}
            {groups.map((g, idx) => {
              const groupSlot = plotW / Math.max(1, groups.length);
              const groupCenter = padL + idx * groupSlot + groupSlot / 2;
              const colW = Math.min(28, Math.max(16, groupSlot * 0.26));
              const gap = 8;
              const x1 = groupCenter - colW - gap / 2 - 4;
              const x2 = groupCenter + gap / 2 - 4;
              const isHover = hoverIdx === idx;

              return (
                <g
                  key={g.label}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  {isHover && (
                    <rect
                      x={padL + idx * groupSlot + 4}
                      y={padT}
                      width={groupSlot - 8}
                      height={plotH}
                      rx="8"
                      fill="rgba(255, 255, 255, 0.06)"
                    />
                  )}
                  {drawIsoColumn(
                    x1,
                    colW,
                    g.masukAtauAnggaran,
                    isRekening
                      ? {
                          frontTop: '#22C55E',
                          frontBot: '#16A34A',
                          side: '#14532D',
                          top: '#4ADE80',
                        }
                      : {
                          frontTop: '#FFFFFF',
                          frontBot: '#CBD5E1',
                          side: '#64748B',
                          top: '#FFFFFF',
                        },
                    isRekening ? 'isoGreenFront' : 'isoObsidianFront'
                  )}
                  {drawIsoColumn(
                    x2,
                    colW,
                    g.keluarAtauRealisasi,
                    isRekening
                      ? {
                          frontTop: '#EF4444',
                          frontBot: '#DC2626',
                          side: '#7F1D1D',
                          top: '#F87171',
                        }
                      : {
                          frontTop: '#64748B',
                          frontBot: '#334155',
                          side: '#1E222D',
                          top: '#94A3B8',
                        },
                    isRekening ? 'isoRedFront' : 'isoSilverFront'
                  )}
                  <text
                    x={groupCenter}
                    y={svgH - 14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isHover ? '800' : '700'}
                    fill={isHover ? '#F8FAFC' : '#94A3B8'}
                  >
                    {g.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
