import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CandlestickChart,
  PieChart as PieChartIcon,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AppDataset } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { formatRupiah, formatTanggal, NAMA_BULAN } from '../../utils/format';

export interface CategorySlice {
  name: string;
  total: number;
}

const SLICE_PALETTE = [
  { top: '#8B0000', topEnd: '#A31616', side: '#4A0000' }, // Merah Maroon Korporat
  { top: '#D97706', topEnd: '#F59E0B', side: '#92400E' }, // Emas Korporat
  { top: '#16A34A', topEnd: '#22C55E', side: '#14532D' }, // Hijau Surplus
  { top: '#334155', topEnd: '#475569', side: '#1E293B' }, // Abu-abu Slate
  { top: '#5C0000', topEnd: '#8B0000', side: '#380000' }, // Maroon Gelap
  { top: '#B45309', topEnd: '#D97706', side: '#78350F' }, // Emas Gelap
  { top: '#15803D', topEnd: '#16A34A', side: '#064E3B' }, // Hijau Dalam
  { top: '#64748B', topEnd: '#94A3B8', side: '#334155' }, // Slate Muted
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
    return allCandles.slice(-18);
  }, [allCandles, monthPrefix, scope]);

  const svgW = 760;
  const svgH = 310;
  const padL = 18;
  const padR = 104; // Ruang sumbu harga di kanan ala MT4/MT5
  const padT = 22;
  const padB = 34;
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
    <div className="maroon-frame-3d">
      <div className="neu-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8B0000] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-3px_rgba(15,23,42,0.3)]">
              <CandlestickChart className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Candlestick Pergerakan Saldo Kas Perusahaan (MT5 Terminal)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time OHLC saldo kas dari transaksi masuk &amp; keluar · Hijau = Surplus (Close &ge; Open) · Merah = Defisit (Close &lt; Open)
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                scope === 'ALL' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Semua Periode ({allCandles.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('MONTH')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                scope === 'MONTH' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
              <span className="font-bold text-slate-900 dark:text-slate-50">
                {formatTanggal(activeCandle.date)}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                O:{' '}
                <strong className="font-mono-num text-slate-900 dark:text-slate-50">
                  {formatRupiah(activeCandle.open)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                H:{' '}
                <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(activeCandle.high)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                L:{' '}
                <strong className="font-mono-num text-[#8B0000] dark:text-rose-400">
                  {formatRupiah(activeCandle.low)}
                </strong>
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                C:{' '}
                <strong
                  className={`font-mono-num ${
                    activeCandle.isBullish ? 'text-[#16A34A] dark:text-emerald-400' : 'text-[#8B0000] dark:text-rose-400'
                  }`}
                >
                  {formatRupiah(activeCandle.close)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1 font-mono-num font-extrabold ${
                  activeCandle.net >= 0 ? 'text-[#16A34A] dark:text-emerald-400' : 'text-[#8B0000] dark:text-rose-400'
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
              <span className="text-slate-500 dark:text-slate-400 font-mono-num">
                ({activeCandle.trxCount} trx)
              </span>
            </div>
          </div>
        )}

        {candles.length === 0 ? (
          <div className="h-64 neu-inset flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
            Belum ada mutasi transaksi kas pada periode {NAMA_BULAN[bulan - 1]} {tahun}.
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-300 dark:border-rose-900/45 bg-[#F8FAFC] dark:bg-[#0B0408] p-2 shadow-[inset_0_2px_6px_rgba(15,23,42,0.1)]">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto select-none cursor-crosshair"
              onMouseMove={handleMouseMove}
              onMouseLeave={() => {
                setHoverIdx(null);
                setCursorSvg(null);
              }}
              role="img"
              aria-label="Grafik Candlestick 2D Pergerakan Saldo Kas PT SMSI"
            >
              {/* Plot Frame */}
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={plotH}
                fill={isDark ? '#080307' : '#FFFFFF'}
                stroke={isDark ? 'rgba(197, 3, 55, 0.35)' : '#CBD5E1'}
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
                      stroke={isDark ? 'rgba(197, 3, 55, 0.18)' : '#E2E8F0'}
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={svgW - padR + 8}
                      y={y + 3.5}
                      fontSize="10"
                      fontFamily="'JetBrains Mono', monospace"
                      fontWeight="600"
                      fill={isDark ? '#CBD5E1' : '#475569'}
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
                      stroke={isDark ? 'rgba(197, 3, 55, 0.1)' : '#F1F5F9'}
                      strokeWidth="1"
                    />
                    {showLabel && (
                      <text
                        x={cx}
                        y={svgH - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="'JetBrains Mono', monospace"
                        fontWeight="600"
                        fill={isDark ? '#CBD5E1' : '#475569'}
                      >
                        {c.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Current Close Horizontal Price Line (MT4 Style - Emas Korporat) */}
              <line
                x1={padL}
                y1={latestCloseY}
                x2={svgW - padR}
                y2={latestCloseY}
                stroke="#D97706"
                strokeWidth="1.2"
                strokeDasharray="5 3"
              />
              <rect
                x={svgW - padR + 3}
                y={latestCloseY - 10}
                width={padR - 8}
                height={20}
                rx="4"
                fill="#D97706"
              />
              <text
                x={svgW - padR + 9}
                y={latestCloseY + 3.5}
                fontSize="9.5"
                fontFamily="'JetBrains Mono', monospace"
                fontWeight="700"
                fill="#FFFFFF"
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
                const fill = c.isBullish
                  ? isDark
                    ? '#22C55E'
                    : '#16A34A'
                  : isDark
                    ? '#E11D48'
                    : '#8B0000';
                const stroke = c.isBullish
                  ? isDark
                    ? '#15803D'
                    : '#14532D'
                  : isDark
                    ? '#FB7185'
                    : '#4A0000';
                const isHovered = hoverIdx === idx;

                return (
                  <g key={c.date}>
                    {isHovered && (
                      <rect
                        x={padL + idx * slotW}
                        y={padT}
                        width={slotW}
                        height={plotH}
                        fill={isDark ? 'rgba(244, 63, 94, 0.08)' : 'rgba(15, 23, 42, 0.05)'}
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
                    stroke={isDark ? '#CBD5E1' : '#334155'}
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
                    stroke={isDark ? '#CBD5E1' : '#334155'}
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
                    fill={isDark ? '#C50337' : '#334155'}
                  />
                  <text
                    x={svgW - padR + 9}
                    y={cursorSvg.y + 3}
                    fontSize="9"
                    fontFamily="'JetBrains Mono', monospace"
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
  const { isDark } = useTheme();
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
    return scope === 'ALL' ? list.slice(-14) : list;
  }, [data.arus_kas, monthPrefix, scope]);

  const svgW = 640;
  const svgH = 290;
  const padL = 76;
  const padR = 24;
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
    <div className="maroon-frame-3d h-full">
      <div className="neu-surface h-full p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#8B0000] text-white flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(15,23,42,0.3)]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Line Chart 3D: Tren Kas Masuk vs Keluar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kedalaman kurva 3D perbandingan pemasukan &amp; pengeluaran
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start">
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                scope === 'ALL' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setScope('MONTH')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${
                scope === 'MONTH' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Bulan Ini
            </button>
          </div>
        </div>

        {/* Live Legend / Active Tooltip Strip */}
        {activePoint && (
          <div className="neu-inset px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-50">{formatTanggal(activePoint.date)}</span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-[#16A34A] dark:text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] dark:bg-emerald-400" />
                Masuk: {formatRupiah(activePoint.masuk)}
              </span>
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-[#8B0000] dark:text-rose-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8B0000] dark:bg-rose-400" />
                Keluar: {formatRupiah(activePoint.keluar)}
              </span>
            </div>
          </div>
        )}

        {points.length === 0 ? (
          <div className="h-60 neu-inset flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
            Belum ada data tren arus kas pada periode ini.
          </div>
        ) : (
          <div className="w-full rounded-2xl border border-[#CBD5E1] dark:border-rose-900/45 bg-[#FFFFFF] dark:bg-[#080307] p-2 shadow-[inset_0_2px_6px_rgba(15,23,42,0.06)]">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto select-none">
              <defs>
                <linearGradient id="gradMasukArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16A34A" stopOpacity={isDark ? '0.3' : '0.24'} />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="gradKeluarArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={isDark ? '#E11D48' : '#8B0000'} stopOpacity={isDark ? '0.28' : '0.22'} />
                  <stop offset="100%" stopColor={isDark ? '#E11D48' : '#8B0000'} stopOpacity="0.02" />
                </linearGradient>
                <radialGradient id="sphereMasuk" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#4ADE80" />
                  <stop offset="55%" stopColor="#16A34A" />
                  <stop offset="100%" stopColor="#14532D" />
                </radialGradient>
                <radialGradient id="sphereKeluar" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#B91C1C" />
                  <stop offset="55%" stopColor="#8B0000" />
                  <stop offset="100%" stopColor="#4A0000" />
                </radialGradient>
                <filter id="lineExtrudeShadow" x="-10%" y="-10%" width="120%" height="140%">
                  <feDropShadow dx="0" dy="5" stdDeviation="2.5" floodColor="#334155" floodOpacity="0.24" />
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
                      stroke={isDark ? 'rgba(197, 3, 55, 0.2)' : '#CBD5E1'}
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="'JetBrains Mono', monospace"
                      fontWeight="600"
                      fill={isDark ? '#CBD5E1' : '#475569'}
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
                        stroke={isDark ? '#CBD5E1' : '#475569'}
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
                        fontFamily="'JetBrains Mono', monospace"
                        fontWeight="600"
                        fill={isDark ? '#CBD5E1' : '#475569'}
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
                    stroke="#14532D"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0, 2)"
                    opacity="0.35"
                  />
                  <path
                    d={masukPath}
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={keluarPath}
                    fill="none"
                    stroke="#4A0000"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0, 2)"
                    opacity="0.35"
                  />
                  <path
                    d={keluarPath}
                    fill="none"
                    stroke={isDark ? '#E11D48' : '#8B0000'}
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
                      fill="rgba(15, 23, 42, 0.28)"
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
                      fill="rgba(15, 23, 42, 0.28)"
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
// 3. PIE CHART 3D ISOMETRIC / EXTRUDED (PROPORSI PENGELUARAN PER KATEGORI)
// ============================================================================
interface PieGeometrySlice {
  name: string;
  total: number;
  pct: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  palette: (typeof SLICE_PALETTE)[number];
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
  return `M ${cx} ${cy} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rx} ${ry} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z`;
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

export const ExpensePie3DChart: React.FC<{
  slices: CategorySlice[];
  bulan: number;
  tahun: number;
}> = ({ slices, bulan, tahun }) => {
  const [hoverName, setHoverName] = useState<string | null>(null);

  const nonZero = useMemo(
    () => slices.filter((s) => s.total > 0).sort((a, b) => b.total - a.total),
    [slices]
  );

  const totalSum = useMemo(() => nonZero.reduce((s, item) => s + item.total, 0), [nonZero]);

  const geomSlices: PieGeometrySlice[] = useMemo(() => {
    if (totalSum <= 0) return [];
    let angle = -Math.PI / 2;
    return nonZero.map((item, idx) => {
      const pct = (item.total / totalSum) * 100;
      const span = (item.total / totalSum) * Math.PI * 2;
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
        palette: SLICE_PALETTE[idx % SLICE_PALETTE.length],
      };
    });
  }, [nonZero, totalSum]);

  const cx = 160;
  const cy = 104;
  const rx = 116;
  const ry = 66;
  const depth = 24;

  // Front-facing side wall segments (where sin(theta) >= 0, i.e. theta in [0, PI] mod 2PI)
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
      const pop = hoverName === s.name ? 7 : 0;
      const ox = cx + Math.cos(s.midAngle) * pop;
      const oy = cy + Math.sin(s.midAngle) * (pop * 0.6);

      // Split arc across multiples of 2PI and extract intersection with [0, PI]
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

    // Sort back-to-front by vertical center of the arc
    return segs.sort((a, b) => Math.sin((a.a1 + a.a2) / 2) - Math.sin((b.a1 + b.a2) / 2));
  }, [geomSlices, hoverName]);

  const hoveredSlice = geomSlices.find((s) => s.name === hoverName) || geomSlices[0] || null;

  return (
    <div className="maroon-frame-3d h-full">
      <div className="neu-surface h-full p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#8B0000] text-white flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(15,23,42,0.3)]">
            <PieChartIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Pie Chart 3D: Proporsi Pengeluaran per Kategori
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribusi pengeluaran {NAMA_BULAN[bulan - 1]} {tahun} · Total {formatRupiah(totalSum)}
            </p>
          </div>
        </div>

        {geomSlices.length === 0 ? (
          <div className="h-60 neu-inset flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
            Belum ada pengeluaran tercatat pada periode {NAMA_BULAN[bulan - 1]} {tahun}.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
            <div className="xl:col-span-7 flex flex-col items-center">
              <svg viewBox="0 0 320 226" className="w-full max-w-[320px] h-auto select-none">
                <defs>
                  {geomSlices.map((s, idx) => (
                    <linearGradient
                      key={s.name}
                      id={`pieTop-${idx}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.palette.topEnd} />
                      <stop offset="100%" stopColor={s.palette.top} />
                    </linearGradient>
                  ))}
                  <filter id="pieFloorShadow" x="-15%" y="-15%" width="130%" height="145%">
                    <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0F172A" floodOpacity="0.3" />
                  </filter>
                </defs>

                {/* Base 3D Shadow Ellipse */}
                <ellipse
                  cx={cx}
                  cy={cy + depth + 6}
                  rx={rx + 4}
                  ry={ry + 2}
                  fill="rgba(15, 23, 42, 0.2)"
                />

                {/* 3D Extruded Side Walls */}
                <g filter="url(#pieFloorShadow)">
                  {frontWallSegments.map((seg) => (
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
                      stroke="rgba(15, 23, 42, 0.3)"
                      strokeWidth="0.8"
                    />
                  ))}
                </g>

                {/* Top Tilted Isometric Slices */}
                {geomSlices.map((s, idx) => {
                  const pop = hoverName === s.name ? 7 : 0;
                  const ox = cx + Math.cos(s.midAngle) * pop;
                  const oy = cy + Math.sin(s.midAngle) * (pop * 0.6);
                  return (
                    <path
                      key={s.name}
                      d={buildTopSlicePath(ox, oy, rx, ry, s.startAngle, s.endAngle)}
                      fill={`url(#pieTop-${idx})`}
                      stroke="rgba(15, 23, 42, 0.28)"
                      strokeWidth="1"
                      onMouseEnter={() => setHoverName(s.name)}
                      onMouseLeave={() => setHoverName(null)}
                      className="cursor-pointer transition-opacity"
                    />
                  );
                })}
              </svg>

              {hoveredSlice && (
                <div className="neu-inset px-3.5 py-2 text-xs flex items-center justify-between gap-4 w-full max-w-[300px]">
                  <span className="font-bold text-slate-800 dark:text-slate-50 truncate">{hoveredSlice.name}</span>
                  <span className="font-mono-num font-extrabold text-[#8B0000] dark:text-rose-400 whitespace-nowrap">
                    {hoveredSlice.pct.toFixed(1)}% · {formatCompactRp(hoveredSlice.total)}
                  </span>
                </div>
              )}
            </div>

            {/* Category Breakdown List */}
            <div className="xl:col-span-5 space-y-2">
              {geomSlices.map((s) => {
                const isActive = hoverName === s.name;
                return (
                  <div
                    key={s.name}
                    onMouseEnter={() => setHoverName(s.name)}
                    onMouseLeave={() => setHoverName(null)}
                    className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors border ${
                      isActive
                        ? 'bg-[#EAEFF5] border-[#CBD5E1] dark:bg-rose-950/40 dark:border-rose-800/50'
                        : 'border-transparent hover:bg-[#EAEFF5]/70 dark:hover:bg-rose-950/25'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 shadow-[0_2px_4px_rgba(15,23,42,0.3)]"
                        style={{ backgroundColor: s.palette.top }}
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{s.name}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-slate-50 block">
                        {formatRupiah(s.total)}
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-500 dark:text-slate-400">
                        {s.pct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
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
  const { isDark } = useTheme();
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
      .filter((k) => k.tipe === 'MASUK' && (k.referensi_modul === 'Manual' || k.referensi_modul === 'Piutang'))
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

  return (
    <div className="maroon-frame-3d">
      <div className="neu-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#8B0000] text-white flex items-center justify-center shrink-0 shadow-[0_5px_12px_-3px_rgba(15,23,42,0.3)]">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Diagram Batang 3D: Perbandingan Anggaran &amp; Realisasi Keuangan
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kolom isometrik 3D real-time per modul operasional maupun per rekening bank
              </p>
            </div>
          </div>

          <div className="neu-inset p-1 flex items-center gap-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setMode('MODUL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                mode === 'MODUL' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Per Modul Operasional
            </button>
            <button
              type="button"
              onClick={() => setMode('REKENING')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap ${
                mode === 'REKENING' ? 'btn-maroon-3d' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
              <span className="font-bold text-slate-900 dark:text-slate-50">{activeGroup.label}</span>{' '}
              <span className="text-slate-500 dark:text-slate-400">({activeGroup.sublabel})</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A] dark:bg-emerald-400" />
                {labelPrimary}: {formatRupiah(activeGroup.masukAtauAnggaran)}
              </span>
              <span className="flex items-center gap-1.5 font-mono-num font-bold text-[#8B0000] dark:text-rose-400">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#8B0000] dark:bg-rose-400" />
                {labelSecondary}: {formatRupiah(activeGroup.keluarAtauRealisasi)}
              </span>
            </div>
          </div>
        )}

        <div className="w-full overflow-x-auto rounded-2xl border border-[#CBD5E1] dark:border-rose-900/45 bg-[#FFFFFF] dark:bg-[#080307] p-2 shadow-[inset_0_2px_6px_rgba(15,23,42,0.06)]">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[540px] h-auto select-none">
            <defs>
              <linearGradient id="isoGreenFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDark ? '#22C55E' : '#16A34A'} />
                <stop offset="100%" stopColor="#15803D" />
              </linearGradient>
              <linearGradient id="isoMaroonFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDark ? '#E11D48' : '#8B0000'} />
                <stop offset="100%" stopColor={isDark ? '#881337' : '#5C0000'} />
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
                    stroke={isDark ? 'rgba(197, 3, 55, 0.2)' : '#CBD5E1'}
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="'JetBrains Mono', monospace"
                    fontWeight="600"
                    fill={isDark ? '#CBD5E1' : '#475569'}
                  >
                    {formatCompactRp(v)}
                  </text>
                </g>
              );
            })}

            {/* Base 3D Floor Plane */}
            <polygon
              points={`${padL},${baseY} ${padL + 10},${baseY - 6} ${svgW - padR + 10},${baseY - 6} ${svgW - padR},${baseY}`}
              fill={isDark ? 'rgba(197, 3, 55, 0.14)' : 'rgba(15, 23, 42, 0.08)'}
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
                      fill={isDark ? 'rgba(244, 63, 94, 0.1)' : 'rgba(217, 119, 6, 0.08)'}
                    />
                  )}
                  {drawIsoColumn(
                    x1,
                    colW,
                    g.masukAtauAnggaran,
                    {
                      frontTop: '#16A34A',
                      frontBot: '#15803D',
                      side: '#14532D',
                      top: '#22C55E',
                    },
                    'isoGreenFront'
                  )}
                  {drawIsoColumn(
                    x2,
                    colW,
                    g.keluarAtauRealisasi,
                    isDark
                      ? {
                          frontTop: '#E11D48',
                          frontBot: '#881337',
                          side: '#4C0519',
                          top: '#FB7185',
                        }
                      : {
                          frontTop: '#8B0000',
                          frontBot: '#5C0000',
                          side: '#3D0000',
                          top: '#B91C1C',
                        },
                    'isoMaroonFront'
                  )}
                  <text
                    x={groupCenter}
                    y={svgH - 14}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isHover ? '800' : '700'}
                    fill={isHover ? (isDark ? '#FB7185' : '#8B0000') : isDark ? '#E2E8F0' : '#334155'}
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
