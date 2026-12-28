import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Clock,
  Crosshair,
  ExternalLink,
  Gauge,
  Layers,
  MapPin,
  Navigation,
  Radio,
  Truck,
  UserCheck,
  Warehouse,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Armada, GpsStatus } from '../types';

interface FleetLiveGpsMapProps {
  armada: Armada[];
  onSelectUnit?: (unitId: string) => void;
}

type GpsFilter = 'SEMUA' | 'PERJALANAN' | 'TIBA_STANDBY';
type MapLayerMode = 'street' | 'satellite';

// Minimal typing untuk Vanilla Leaflet.js yang dimuat langsung via CDN (window.L)
interface LeafletPopupLike {
  setContent: (html: string) => void;
}
interface LeafletMarkerLike {
  addTo: (map: LeafletMapLike) => LeafletMarkerLike;
  bindPopup: (html: string, opts?: Record<string, unknown>) => LeafletMarkerLike;
  setLatLng: (coords: [number, number]) => LeafletMarkerLike;
  setIcon: (icon: unknown) => LeafletMarkerLike;
  setZIndexOffset: (offset: number) => LeafletMarkerLike;
  getPopup: () => LeafletPopupLike | undefined;
  openPopup: () => LeafletMarkerLike;
  on: (event: string, handler: () => void) => LeafletMarkerLike;
  remove: () => void;
}
interface LeafletCircleLike {
  addTo: (map: LeafletMapLike) => LeafletCircleLike;
  remove: () => void;
}
interface LeafletTileLayerLike {
  addTo: (map: LeafletMapLike) => LeafletTileLayerLike;
  remove: () => void;
}
interface LeafletMapLike {
  setView: (coords: [number, number], zoom: number) => LeafletMapLike;
  flyTo: (coords: [number, number], zoom: number, opts?: Record<string, unknown>) => LeafletMapLike;
  fitBounds: (bounds: unknown, opts?: Record<string, unknown>) => LeafletMapLike;
  getZoom: () => number;
  invalidateSize: (opts?: boolean | { pan?: boolean }) => LeafletMapLike;
  hasLayer: (layer: unknown) => boolean;
  removeLayer: (layer: unknown) => LeafletMapLike;
  remove: () => void;
}
interface LeafletGlobal {
  map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMapLike;
  tileLayer: (url: string, opts?: Record<string, unknown>) => LeafletTileLayerLike;
  divIcon: (opts: Record<string, unknown>) => unknown;
  marker: (coords: [number, number], opts?: Record<string, unknown>) => LeafletMarkerLike;
  circle: (coords: [number, number], opts?: Record<string, unknown>) => LeafletCircleLike;
  latLngBounds: (points: Array<[number, number]>) => unknown;
}

function getLeaflet(): LeafletGlobal | undefined {
  return (window as unknown as { L?: LeafletGlobal }).L;
}

// Koordinat resmi PT Sentosa Makmur Sejahtera Indonesia (PT SMSI)
const SMSI_CENTER: [number, number] = [-6.90609, 109.67779];
const SMSI_DEFAULT_ZOOM = 17;

const KANTOR_PUSAT_COORDS: [number, number] = [-6.9059531583551035, 109.67793379200374];
const GUDANG_UTAMA_COORDS: [number, number] = [-6.906230084185168, 109.6776548422698];

const STREET_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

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

