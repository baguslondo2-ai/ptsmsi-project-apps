import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gauge,
  Loader2,
  MapPin,
  Navigation,
  Radio,
  ShieldAlert,
  Square,
  Sun,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Armada, GpsStatus } from '../types';
import { calculateHaversineDistanceMeters } from '../utils/geofencing';

interface DriverLiveGpsPanelProps {
  unit: Armada;
  token: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onGpsUpdated?: (partial: Partial<Armada>) => void;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

const GPS_INTERVAL_MS = 10_000;

function formatJamWibFromIso(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d) + ' WIB'
  );
}

export const DriverLiveGpsPanel: React.FC<DriverLiveGpsPanelProps> = ({
  unit,
  token,
  onNotify,
  onGpsUpdated,
}) => {
  const [isTracking, setIsTracking] = useState(unit.status_gps === 'Dalam Perjalanan');
  const [busy, setBusy] = useState(false);
  const [statusGps, setStatusGps] = useState<GpsStatus>(unit.status_gps || 'Standby');
  const [lat, setLat] = useState<number | null>(unit.lat ?? null);
  const [lng, setLng] = useState<number | null>(unit.lng ?? null);
  const [speedKmh, setSpeedKmh] = useState<number>(Number(unit.kecepatan_kmh ?? 0));
  const [lastUpdateIso, setLastUpdateIso] = useState<string | null>(unit.last_gps_update ?? null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported, setWakeLockSupported] = useState(true);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [syncCount, setSyncCount] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const latestFixRef = useRef<{ lat: number; lng: number; speed: number; ts: number } | null>(null);
  const prevFixRef = useRef<{ lat: number; lng: number; ts: number } | null>(null);
  const sendingRef = useRef(false);
  const trackingActiveRef = useRef(false);

  const releaseWakeLock = useCallback(async () => {
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    setWakeLockActive(false);
    if (lock && !lock.released) {
      try {
        await lock.release();
      } catch {
        // Abaikan jika wake lock sudah dilepas oleh browser
      }
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      setWakeLockSupported(false);
      setWakeLockActive(false);
      return;
    }
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockSupported(true);
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const pushGpsUpdate = useCallback(
    async (payload: {
      lat: number | null;
      lng: number | null;
      kecepatan_kmh: number;
      status_gps: GpsStatus;
    }) => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      const nowIso = new Date().toISOString();
      try {
        await apiFetch('/api/driver/gps-update', {
          method: 'POST',
          token,
          body: {
            armada_id: unit.id,
            kode_unit: unit.kode_unit,
            lat: payload.lat,
            lng: payload.lng,
            kecepatan_kmh: payload.kecepatan_kmh,
            status_gps: payload.status_gps,
            last_gps_update: nowIso,
          },
        });
        setLastUpdateIso(nowIso);
        setStatusGps(payload.status_gps);
        setSyncCount((c) => c + 1);
        onGpsUpdated?.({
          lat: payload.lat,
          lng: payload.lng,
          kecepatan_kmh: payload.kecepatan_kmh,
          status_gps: payload.status_gps,
          last_gps_update: nowIso,
        });
      } catch (err) {
        setGpsError((err as Error).message || 'Gagal mengirim koordinat ke server.');
      } finally {
        sendingRef.current = false;
      }
    },
    [token, unit.id, unit.kode_unit, onGpsUpdated]
  );

  const stopWatchers = useCallback(() => {
    trackingActiveRef.current = false;
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    void releaseWakeLock();
  }, [releaseWakeLock]);

  const computeSpeedKmh = useCallback((pos: GeolocationPosition): number => {
    if (
      typeof pos.coords.speed === 'number' &&
      Number.isFinite(pos.coords.speed) &&
      pos.coords.speed >= 0
    ) {
      return Math.min(180, Math.round(pos.coords.speed * 3.6 * 10) / 10);
    }
    const prev = prevFixRef.current;
    const nowTs = pos.timestamp || Date.now();
    if (prev && nowTs > prev.ts + 1500) {
      const distM = calculateHaversineDistanceMeters(
        prev.lat,
        prev.lng,
        pos.coords.latitude,
        pos.coords.longitude
      );
      const dtSec = (nowTs - prev.ts) / 1000;
      const calcKmh = (distM / dtSec) * 3.6;
      if (Number.isFinite(calcKmh) && calcKmh >= 0 && calcKmh <= 180) {
        // Saring lonjakan drift GPS kecil saat kendaraan berhenti
        return calcKmh < 1.5 ? 0 : Math.round(calcKmh * 10) / 10;
      }
    }
    return 0;
  }, []);

  const startWatchLoop = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Perangkat ini tidak mendukung fitur GPS (Geolocation).');
      onNotify('Perangkat tidak mendukung GPS.', 'error');
      return false;
    }

    stopWatchers();
    setGpsError(null);
    trackingActiveRef.current = true;
    setIsTracking(true);
    setStatusGps('Dalam Perjalanan');
    await requestWakeLock();

    const handlePosition = (pos: GeolocationPosition, sendImmediately = false) => {
      const nextLat = pos.coords.latitude;
      const nextLng = pos.coords.longitude;
      const nextSpeed = computeSpeedKmh(pos);
      const ts = pos.timestamp || Date.now();

      prevFixRef.current = { lat: nextLat, lng: nextLng, ts };
      latestFixRef.current = { lat: nextLat, lng: nextLng, speed: nextSpeed, ts };

      setLat(nextLat);
      setLng(nextLng);
      setSpeedKmh(nextSpeed);
      setGpsError(null);

      if (sendImmediately) {
        void pushGpsUpdate({
          lat: nextLat,
          lng: nextLng,
          kecepatan_kmh: nextSpeed,
          status_gps: 'Dalam Perjalanan',
        });
      }
    };

    let sentFirstFix = false;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const shouldSendNow = !sentFirstFix;
        sentFirstFix = true;
        handlePosition(pos, shouldSendNow);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Izin lokasi ditolak. Aktifkan izin GPS pada browser/pengaturan HP agar lokasi armada dapat dipantau.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('Sinyal GPS belum tersedia. Pastikan GPS HP dalam keadaan aktif.');
        } else {
          setGpsError('Waktu pencarian sinyal GPS habis. Mencoba ulang otomatis...');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    // Kirim pembaruan periodik setiap 10 detik ke public.armada
    intervalRef.current = window.setInterval(() => {
      const fix = latestFixRef.current;
      if (!fix || !trackingActiveRef.current) return;
      void pushGpsUpdate({
        lat: fix.lat,
        lng: fix.lng,
        kecepatan_kmh: fix.speed,
        status_gps: 'Dalam Perjalanan',
      });
    }, GPS_INTERVAL_MS);

    return true;
  }, [computeSpeedKmh, onNotify, pushGpsUpdate, requestWakeLock, stopWatchers]);

  // Pulihkan Screen Wake Lock otomatis saat Driver kembali membuka tab/browser
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && trackingActiveRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [requestWakeLock]);

  // Jika sebelumnya status unit sudah 'Dalam Perjalanan', lanjutkan pemancar otomatis
  useEffect(() => {
    if (unit.status_gps === 'Dalam Perjalanan' && !trackingActiveRef.current) {
      void startWatchLoop();
    }
    return () => {
      stopWatchers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit.id]);

  const handleStart = async () => {
    setBusy(true);
    try {
      const ok = await startWatchLoop();
      if (ok) {
        onNotify(
          `Live GPS aktif untuk ${unit.kode_unit} (${unit.plat_nomor}). Lokasi dikirim tiap 10 detik.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    setBusy(true);
    try {
      const fix = latestFixRef.current;
      stopWatchers();
      setIsTracking(false);
      setSpeedKmh(0);
      await pushGpsUpdate({
        lat: fix?.lat ?? lat,
        lng: fix?.lng ?? lng,
        kecepatan_kmh: 0,
        status_gps: 'Tiba di Lokasi',
      });
      onNotify(`Perjalanan selesai. Status GPS ${unit.kode_unit} diubah ke Tiba di Lokasi.`);
    } finally {
      setBusy(false);
    }
  };

  const statusStyle =
    statusGps === 'Dalam Perjalanan'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
      : statusGps === 'Tiba di Lokasi'
        ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
        : 'bg-sky-500/15 text-sky-300 border-sky-400/40';

  return (
    <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
              isTracking
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-white/[0.06] border-slate-400/30 text-sky-300'
            }`}
          >
            <Radio className={`w-5 h-5 ${isTracking ? 'animate-pulse' : ''}`} />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                Pemancar Live GPS Armada · Interval 10 Detik
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold inline-flex items-center gap-1 ${statusStyle}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isTracking
                      ? 'bg-emerald-400 animate-ping'
                      : statusGps === 'Tiba di Lokasi'
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
                  }`}
                />
                <span>{statusGps}</span>
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              {unit.nama_unit} · <span className="font-mono-num text-sky-300">{unit.plat_nomor}</span>
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              Lokasi langsung disiarkan ke Peta Direktur Utama &amp; Direktur Teknik secara
              real-time. Screen Wake Lock otomatis menahan layar HP tetap menyala selama perjalanan.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          {!isTracking ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleStart}
              className="btn-silver-neu-3d min-h-[44px] px-5 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Navigation className="w-4 h-4 shrink-0" />
              )}
              <span>Mulai Berangkat (Aktifkan Live GPS)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleStop}
              className="btn-silver-neu-3d min-h-[44px] px-5 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              )}
              <span>Selesai / Tiba di Lokasi</span>
            </button>
          )}
        </div>
      </div>

      {gpsError && (
        <div className="relative z-10 p-3 rounded-2xl border border-rose-500/50 bg-rose-950/50 text-rose-200 text-xs flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
          <span className="font-semibold">{gpsError}</span>
        </div>
      )}

      {/* Telemetry Ringkas 1 Kolom Mobile */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Kecepatan
            </p>
            <p className="text-xl font-extrabold dark-metallic-number font-mono-num">
              {speedKmh.toFixed(1)} <span className="text-xs font-bold text-[#94A3B8]">km/j</span>
            </p>
          </div>
          <Gauge className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>

        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Koordinat GPS
            </p>
            <p className="text-xs font-extrabold text-[#F8FAFC] font-mono-num truncate">
              {lat !== null && lng !== null
                ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                : 'Menunggu sinyal GPS...'}
            </p>
          </div>
          <MapPin className="w-5 h-5 text-sky-400 shrink-0" />
        </div>

        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Update Terakhir
            </p>
            <p className="text-xs font-extrabold text-[#F8FAFC] font-mono-num">
              {formatJamWibFromIso(lastUpdateIso)}
            </p>
            {syncCount > 0 && (
              <p className="text-[10px] text-emerald-300 font-semibold">
                {syncCount}x terkirim
              </p>
            )}
          </div>
          <CheckCircle2
            className={`w-5 h-5 shrink-0 ${
              lastUpdateIso ? 'text-emerald-400' : 'text-slate-500'
            }`}
          />
        </div>

        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Screen Wake Lock
            </p>
            <p
              className={`text-xs font-extrabold ${
                wakeLockActive
                  ? 'text-emerald-300'
                  : !wakeLockSupported
                    ? 'text-amber-300'
                    : 'text-[#CBD5E1]'
              }`}
            >
              {wakeLockActive
                ? 'Aktif (Layar Tetap Nyala)'
                : !wakeLockSupported
                  ? 'Tidak Didukung Browser'
                  : 'Standby'}
            </p>
          </div>
          <Sun
            className={`w-5 h-5 shrink-0 ${
              wakeLockActive ? 'text-amber-300' : 'text-slate-500'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
