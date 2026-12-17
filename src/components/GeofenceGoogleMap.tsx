/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapView,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Crosshair, Loader2, MapPin, Navigation } from 'lucide-react';

export interface GeofenceGoogleMapProps {
  officeLat: number;
  officeLng: number;
  officeName: string;
  radiusMeter: number;
  editable?: boolean;
  onOfficeCoordsChange?: (lat: number, lng: number) => void;
  employeeCoords?: { lat: number; lng: number; accuracy?: number } | null;
  employeeLabel?: string;
  distanceMeter?: number | null;
  isWithinGeofence?: boolean;
  heightClassName?: string;
}

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

interface CircleOverlayProps {
  lat: number;
  lng: number;
  radius: number;
  strokeColor: string;
  fillColor: string;
}

const GeofenceCircleOverlay: React.FC<CircleOverlayProps> = ({
  lat,
  lng,
  radius,
  strokeColor,
  fillColor,
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;

    if (!circleRef.current) {
      circleRef.current = new mapsLib.Circle({
        map,
        center: { lat, lng },
        radius: Math.max(10, radius),
        strokeColor,
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor,
        fillOpacity: 0.18,
        clickable: false,
      });
    } else {
      circleRef.current.setMap(map);
      circleRef.current.setCenter({ lat, lng });
      circleRef.current.setRadius(Math.max(10, radius));
      circleRef.current.setOptions({
        strokeColor,
        fillColor,
      });
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
      }
    };
  }, [map, mapsLib, lat, lng, radius, strokeColor, fillColor]);

  return null;
};

interface CameraControllerProps {
  officeLat: number;
  officeLng: number;
  employeeLat: number | null;
  employeeLng: number | null;
  recenterSignal: number;
}

const CameraController: React.FC<CameraControllerProps> = ({
  officeLat,
  officeLng,
  employeeLat,
  employeeLng,
  recenterSignal,
}) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const lastCoordsKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const key = `${officeLat.toFixed(6)},${officeLng.toFixed(6)}|${recenterSignal}`;
    if (lastCoordsKeyRef.current === key) return;
    lastCoordsKeyRef.current = key;

    if (
      employeeLat !== null &&
      employeeLng !== null &&
      coreLib &&
      Math.abs(employeeLat - officeLat) < 0.5 &&
      Math.abs(employeeLng - officeLng) < 0.5
    ) {
      const bounds = new coreLib.LatLngBounds(
        { lat: officeLat, lng: officeLng },
        { lat: officeLat, lng: officeLng }
      );
      bounds.extend({ lat: employeeLat, lng: employeeLng });
      map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
      window.setTimeout(() => {
        const z = map.getZoom();
        if (z && z > 17) map.setZoom(17);
      }, 120);
    } else {
      map.panTo({ lat: officeLat, lng: officeLng });
    }
  }, [map, coreLib, officeLat, officeLng, employeeLat, employeeLng, recenterSignal]);

  return null;
};

const MapStatusOverlay: React.FC = () => {
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="absolute inset-0 z-20 bg-[#ECEFF4]/95 dark:bg-[#12040A]/95 flex flex-col items-center justify-center p-5 text-center gap-2">
        <AlertTriangle className="w-7 h-7 text-[#8B0000] dark:text-rose-400" />
        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
          Google Maps gagal dimuat atau kuota API sedang terbatasi.
        </p>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 max-w-md">
          Validasi jarak Haversine tetap berjalan normal menggunakan koordinat GPS perangkat.
        </p>
      </div>
    );
  }

  if (status === APILoadingStatus.LOADING) {
    return (
      <div className="absolute inset-0 z-10 bg-[#ECEFF4]/80 dark:bg-[#12040A]/80 flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 pointer-events-none">
        <Loader2 className="w-4 h-4 animate-spin text-[#8B0000] dark:text-rose-400" />
        <span>Memuat peta interaktif Google Maps...</span>
      </div>
    );
  }

  return null;
};

interface InnerMapContentProps extends GeofenceGoogleMapProps {
  recenterSignal: number;
}

