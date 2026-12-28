import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  Crosshair,
  ExternalLink,
  Gauge,
  MapPin,
  Navigation,
  Radio,
  Truck,
  UserCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Armada, GpsStatus } from '../types';

interface FleetLiveGpsMapProps {
  armada: Armada[];
  onSelectUnit?: (unitId: string) => void;
}

type GpsFilter = 'SEMUA' | 'PERJALANAN' | 'TIBA_STANDBY';

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatWaktuUpdate(iso: string | null | undefined): string {
  if (!iso) return 'Belum ada data';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Belum ada data';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d) + ' WIB'
  );
}

function normalizeGpsStatus(val: unknown): GpsStatus | undefined {
  const s = String(val || '').trim();
  if (s === 'Dalam Perjalanan' || s === 'Tiba di Lokasi' || s === 'Standby') return s;
  return undefined;
}

function hasValidCoords(u: Armada): u is Armada & { lat: number; lng: number } {
  return (
    typeof u.lat === 'number' &&
    typeof u.lng === 'number' &&
    Number.isFinite(u.lat) &&
    Number.isFinite(u.lng) &&
    Math.abs(u.lat) <= 90 &&
    Math.abs(u.lng) <= 180
  );
}

function buildMarkerPopupHtml(unit: Armada & { lat: number; lng: number }): string {
  const statusLabel = unit.status_gps || 'Standby';
  const badgeColor =
    statusLabel === 'Dalam Perjalanan'
      ? 'background:rgba(16,185,129,0.2);color:#6ee7b7;border:1px solid rgba(52,211,153,0.45);'
      : statusLabel === 'Tiba di Lokasi'
        ? 'background:rgba(245,158,11,0.2);color:#fcd34d;border:1px solid rgba(251,191,36,0.45);'
        : 'background:rgba(56,189,248,0.18);color:#7dd3fc;border:1px solid rgba(56,189,248,0.4);';

  const driverName = unit.driver_aktif || unit.pemegang || '-';
  const speedStr = `${Number(unit.kecepatan_kmh ?? 0).toFixed(1)} km/j`;
  const lastUpdateStr = formatWaktuUpdate(unit.last_gps_update);
  const gmapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(
    `${unit.lat},${unit.lng}`
  )}`;

  return `
    <div style="font-size:11px;line-height:1.45;color:#f8fafc;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid rgba(148,163,184,0.22);">
        <div>
          <div style="font-size:10px;font-weight:800;color:#38bdf8;letter-spacing:0.05em;">${escapeHtml(unit.kode_unit)}</div>
          <div style="font-size:12px;font-weight:800;color:#f8fafc;">${escapeHtml(unit.nama_unit)}</div>
        </div>
        <span style="padding:2px 8px;border-radius:9999px;font-size:9px;font-weight:800;white-space:nowrap;${badgeColor}">${escapeHtml(statusLabel)}</span>
      </div>
      <div style="display:grid;gap:3px;font-size:11px;">
        <div style="display:flex;justify-content:space-between;gap:8px;">
          <span style="color:#94a3b8;">Plat</span>
          <strong style="color:#f8fafc;">${escapeHtml(unit.plat_nomor || '-')}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;">
          <span style="color:#94a3b8;">Driver</span>
          <strong style="color:#f8fafc;text-align:right;">${escapeHtml(driverName)}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;">
          <span style="color:#94a3b8;">Kecepatan</span>
          <strong style="color:#6ee7b7;">${escapeHtml(speedStr)}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;">
          <span style="color:#94a3b8;">Update</span>
          <span style="color:#cbd5e1;font-weight:700;text-align:right;">${escapeHtml(lastUpdateStr)}</span>
        </div>
      </div>
      <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="smsi-popup-gmaps-btn">
        Buka di Google Maps
      </a>
    </div>
  `;
}

// Koordinat default Pekalongan agar peta selalu tampil langsung walau koordinat unit masih null
const DEFAULT_CENTER: [number, number] = [-6.8898, 109.6746];
const DEFAULT_ZOOM = 13;

export const FleetLiveGpsMap: React.FC<FleetLiveGpsMapProps> = ({
  armada,
  onSelectUnit,
}) => {
  const [liveMap, setLiveMap] = useState<Map<string, Partial<Armada>>>(() => new Map());
  const [filter, setFilter] = useState<GpsFilter>('SEMUA');
  const [selectedId, setSelectedId] = useState<string>('');
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [useOsmFallback, setUseOsmFallback] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const fittedOnceRef = useRef(false);
  const onSelectUnitRef = useRef(onSelectUnit);
  onSelectUnitRef.current = onSelectUnit;

  // Dengarkan perubahan koordinat real-time dari Supabase (public.armada & backup doc:armada_meta)
  useEffect(() => {
    const sb = supabase;
    if (!sb) return;

    const mergePatches = (rows: Array<Record<string, unknown>>) => {
      setLiveMap((prev) => {
        const next = new Map(prev);
        for (const row of rows) {
          const rowId = String(row.id || '');
          const rowKode = String(row.kode_unit || row.code_unit || '');
          if (!rowId && !rowKode) continue;

          const latRaw =
            row.lat !== null && row.lat !== undefined && row.lat !== ''
              ? Number(row.lat)
              : null;
          const lngRaw =
            row.lng !== null && row.lng !== undefined && row.lng !== ''
              ? Number(row.lng)
              : null;
          const speedRaw =
            row.kecepatan_kmh !== null &&
            row.kecepatan_kmh !== undefined &&
            row.kecepatan_kmh !== ''
              ? Number(row.kecepatan_kmh)
              : null;

          const patch: Partial<Armada> = {
            ...(rowId ? { id: rowId } : {}),
            ...(rowKode ? { kode_unit: rowKode } : {}),
            ...(row.driver_aktif ? { driver_aktif: String(row.driver_aktif) } : {}),
            ...(row.plat_nomor ? { plat_nomor: String(row.plat_nomor) } : {}),
            ...(row.nama_unit || row.nama_kendaraan
              ? { nama_unit: String(row.nama_unit || row.nama_kendaraan) }
              : {}),
            lat: latRaw !== null && Number.isFinite(latRaw) ? latRaw : null,
            lng: lngRaw !== null && Number.isFinite(lngRaw) ? lngRaw : null,
            kecepatan_kmh:
              speedRaw !== null && Number.isFinite(speedRaw) ? speedRaw : null,
            status_gps: normalizeGpsStatus(row.status_gps),
            last_gps_update: row.last_gps_update ? String(row.last_gps_update) : null,
          };

          if (rowKode) next.set(rowKode, patch);
          if (rowId) next.set(rowId, patch);
        }
        return next;
      });
    };

    const channel = sb
      .channel('fleet-live-gps-armada')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'armada' },
        (payload) => {
          const row = (payload.new || {}) as Record<string, unknown>;
          mergePatches([row]);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rbac_settings', filter: 'id=eq.doc:armada_meta' },
        (payload) => {
          const row = (payload.new || {}) as { permissions?: unknown };
          const raw =
            typeof row.permissions === 'string'
              ? (() => {
                  try {
                    return JSON.parse(row.permissions) as unknown;
                  } catch {
                    return null;
                  }
                })()
              : row.permissions;
          if (Array.isArray(raw)) {
            mergePatches(raw as Array<Record<string, unknown>>);
          }
        }
      )
      .subscribe((status) => {
        setRealtimeActive(status === 'SUBSCRIBED');
      });

    return () => {
      void sb.removeChannel(channel);
    };
  }, []);

  // Gabungkan data props armada dengan patch real-time Supabase
  const mergedArmada = useMemo(() => {
    return armada.map((unit) => {
      const livePatch = liveMap.get(unit.kode_unit) || liveMap.get(unit.id);
      if (!livePatch) return unit;
      const baseTs = unit.last_gps_update ? Date.parse(unit.last_gps_update) || 0 : 0;
      const patchTs = livePatch.last_gps_update
        ? Date.parse(livePatch.last_gps_update) || 0
        : 0;
      if (patchTs >= baseTs) {
        return {
          ...unit,
          driver_aktif: livePatch.driver_aktif || unit.driver_aktif,
          lat: livePatch.lat ?? unit.lat ?? null,
          lng: livePatch.lng ?? unit.lng ?? null,
          kecepatan_kmh: livePatch.kecepatan_kmh ?? unit.kecepatan_kmh ?? null,
          status_gps: livePatch.status_gps || unit.status_gps,
          last_gps_update: livePatch.last_gps_update || unit.last_gps_update || null,
        };
      }
      return unit;
    });
  }, [armada, liveMap]);

  const trackedUnits = useMemo(
    () => mergedArmada.filter(hasValidCoords),
    [mergedArmada]
  );

  const visibleTrackedUnits = useMemo(() => {
    if (filter === 'PERJALANAN') {
      return trackedUnits.filter((u) => u.status_gps === 'Dalam Perjalanan');
    }
    if (filter === 'TIBA_STANDBY') {
      return trackedUnits.filter((u) => u.status_gps !== 'Dalam Perjalanan');
    }
    return trackedUnits;
  }, [trackedUnits, filter]);

  const movingCount = useMemo(
    () => trackedUnits.filter((u) => u.status_gps === 'Dalam Perjalanan').length,
    [trackedUnits]
  );
  const standbyCount = trackedUnits.length - movingCount;

  const selectedUnit = useMemo(
    () =>
      trackedUnits.find((u) => u.id === selectedId) ||
      visibleTrackedUnits[0] ||
      trackedUnits[0] ||
      null,
    [trackedUnits, visibleTrackedUnits, selectedId]
  );

  // Inisialisasi Leaflet Map sekali dengan tinggi kontainer terkunci & invalidateSize otomatis
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
    });

    let tileErrors = 0;
    const cartoLayer = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19,
      }
    );

    cartoLayer.on('tileerror', () => {
      tileErrors += 1;
      if (tileErrors >= 4 && tileLayerRef.current === cartoLayer) {
        map.removeLayer(cartoLayer);
        const osmFallback = L.tileLayer(
          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
          }
        ).addTo(map);
        tileLayerRef.current = osmFallback;
        setUseOsmFallback(true);
      }
    });

    cartoLayer.addTo(map);
    tileLayerRef.current = cartoLayer;
    mapRef.current = map;

    const refreshSize = () => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ pan: false });
      }
    };

    const rafId = window.requestAnimationFrame(refreshSize);
    const t1 = window.setTimeout(refreshSize, 100);
    const t2 = window.setTimeout(refreshSize, 350);
    const t3 = window.setTimeout(refreshSize, 850);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        refreshSize();
      });
      observer.observe(container);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      observer?.disconnect();
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Sinkronisasi marker armada + popup interaktif secara real-time tanpa reload peta
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    map.invalidateSize({ pan: false });

    const activeIds = new Set<string>();

    for (const unit of visibleTrackedUnits) {
      activeIds.add(unit.id);
      const isMoving = unit.status_gps === 'Dalam Perjalanan';
      const isArrived = unit.status_gps === 'Tiba di Lokasi';
      const isSelected = selectedUnit?.id === unit.id;

      const pinClass = [
        'smsi-gps-pin',
        isMoving ? 'is-moving' : isArrived ? 'is-arrived' : 'is-standby',
        isSelected ? 'is-selected' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const iconHtml = `<div class="${pinClass}">${
        isMoving ? '<span class="smsi-gps-pulse"></span>' : ''
      }<span class="smsi-gps-dot"></span><span>${escapeHtml(unit.kode_unit)}</span></div>`;

      const icon = L.divIcon({
        className: 'smsi-gps-marker',
        html: iconHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const popupHtml = buildMarkerPopupHtml(unit);

      const existing = markersRef.current.get(unit.id);
      if (existing) {
        existing.setLatLng([unit.lat, unit.lng]);
        existing.setIcon(icon);
        existing.setZIndexOffset(isSelected ? 1000 : isMoving ? 500 : 100);
        const popup = existing.getPopup();
        if (popup) {
          popup.setContent(popupHtml);
        } else {
          existing.bindPopup(popupHtml, { maxWidth: 280 });
        }
      } else {
        const marker = L.marker([unit.lat, unit.lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : isMoving ? 500 : 100,
        })
          .bindPopup(popupHtml, { maxWidth: 280 })
          .addTo(map);
        marker.on('click', () => {
          setSelectedId(unit.id);
          onSelectUnitRef.current?.(unit.id);
          map.flyTo([unit.lat, unit.lng], Math.max(map.getZoom(), 14), {
            duration: 0.55,
          });
          marker.openPopup();
        });
        markersRef.current.set(unit.id, marker);
      }
    }

    // Hapus marker yang keluar dari filter aktif
    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Auto-fit sekali saat koordinat pertama masuk; jika masih kosong tetap di Pekalongan
    if (!fittedOnceRef.current && visibleTrackedUnits.length > 0) {
      fittedOnceRef.current = true;
      if (visibleTrackedUnits.length === 1) {
        const u = visibleTrackedUnits[0];
        map.setView([u.lat, u.lng], 14);
      } else {
        const bounds = L.latLngBounds(
          visibleTrackedUnits.map((u) => [u.lat, u.lng] as [number, number])
        );
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
      }
    }
  }, [visibleTrackedUnits, selectedUnit?.id]);

  const handleFocusUnit = (unit: Armada & { lat: number; lng: number }) => {
    setSelectedId(unit.id);
    onSelectUnit?.(unit.id);
    const map = mapRef.current;
    if (map) {
      map.flyTo([unit.lat, unit.lng], 15, { duration: 0.65 });
      const marker = markersRef.current.get(unit.id);
      if (marker) {
        marker.openPopup();
      }
    }
  };

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    map.invalidateSize({ pan: false });
    if (visibleTrackedUnits.length === 0) {
      map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.5 });
      return;
    }
    if (visibleTrackedUnits.length === 1) {
      const u = visibleTrackedUnits[0];
      map.flyTo([u.lat, u.lng], 14, { duration: 0.5 });
      markersRef.current.get(u.id)?.openPopup();
      return;
    }
    const bounds = L.latLngBounds(
      visibleTrackedUnits.map((u) => [u.lat, u.lng] as [number, number])
    );
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
  };

  return (
    <div className="dark-metallic-card p-4 sm:p-5 space-y-4">
      {/* Header Peta Live GPS */}
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
            <Radio
              className={`w-5 h-5 text-emerald-300 ${movingCount > 0 ? 'animate-pulse' : ''}`}
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                Live GPS Tracking Armada Real-Time
              </p>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${
                  realtimeActive
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                    : 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                }`}
              >
                {realtimeActive ? 'Sinkron Real-Time' : 'Siap Pantau'}
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#F8FAFC]">
              Peta Pemantauan Pergerakan Unit Lapangan
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              Pin lokasi armada bergerak otomatis dari pemancar HP Driver · Pusat awal Pekalongan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'SEMUA', label: `Semua (${trackedUnits.length})` },
              { id: 'PERJALANAN', label: `Jalan (${movingCount})` },
              { id: 'TIBA_STANDBY', label: `Tiba/Standby (${standbyCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold cursor-pointer ${
                filter === tab.id ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleFitAll}
            className="min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold btn-neu text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Tampilkan Semua</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Cepat 1 Kolom Mobile */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Armada Terdeteksi GPS
            </p>
            <p className="text-2xl font-extrabold dark-metallic-number font-mono-num">
              {trackedUnits.length}
            </p>
          </div>
          <MapPin className="w-5 h-5 text-sky-400 shrink-0" />
        </div>
        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Dalam Perjalanan
            </p>
            <p className="text-2xl font-extrabold dark-metallic-number font-mono-num">
              {movingCount}
            </p>
          </div>
          <Navigation className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>
        <div className="p-3 rounded-2xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Tiba / Standby
            </p>
            <p className="text-2xl font-extrabold dark-metallic-number font-mono-num">
              {standbyCount}
            </p>
          </div>
          <Truck className="w-5 h-5 text-amber-300 shrink-0" />
        </div>
      </div>

      {/* Peta Leaflet Gelap + Kartu Info Kendaraan Terpilih */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          className="lg:col-span-2 border border-slate-400/25 bg-[#07080B]"
          style={{
            height: '380px',
            width: '100%',
            zIndex: 1,
            borderRadius: '24px',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            ref={mapContainerRef}
            className={`smsi-leaflet-map ${useOsmFallback ? 'is-osm-fallback' : ''}`}
            style={{ height: '380px', width: '100%', zIndex: 1 }}
          />
          {trackedUnits.length === 0 && (
            <div
              className="pointer-events-none absolute top-3 right-3 z-[450] px-3 py-1.5 rounded-full bg-black/80 border border-slate-400/35 text-[10px] font-bold text-[#CBD5E1] flex items-center gap-1.5"
            >
              <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
              <span>Pekalongan · Menunggu sinyal Live GPS Driver</span>
            </div>
          )}
        </div>

        {/* Kartu Info Ringkas Pin Terpilih */}
        <div className="dark-metallic-card p-4 flex flex-col justify-between gap-4">
          {selectedUnit ? (
            <>
              <div className="relative z-10 space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-400/20">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400 font-mono-num">
                      {selectedUnit.kode_unit}
                    </p>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#F8FAFC] leading-snug">
                      {selectedUnit.nama_unit}
                    </h4>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold shrink-0 ${
                      selectedUnit.status_gps === 'Dalam Perjalanan'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                        : selectedUnit.status_gps === 'Tiba di Lokasi'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-400/45'
                          : 'bg-sky-500/15 text-sky-300 border-sky-400/40'
                    }`}
                  >
                    {selectedUnit.status_gps || 'Standby'}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-sky-400" />
                      Plat Nomor
                    </span>
                    <span className="font-extrabold font-mono-num text-[#F8FAFC]">
                      {selectedUnit.plat_nomor || '-'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Nama Driver
                    </span>
                    <span className="font-extrabold text-[#F8FAFC] text-right">
                      {selectedUnit.driver_aktif || selectedUnit.pemegang || '-'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-amber-300" />
                      Kecepatan
                    </span>
                    <span className="text-lg font-extrabold dark-metallic-number font-mono-num">
                      {Number(selectedUnit.kecepatan_kmh ?? 0).toFixed(1)} km/j
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-300" />
                      Update Terakhir
                    </span>
                    <span className="font-bold font-mono-num text-[#CBD5E1] text-right">
                      {formatWaktuUpdate(selectedUnit.last_gps_update)}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/45 border border-slate-400/20 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#94A3B8]">Koordinat</span>
                    <span className="text-[11px] font-mono-num font-bold text-sky-300">
                      {selectedUnit.lat.toFixed(5)}, {selectedUnit.lng.toFixed(5)}
                    </span>
                  </div>
                </div>
              </div>

              <a
                href={`https://www.google.com/maps?q=${selectedUnit.lat},${selectedUnit.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="relative z-10 btn-silver-neu-3d min-h-[42px] px-4 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 w-full"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Buka di Google Maps</span>
              </a>
            </>
          ) : (
            <div className="relative z-10 h-full flex flex-col items-center justify-center text-center gap-2 py-8">
              <Truck className="w-8 h-8 text-sky-400" />
              <p className="text-xs font-extrabold text-[#F8FAFC]">
                Pusat Peta: Pekalongan
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Pin armada akan muncul &amp; bergerak otomatis setelah Driver menekan tombol{' '}
                <span className="text-[#F8FAFC] font-bold">
                  &ldquo;Mulai Berangkat (Aktifkan Live GPS)&rdquo;
                </span>
                .
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Pil Fokus Cepat Unit yang Sedang Memancarkan GPS */}
      {visibleTrackedUnits.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-400/15">
          <span className="text-[11px] font-bold text-[#94A3B8]">Fokus Cepat:</span>
          {visibleTrackedUnits.map((u) => {
            const active = selectedUnit?.id === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => handleFocusUnit(u)}
                className={`min-h-[32px] px-3 py-1 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  active ? 'btn-silver-neu-3d' : 'btn-neu text-[#CBD5E1]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    u.status_gps === 'Dalam Perjalanan'
                      ? 'bg-emerald-400'
                      : u.status_gps === 'Tiba di Lokasi'
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
                  }`}
                />
                <span>
                  {u.kode_unit} · {u.plat_nomor}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
