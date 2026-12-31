import type { Armada, CraneCondition, FleetCategory, NotifikasiSistem } from '../types';

export const OLI_MESIN_INTERVAL_DAYS = 90; // 3 bulan
export const OLI_MATIC_INTERVAL_DAYS = 180; // 6 bulan (Innova G / Innova B)
export const OLI_GARDAN_INTERVAL_DAYS = 180; // 6 bulan
export const BAN_INTERVAL_DAYS = 365; // 12 bulan
export const ALERT_THRESHOLD_DAYS = 7; // H-7

export function getArmadaUnitCode(unit: Pick<Armada, 'kode_unit' | 'code_unit'>): string {
  return String(unit.kode_unit || unit.code_unit || '').trim();
}

function normalizeUnitToken(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s_-]+/g, ' ');
}

export function isCraneUnitByCode(unit: Pick<Armada, 'kode_unit' | 'code_unit' | 'nama_unit' | 'punya_crane' | 'kategori_armada'>): boolean {
  const code = normalizeUnitToken(getArmadaUnitCode(unit));
  const nama = String(unit.nama_unit || '');
  if (unit.punya_crane) return true;
  if (/^(KB|KST|HST|NY)(\b|\s|\d)/.test(code)) return true;
  if (/^TRK(\b|\s|\d)/.test(code)) return true;
  if (unit.kategori_armada === 'Truk') return true;
  return /crane|aerial|bucket\s*lift|canter\s*fe71/i.test(nama);
}

export function isInnovaMaticUnit(unit: Pick<Armada, 'kode_unit' | 'code_unit' | 'nama_unit' | 'kategori_armada'>): boolean {
  const code = normalizeUnitToken(getArmadaUnitCode(unit));
  const nama = String(unit.nama_unit || '');
  if (/^INNOVA\s*[GB](\b|\d)/.test(code)) return true;
  if (/^INV\s*[GB]?(\b|\d)/.test(code)) return true;
  if (unit.kategori_armada === 'Innova B' || unit.kategori_armada === 'Innova G') return true;
  return /innova|venturer/i.test(nama);
}

export interface ComponentCountdown {
  label: string;
  intervalDays: number;
  lastReplacedDate: string;
  dueDate: string;
  dueDateFormatted: string;
  daysRemaining: number;
  monthsRemaining: string;
  status: 'normal' | 'warning' | 'critical' | 'overdue';
  summaryText: string;
}