const InnerMapContent: React.FC<InnerMapContentProps> = ({
  officeLat,
  officeLng,
  officeName,
  radiusMeter,
  editable = false,
  onOfficeCoordsChange,
  employeeCoords,
  employeeLabel = 'Posisi Anda Saat Ini',
  distanceMeter,
  isWithinGeofence,
  recenterSignal,
}) => {
  const [officeMarkerRef, officeMarker] = useAdvancedMarkerRef();
  const [employeeMarkerRef, employeeMarker] = useAdvancedMarkerRef();
  const [openWindow, setOpenWindow] = useState<'office' | 'employee' | null>(null);

  const handleCloseWindow = useCallback(() => setOpenWindow(null), []);

  const validOfficeLat = Number.isFinite(officeLat) ? officeLat : -6.178306;
  const validOfficeLng = Number.isFinite(officeLng) ? officeLng : 106.631889;
  const validRadius = Number.isFinite(radiusMeter) && radiusMeter >= 10 ? radiusMeter : 150;

  const circleColor =
    employeeCoords && isWithinGeofence !== undefined
      ? isWithinGeofence
        ? '#047857'
        : '#B91C1C'
      : '#8B0000';

  return (
    <>
      <GoogleMapView
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: validOfficeLat, lng: validOfficeLng }}
        defaultZoom={16}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={true}
        fullscreenControl={true}
        internalUsageAttributionIds={ATTRIBUTION_IDS}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          if (!editable || !onOfficeCoordsChange || !ev.detail.latLng) return;
          onOfficeCoordsChange(
            Number(ev.detail.latLng.lat.toFixed(6)),
            Number(ev.detail.latLng.lng.toFixed(6))
          );
        }}
      >
        <GeofenceCircleOverlay
          lat={validOfficeLat}
          lng={validOfficeLng}
          radius={validRadius}
          strokeColor={circleColor}
          fillColor={circleColor}
        />

        <CameraController
          officeLat={validOfficeLat}
          officeLng={validOfficeLng}
          employeeLat={employeeCoords ? employeeCoords.lat : null}
          employeeLng={employeeCoords ? employeeCoords.lng : null}
          recenterSignal={recenterSignal}
        />

        <AdvancedMarker
          ref={officeMarkerRef}
          position={{ lat: validOfficeLat, lng: validOfficeLng }}
          title={officeName}
          draggable={editable}
          onClick={() => setOpenWindow('office')}
          onDragEnd={(ev) => {
            if (!editable || !onOfficeCoordsChange || !ev.latLng) return;
            onOfficeCoordsChange(
              Number(ev.latLng.lat().toFixed(6)),
              Number(ev.latLng.lng().toFixed(6))
            );
          }}
        >
          <Pin background="#8B0000" borderColor="#5C0000" glyphColor="#FFFFFF" scale={1.15} />
        </AdvancedMarker>

        {openWindow === 'office' && officeMarker && (
          <InfoWindow anchor={officeMarker} maxWidth={240} onCloseClick={handleCloseWindow}>
            <div className="text-xs text-slate-800 space-y-1 p-0.5">
              <p className="font-bold text-[#8B0000]">{officeName || 'Titik Lokasi Kantor'}</p>
              <p className="font-mono text-[11px] text-slate-600">
                {validOfficeLat.toFixed(6)}, {validOfficeLng.toFixed(6)}
              </p>
              <p className="text-[11px] text-slate-600">
                Radius Geofence: <span className="font-bold">{validRadius} meter</span>
              </p>
              {editable && (
                <p className="text-[10px] text-slate-500">
                  Geser pin atau klik peta untuk mengubah titik koordinat.
                </p>
              )}
            </div>
          </InfoWindow>
        )}

        {employeeCoords && (
          <AdvancedMarker
            ref={employeeMarkerRef}
            position={{ lat: employeeCoords.lat, lng: employeeCoords.lng }}
            title={employeeLabel}
            onClick={() => setOpenWindow('employee')}
          >
            <div className="relative flex items-center justify-center">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center border-2 border-white shadow-md ${
                  isWithinGeofence ? 'bg-emerald-600' : 'bg-amber-600'
                } text-white`}
              >
                <Navigation className="w-4 h-4" />
              </span>
            </div>
          </AdvancedMarker>
        )}

        {openWindow === 'employee' && employeeMarker && employeeCoords && (
          <InfoWindow anchor={employeeMarker} maxWidth={240} onCloseClick={handleCloseWindow}>
            <div className="text-xs text-slate-800 space-y-1 p-0.5">
              <p className="font-bold text-slate-900">{employeeLabel}</p>
              <p className="font-mono text-[11px] text-slate-600">
                {employeeCoords.lat.toFixed(6)}, {employeeCoords.lng.toFixed(6)}
              </p>
              {distanceMeter !== null && distanceMeter !== undefined && (
                <p
                  className={`text-[11px] font-bold ${
                    isWithinGeofence ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  Jarak ke kantor: {distanceMeter.toLocaleString('id-ID')} meter
                </p>
              )}
            </div>
          </InfoWindow>
        )}
      </GoogleMapView>

      <MapStatusOverlay />
    </>
  );
};

export const GeofenceGoogleMap: React.FC<GeofenceGoogleMapProps> = (props) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const [recenterSignal, setRecenterSignal] = useState(0);

  const {
    officeLat,
    officeLng,
    officeName,
    radiusMeter,
    editable = false,
    employeeCoords,
    isWithinGeofence,
    heightClassName = 'h-[320px] sm:h-[360px]',
  } = props;

  if (!apiKey) {
    return (
      <div className="neu-inset p-5 rounded-2xl space-y-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2 font-bold text-[#8B0000] dark:text-rose-400">
          <MapPin className="w-4 h-4 shrink-0" />
          <span>Peta Google Maps Siap Diaktifkan</span>
        </div>
        <p>
          Tambahkan <code className="font-mono font-bold">VITE_GOOGLE_MAPS_API_KEY</code> pada Applet
          Secrets untuk menampilkan peta interaktif titik geofencing{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-100">{officeName}</span> (
          <span className="font-mono-num">
            {officeLat.toFixed(6)}, {officeLng.toFixed(6)}
          </span>
          , radius {radiusMeter}m).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#8B0000] dark:bg-[#C50337] inline-block" />
            <span>Titik Kantor &amp; Radius ({radiusMeter}m)</span>
          </span>
          {employeeCoords && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block ${
                  isWithinGeofence ? 'bg-emerald-600' : 'bg-amber-600'
                }`}
              />
              <span>Posisi GPS Anda</span>
            </span>
          )}
          {editable && (
            <span className="text-slate-500 dark:text-slate-400 font-normal">
              Klik peta atau geser pin merah untuk memindahkan titik geofence
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRecenterSignal((s) => s + 1)}
          className="btn-neu px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5 text-[#8B0000] dark:text-rose-400" />
          <span>Pusatkan Peta</span>
        </button>
      </div>

      <div
        className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-slate-300/80 dark:border-rose-900/50 shadow-md bg-[#ECEFF4] dark:bg-[#12040A]`}
      >
        <APIProvider apiKey={apiKey} libraries={['marker']} language="id" region="ID">
          <InnerMapContent {...props} recenterSignal={recenterSignal} />
        </APIProvider>
      </div>
    </div>
  );
};