function buildSitePopupHtml(opts: {
  title: string;
  tag: string;
  accentColor: string;
  lat: number;
  lng: number;
  desc: string;
}): string {
  const gmapsUrl = `https://www.google.com/maps?q=${opts.lat},${opts.lng}`;
  return `
    <div style="font-size:11px;line-height:1.45;color:#f8fafc;">
      <div style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid rgba(148,163,184,0.22);">
        <div style="font-size:10px;font-weight:800;color:${opts.accentColor};letter-spacing:0.05em;text-transform:uppercase;">${escapeHtml(opts.tag)}</div>
        <div style="font-size:12px;font-weight:800;color:#f8fafc;">${escapeHtml(opts.title)}</div>
      </div>
      <div style="display:grid;gap:3px;font-size:11px;">
        <div style="color:#cbd5e1;">${escapeHtml(opts.desc)}</div>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:2px;">
          <span style="color:#94a3b8;">Radius Geofence</span>
          <strong style="color:#6ee7b7;">100 meter</strong>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;">
          <span style="color:#94a3b8;">Koordinat</span>
          <strong style="color:#e2e8f0;">${opts.lat.toFixed(6)}, ${opts.lng.toFixed(6)}</strong>
        </div>
      </div>
      <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="smsi-popup-gmaps-btn">
        Buka di Google Maps
      </a>
    </div>
  `;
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
  const gmapsUrl = `https://www.google.com/maps?q=${unit.lat},${unit.lng}`;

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

export const FleetLiveGpsMap: React.FC<FleetLiveGpsMapProps> = ({
  armada,
  onSelectUnit,
}) => {
  const [liveMap, setLiveMap] = useState<Map<string, Partial<Armada>>>(() => new Map());
  const [filter, setFilter] = useState<GpsFilter>('SEMUA');
  const [selectedId, setSelectedId] = useState<string>('');
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [layerMode, setLayerMode] = useState<MapLayerMode>('street');
  const [mapReady, setMapReady] = useState(false);
  const [cdnError, setCdnError] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMapLike | null>(null);
  const streetLayerRef = useRef<LeafletTileLayerLike | null>(null);
  const satelliteLayerRef = useRef<LeafletTileLayerLike | null>(null);
  const hqMarkerRef = useRef<LeafletMarkerLike | null>(null);
  const warehouseMarkerRef = useRef<LeafletMarkerLike | null>(null);
  const markersRef = useRef<Map<string, LeafletMarkerLike>>(new Map());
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

  // Inisialisasi Vanilla Leaflet.js (window.L) + Layer Jalan & Satelit + Pin Kantor Pusat & Gudang Utama + ResizeObserver
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    let observer: ResizeObserver | null = null;
    let pollTimer: number | null = null;
    let rafId: number | null = null;
    let t1: number | null = null;
    let t2: number | null = null;
    let t3: number | null = null;
    let disposed = false;

    const refreshSize = () => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ pan: false });
      }
    };

    const handleOrientation = () => {
      window.setTimeout(refreshSize, 250);
    };

    const initMap = (L: LeafletGlobal) => {
      if (disposed || mapRef.current) return;

      const map = L.map(container, {
        center: SMSI_CENTER,
        zoom: SMSI_DEFAULT_ZOOM,
        zoomControl: true,
        attributionControl: true,
      });

      const streetLayer = L.tileLayer(STREET_TILE_URL, {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      });
      const satelliteLayer = L.tileLayer(SATELLITE_TILE_URL, {
        attribution: 'Tiles &copy; Esri World Imagery',
        maxZoom: 19,
      });

      streetLayer.addTo(map);
      streetLayerRef.current = streetLayer;
      satelliteLayerRef.current = satelliteLayer;

      // Kantor Pusat PT SMSI (Pin Biru/Silver + lingkaran radius 100m)
      L.circle(KANTOR_PUSAT_COORDS, {
        radius: 100,
        color: '#38bdf8',
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
        weight: 2,
      }).addTo(map);

      const hqIcon = L.divIcon({
        className: 'smsi-gps-marker',
        html: `<div class="smsi-site-pin is-hq"><span class="smsi-site-dot"></span><span>Kantor Pusat PT SMSI</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      hqMarkerRef.current = L.marker(KANTOR_PUSAT_COORDS, {
        icon: hqIcon,
        zIndexOffset: 700,
      })
        .bindPopup(
          buildSitePopupHtml({
            tag: 'Kantor Pusat · Zona 100m',
            title: 'Kantor Pusat PT SMSI',
            accentColor: '#38bdf8',
            lat: KANTOR_PUSAT_COORDS[0],
            lng: KANTOR_PUSAT_COORDS[1],
            desc: 'Titik pusat absensi & operasional administrasi PT Sentosa Makmur Sejahtera Indonesia.',
          }),
          { maxWidth: 280 }
        )
        .addTo(map);

      // Gudang Utama PT SMSI (Pin Emas/Hijau + lingkaran radius 100m)
      L.circle(GUDANG_UTAMA_COORDS, {
        radius: 100,
        color: '#eab308',
        fillColor: '#10b981',
        fillOpacity: 0.14,
        weight: 2,
      }).addTo(map);

      const whIcon = L.divIcon({
        className: 'smsi-gps-marker',
        html: `<div class="smsi-site-pin is-warehouse"><span class="smsi-site-dot"></span><span>Gudang Utama PT SMSI</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      warehouseMarkerRef.current = L.marker(GUDANG_UTAMA_COORDS, {
        icon: whIcon,
        zIndexOffset: 650,
      })
        .bindPopup(
          buildSitePopupHtml({
            tag: 'Gudang Utama · Zona 100m',
            title: 'Gudang Utama PT SMSI',
            accentColor: '#facc15',
            lat: GUDANG_UTAMA_COORDS[0],
            lng: GUDANG_UTAMA_COORDS[1],
            desc: 'Lokasi penyimpanan material jaringan PLN, alat kerja lapangan & pool armada.',
          }),
          { maxWidth: 280 }
        )
        .addTo(map);

      map.setView(SMSI_CENTER, SMSI_DEFAULT_ZOOM);
      mapRef.current = map;
      setMapReady(true);
      setCdnError(false);

      rafId = window.requestAnimationFrame(refreshSize);
      t1 = window.setTimeout(() => map.invalidateSize(), 300);
      t2 = window.setTimeout(refreshSize, 750);
      t3 = window.setTimeout(refreshSize, 1400);

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          refreshSize();
        });
        observer.observe(container);
      }
      window.addEventListener('orientationchange', handleOrientation);
    };

    const existingL = getLeaflet();
    if (existingL) {
      initMap(existingL);
    } else {
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        attempts += 1;
        const loadedL = getLeaflet();
        if (loadedL) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
          pollTimer = null;
          initMap(loadedL);
        } else if (attempts >= 80) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
          pollTimer = null;
          if (!disposed) setCdnError(true);
        }
      }, 125);
    }

    return () => {
      disposed = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (t1 !== null) window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      if (t3 !== null) window.clearTimeout(t3);
      window.removeEventListener('orientationchange', handleOrientation);
      observer?.disconnect();
      markersRef.current.clear();
      hqMarkerRef.current = null;
      warehouseMarkerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      streetLayerRef.current = null;
      satelliteLayerRef.current = null;
    };
  }, []);

  // Beralih antara Mode Peta Jalan (OpenStreetMap) dan Mode Satelit (Esri World Imagery)
  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const satellite = satelliteLayerRef.current;
    if (!map || !street || !satellite) return;

    if (layerMode === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) satellite.addTo(map);
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) street.addTo(map);
    }
    window.setTimeout(() => map.invalidateSize(), 150);
  }, [layerMode, mapReady]);

  // Sinkronisasi marker armada real-time (public.armada) tanpa reload peta
  useEffect(() => {
    const L = getLeaflet();
    const map = mapRef.current;
    if (!L || !map || !mapReady) return;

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
          map.flyTo([unit.lat, unit.lng], Math.max(map.getZoom(), 16), {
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
  }, [visibleTrackedUnits, selectedUnit?.id, mapReady]);

  const handleFocusUnit = (unit: Armada & { lat: number; lng: number }) => {
    setSelectedId(unit.id);
    onSelectUnit?.(unit.id);
    const map = mapRef.current;
    if (map) {
      map.flyTo([unit.lat, unit.lng], 17, { duration: 0.65 });
      const marker = markersRef.current.get(unit.id);
      if (marker) {
        marker.openPopup();
      }
    }
  };

  const handleFocusSite = (target: 'hq' | 'warehouse') => {
    const map = mapRef.current;
    if (!map) return;
    map.invalidateSize({ pan: false });
    if (target === 'hq') {
      map.flyTo(KANTOR_PUSAT_COORDS, 18, { duration: 0.5 });
      hqMarkerRef.current?.openPopup();
    } else {
      map.flyTo(GUDANG_UTAMA_COORDS, 18, { duration: 0.5 });
      warehouseMarkerRef.current?.openPopup();
    }
  };

  const handleFitAll = () => {
    const L = getLeaflet();
    const map = mapRef.current;
    if (!L || !map) return;
    map.invalidateSize({ pan: false });
    const points: Array<[number, number]> = [
      KANTOR_PUSAT_COORDS,
      GUDANG_UTAMA_COORDS,
      ...visibleTrackedUnits.map((u) => [u.lat, u.lng] as [number, number]),
    ];
    if (visibleTrackedUnits.length === 0) {
      map.flyTo(SMSI_CENTER, SMSI_DEFAULT_ZOOM, { duration: 0.5 });
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 });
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
              Peta Pemantauan Kantor Pusat, Gudang &amp; Pergerakan Armada
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              Leaflet.js OpenStreetMap &amp; Satelit Esri gratis tanpa API key · Pusat PT SMSI (-6.90609, 109.67779).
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
            onClick={() => handleFocusSite('hq')}
            className="min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold btn-neu text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Kantor Pusat</span>
          </button>
          <button
            type="button"
            onClick={() => handleFocusSite('warehouse')}
            className="min-h-[34px] px-3 py-1.5 !rounded-full text-[11px] font-extrabold btn-neu text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Warehouse className="w-3.5 h-3.5" />
            <span>Gudang Utama</span>
          </button>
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

      {/* Peta Vanilla Leaflet.js + Tombol Toggle Satelit 3D + Kartu Info Kendaraan Terpilih */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          className="lg:col-span-2 relative border border-slate-400/25 bg-[#10141c]"
          style={{
            height: '420px',
            width: '100%',
            borderRadius: '24px',
            overflow: 'hidden',
            zIndex: 1,
          }}
        >
          <div
            ref={mapContainerRef}
            className="smsi-leaflet-map"
            style={{
              height: '420px',
              width: '100%',
              borderRadius: '24px',
              zIndex: 1,
            }}
          />

          {/* Tombol Putih 3D untuk beralih Mode Jalan <-> Mode Satelit */}
          <button
            type="button"
            onClick={() =>
              setLayerMode((prev) => (prev === 'street' ? 'satellite' : 'street'))
            }
            className="btn-silver-neu-3d absolute top-3 right-3 z-[500] min-h-[38px] px-3.5 py-2 !rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>{layerMode === 'street' ? 'Mode Satelit' : 'Mode Peta Jalan'}</span>
          </button>

          {!mapReady && !cdnError && (
            <div className="pointer-events-none absolute inset-0 z-[480] flex items-center justify-center bg-[#07080B]/80 text-xs font-bold text-[#CBD5E1]">
              Memuat peta Leaflet PT SMSI...
            </div>
          )}

          {cdnError && (
            <div className="absolute inset-0 z-[480] flex flex-col items-center justify-center gap-2 bg-[#07080B]/95 px-6 text-center text-xs text-rose-300">
              <p className="font-extrabold">Pustaka peta Leaflet CDN gagal dimuat.</p>
              <p className="text-[#94A3B8]">
                Periksa koneksi internet perangkat lalu muat ulang halaman.
              </p>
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
            <div className="relative z-10 h-full flex flex-col items-center justify-center text-center gap-2.5 py-6">
              <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <MapPin className="w-5 h-5 text-sky-400" />
              </div>
              <p className="text-xs font-extrabold text-[#F8FAFC]">
                Kantor Pusat &amp; Gudang Utama PT SMSI
              </p>
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Menampilkan radius geofence 100m Kantor Pusat (biru) dan Gudang Utama (emas/hijau). Pin armada akan muncul otomatis saat Driver mengaktifkan{' '}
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