export interface FleetUnitHealth {
  unit: Armada;
  oliMesin: ComponentCountdown;
  oliMatic: ComponentCountdown;
  oliGardan: ComponentCountdown;
  ban: ComponentCountdown;
  isInnovaMaticFormat: boolean;
  hasCrane: boolean;
  craneCondition: CraneCondition;
  hasH7Alert: boolean;
  hasCraneAlert: boolean;
  urgentReasons: string[];
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function addDaysToIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatIndonesianDate(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function calculateComponentCountdown(
  label: string,
  lastReplacedDate: string | undefined,
  intervalDays: number
): ComponentCountdown {
  const safeLast =
    lastReplacedDate && /^\d{4}-\d{2}-\d{2}/.test(lastReplacedDate)
      ? lastReplacedDate.slice(0, 10)
      : isoDateDaysAgo(Math.max(10, intervalDays - 45));

  const dueDate = addDaysToIso(safeLast, intervalDays);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const daysRemaining = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const dueDateFormatted = formatIndonesianDate(dueDate);
  const monthsRemaining = (Math.max(0, daysRemaining) / 30).toFixed(1);

  let status: ComponentCountdown['status'] = 'normal';
  if (daysRemaining < 0) status = 'overdue';
  else if (daysRemaining <= ALERT_THRESHOLD_DAYS) status = 'critical';
  else if (daysRemaining <= 21) status = 'warning';

  const summaryText =
    daysRemaining < 0
      ? `Lewat jadwal sejak ${dueDateFormatted} (Telat ${Math.abs(daysRemaining)} hari — segera ganti!)`
      : daysRemaining === 0
        ? `Ganti hari ini (${dueDateFormatted}) — Sisa 0 hari / 0.0 bulan lagi`
        : `Ganti pada tanggal ${dueDateFormatted} — Sisa ${daysRemaining} hari / ${monthsRemaining} bulan lagi`;

  return {
    label,
    intervalDays,
    lastReplacedDate: safeLast,
    dueDate,
    dueDateFormatted,
    daysRemaining,
    monthsRemaining,
    status,
    summaryText,
  };
}

export function createDefault12FleetUnits(): Armada[] {
  const now = new Date().toISOString();
  const specs: Array<{
    id: string;
    kode_unit: string;
    nama_unit: string;
    kategori_armada: FleetCategory;
    plat_nomor: string;
    pemegang: string;
    punya_crane: boolean;
    oliMesinAgo: number;
    oliGardanAgo: number;
    banAgo: number;
    kondisi_crane?: CraneCondition;
    catatan_driver?: string;
  }> = [
    // 3 Truk (termasuk Truk Crane)
    {
      id: 'fleet-trk-01',
      kode_unit: 'TRK-01',
      nama_unit: 'Truk Crane 1 (Hino Dutro Crane)',
      kategori_armada: 'Truk',
      plat_nomor: 'B 9201 SMS',
      pemegang: 'Dedi Kurniawan',
      punya_crane: true,
      oliMesinAgo: 85, // H-5 alert!
      oliGardanAgo: 120,
      banAgo: 260,
      kondisi_crane: 'Perlu Servis',
      catatan_driver: 'Hidrolik boom crane sedikit berbunyi saat beban puncak.',
    },
    {
      id: 'fleet-trk-02',
      kode_unit: 'TRK-02',
      nama_unit: 'Truk Angkut 2 (Mitsubishi Canter)',
      kategori_armada: 'Truk',
      plat_nomor: 'B 9202 SMS',
      pemegang: 'Agus Setiono',
      punya_crane: false,
      oliMesinAgo: 42,
      oliGardanAgo: 95,
      banAgo: 180,
    },
    {
      id: 'fleet-trk-03',
      kode_unit: 'TRK-03',
      nama_unit: 'Truk Crane 3 (Isuzu Elf Crane)',
      kategori_armada: 'Truk',
      plat_nomor: 'B 9203 SMS',
      pemegang: 'Wawan Prasetyo',
      punya_crane: true,
      oliMesinAgo: 30,
      oliGardanAgo: 175, // H-5 alert!
      banAgo: 210,
      kondisi_crane: 'Normal',
    },
    // 3 Pick Up (2 Mobil Pick Up + 1 Granmax)
    {
      id: 'fleet-pkp-01',
      kode_unit: 'PKP-01',
      nama_unit: 'Mobil Pick Up 1 (Suzuki Carry)',
      kategori_armada: 'Pick Up',
      plat_nomor: 'B 9301 SMS',
      pemegang: 'Rizal Mahendra',
      punya_crane: false,
      oliMesinAgo: 55,
      oliGardanAgo: 80,
      banAgo: 140,
    },
    {
      id: 'fleet-pkp-02',
      kode_unit: 'PKP-02',
      nama_unit: 'Mobil Pick Up 2 (Mitsubishi L300)',
      kategori_armada: 'Pick Up',
      plat_nomor: 'B 9302 SMS',
      pemegang: 'Taufik Hidayat',
      punya_crane: false,
      oliMesinAgo: 62,
      oliGardanAgo: 110,
      banAgo: 359, // H-6 alert ban!
    },
    {
      id: 'fleet-pkp-03',
      kode_unit: 'PKP-03',
      nama_unit: 'Granmax Pick Up (Daihatsu Granmax)',
      kategori_armada: 'Pick Up',
      plat_nomor: 'B 9303 SMS',
      pemegang: 'Fajar Nugroho',
      punya_crane: false,
      oliMesinAgo: 25,
      oliGardanAgo: 60,
      banAgo: 90,
    },
    // 3 LCGC (LCGC 1, LCGC 2, LCGC 3)
    {
      id: 'fleet-lcg-01',
      kode_unit: 'LCG-01',
      nama_unit: 'LCGC 1 (Toyota Agya)',
      kategori_armada: 'LCGC',
      plat_nomor: 'B 1401 SMS',
      pemegang: 'Tim Survey A',
      punya_crane: false,
      oliMesinAgo: 48,
      oliGardanAgo: 70,
      banAgo: 130,
    },
    {
      id: 'fleet-lcg-02',
      kode_unit: 'LCG-02',
      nama_unit: 'LCGC 2 (Daihatsu Ayla)',
      kategori_armada: 'LCGC',
      plat_nomor: 'B 1402 SMS',
      pemegang: 'Tim Survey B',
      punya_crane: false,
      oliMesinAgo: 33,
      oliGardanAgo: 88,
      banAgo: 195,
    },
    {
      id: 'fleet-lcg-03',
      kode_unit: 'LCG-03',
      nama_unit: 'LCGC 3 (Honda Brio Satya)',
      kategori_armada: 'LCGC',
      plat_nomor: 'B 1403 SMS',
      pemegang: 'Admin Lapangan',
      punya_crane: false,
      oliMesinAgo: 72,
      oliGardanAgo: 112,
      banAgo: 240,
    },
    // 1 Toyota Innova B
    {
      id: 'fleet-inv-b',
      kode_unit: 'INV-B1',
      nama_unit: 'Toyota Innova B',
      kategori_armada: 'Innova B',
      plat_nomor: 'B 2101 SMS',
      pemegang: 'Operasional Direksi',
      punya_crane: false,
      oliMesinAgo: 22,
      oliGardanAgo: 40,
      banAgo: 80,
    },
    // 1 Toyota Innova G
    {
      id: 'fleet-inv-g',
      kode_unit: 'INV-G1',
      nama_unit: 'Toyota Innova G',
      kategori_armada: 'Innova G',
      plat_nomor: 'B 2102 SMS',
      pemegang: 'Manager Teknik',
      punya_crane: false,
      oliMesinAgo: 50,
      oliGardanAgo: 100,
      banAgo: 150,
    },
    // 1 Toyota Yaris 1
    {
      id: 'fleet-yrs-01',
      kode_unit: 'YRS-01',
      nama_unit: 'Toyota Yaris 1',
      kategori_armada: 'Yaris',
      plat_nomor: 'B 2201 SMS',
      pemegang: 'Keuangan & Klien',
      punya_crane: false,
      oliMesinAgo: 19,
      oliGardanAgo: 55,
      banAgo: 105,
    },
  ];

  return specs.map((s) => ({
    id: s.id,
    kode_unit: s.kode_unit,
    nama_unit: s.nama_unit,
    jenis: 'Kendaraan Operasional',
    plat_nomor: s.plat_nomor,
    pemegang: s.pemegang,
    kondisi:
      s.kondisi_crane === 'Kritis'
        ? 'Dalam Perbaikan'
        : s.kondisi_crane === 'Perlu Servis' ||
            OLI_MESIN_INTERVAL_DAYS - s.oliMesinAgo <= 7 ||
            OLI_GARDAN_INTERVAL_DAYS - s.oliGardanAgo <= 7 ||
            BAN_INTERVAL_DAYS - s.banAgo <= 7
          ? 'Perlu Servis'
          : 'Baik',
    created_at: now,
    kategori_armada: s.kategori_armada,
    punya_crane: s.punya_crane,
    tgl_ganti_oli_mesin: isoDateDaysAgo(s.oliMesinAgo),
    tgl_ganti_oli_gardan: isoDateDaysAgo(s.oliGardanAgo),
    tgl_ganti_ban: isoDateDaysAgo(s.banAgo),
    kondisi_crane: s.kondisi_crane || 'Normal',
    catatan_driver: s.catatan_driver || '',
    driver_aktif: s.pemegang,
    updated_driver_at: now,
  }));
}

export function evaluateFleetHealth(units: Armada[]): FleetUnitHealth[] {
  return units.map((unit) => {
    const oliMesin = calculateComponentCountdown(
      'Oli Mesin',
      unit.tgl_ganti_oli_mesin,
      OLI_MESIN_INTERVAL_DAYS
    );
    const oliMatic = calculateComponentCountdown(
      'Oli Matic',
      unit.tgl_ganti_oli_matic || unit.tgl_ganti_oli_gardan,
      OLI_MATIC_INTERVAL_DAYS
    );
    const oliGardan = calculateComponentCountdown(
      'Oli Gardan',
      unit.tgl_ganti_oli_gardan,
      OLI_GARDAN_INTERVAL_DAYS
    );
    const ban = calculateComponentCountdown('Ban', unit.tgl_ganti_ban, BAN_INTERVAL_DAYS);

    const isInnovaMaticFormat = isInnovaMaticUnit(unit);
    const hasCrane = isCraneUnitByCode(unit);
    const craneCondition: CraneCondition = unit.kondisi_crane || 'Normal';
    const hasCraneAlert = hasCrane && (craneCondition === 'Perlu Servis' || craneCondition === 'Kritis');

    const urgentReasons: string[] = [];
    if (oliMesin.daysRemaining <= ALERT_THRESHOLD_DAYS) {
      urgentReasons.push(
        oliMesin.daysRemaining < 0
          ? `Oli Mesin terlambat ${Math.abs(oliMesin.daysRemaining)} hari`
          : `Oli Mesin H-${oliMesin.daysRemaining} (${oliMesin.dueDateFormatted})`
      );
    }
    if (isInnovaMaticFormat && oliMatic.daysRemaining <= ALERT_THRESHOLD_DAYS) {
      urgentReasons.push(
        oliMatic.daysRemaining < 0
          ? `Oli Transmisi Matic terlambat ${Math.abs(oliMatic.daysRemaining)} hari`
          : `Oli Transmisi Matic H-${oliMatic.daysRemaining} (${oliMatic.dueDateFormatted})`
      );
    }
    if (oliGardan.daysRemaining <= ALERT_THRESHOLD_DAYS) {
      urgentReasons.push(
        oliGardan.daysRemaining < 0
          ? `Oli Gardan terlambat ${Math.abs(oliGardan.daysRemaining)} hari`
          : `Oli Gardan H-${oliGardan.daysRemaining} (${oliGardan.dueDateFormatted})`
      );
    }
    if (ban.daysRemaining <= ALERT_THRESHOLD_DAYS) {
      urgentReasons.push(
        ban.daysRemaining < 0
          ? `Ban terlambat ${Math.abs(ban.daysRemaining)} hari`
          : `Ban H-${ban.daysRemaining} (${ban.dueDateFormatted})`
      );
    }
    if (hasCraneAlert) {
      urgentReasons.push(`Kondisi Crane: ${craneCondition}`);
    }

    return {
      unit,
      oliMesin,
      oliMatic,
      oliGardan,
      ban,
      isInnovaMaticFormat,
      hasCrane,
      craneCondition,
      hasH7Alert:
        oliMesin.daysRemaining <= ALERT_THRESHOLD_DAYS ||
        (isInnovaMaticFormat && oliMatic.daysRemaining <= ALERT_THRESHOLD_DAYS) ||
        oliGardan.daysRemaining <= ALERT_THRESHOLD_DAYS ||
        ban.daysRemaining <= ALERT_THRESHOLD_DAYS,
      hasCraneAlert,
      urgentReasons,
    };
  });
}

export function buildFleetAlerts(units: Armada[]): NotifikasiSistem[] {
  const healthList = evaluateFleetHealth(units);
  const alerts: NotifikasiSistem[] = [];
  const now = new Date().toISOString();

  for (const h of healthList) {
    if (!h.hasH7Alert && !h.hasCraneAlert) continue;

    const isCritical =
      h.craneCondition === 'Kritis' ||
      h.oliMesin.daysRemaining < 0 ||
      h.oliGardan.daysRemaining < 0 ||
      h.ban.daysRemaining < 0;

    alerts.push({
      id: `alert-fleet-${h.unit.id}-${h.urgentReasons.join('|')}`.slice(0, 120),
      tipe: h.hasCraneAlert ? 'CRANE_ALERT' : 'ARMADA_H7',
      judul: h.hasCraneAlert
        ? `Peringatan Crane · ${h.unit.kode_unit} (${h.unit.plat_nomor})`
        : `Jadwal Servis H-7 · ${h.unit.kode_unit} (${h.unit.plat_nomor})`,
      pesan: `${h.unit.nama_unit}: ${h.urgentReasons.join(', ')}.${h.unit.catatan_driver ? ` Catatan driver: ${h.unit.catatan_driver}` : ''}`,
      severity: isCritical ? 'critical' : 'warning',
      target_roles: ['admin_aplikasi', 'direktur_utama', 'direktur_keuangan', 'manager_teknik'],
      referensi_id: h.unit.id,
      is_read: false,
      created_at: h.unit.updated_driver_at || now,
    });
  }

  return alerts;
}
