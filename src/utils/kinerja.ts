import type { AbsensiRecord, Karyawan, KinerjaKaryawan } from '../types/index.ts';

export interface EmployeePerformanceSummary {
  karyawan: Karyawan;
  kedisiplinan: number; // 0-100 (bobot 40%)
  produktivitas: number; // 0-100 (bobot 35%)
  k3_nota: number; // 0-100 (bobot 25%)
  total_skor: number; // 0-100
  kategori: 'Sangat Baik' | 'Baik' | 'Perlu Pembinaan';
  badge_variant: 'green' | 'yellow' | 'red';
  total_hadir: number;
  tepat_waktu_count: number;
  terlambat_count: number;
  catatan_penilai?: string;
}

export function computeEmployeePerformance(
  karyawan: Karyawan,
  absensiList: AbsensiRecord[],
  kinerjaMap: Map<string, KinerjaKaryawan>
): EmployeePerformanceSummary {
  const safeAbsensi = Array.isArray(absensiList) ? absensiList : [];
  const empAttendance = safeAbsensi.filter((a) => a.karyawan_id === karyawan.id && a.jam_masuk);
  const totalHadir = empAttendance.length;
  const tepatWaktuCount = empAttendance.filter(
    (a) => a.status_masuk === 'Tepat Waktu' || (!a.status_masuk && a.status === 'Hadir')
  ).length;
  const terlambatCount = empAttendance.filter(
    (a) => a.status_masuk === 'Terlambat' || (!a.status_masuk && a.status === 'Terlambat')
  ).length;

  const kedisiplinan =
    totalHadir > 0 ? Math.round((tepatWaktuCount / totalHadir) * 1000) / 10 : 85;

  const manual = kinerjaMap?.get(karyawan.id);
  const produktivitas = manual ? manual.skor_produktivitas : 85;
  const k3Nota = manual ? manual.skor_k3_nota : 85;

  const totalSkor =
    Math.round((kedisiplinan * 0.4 + produktivitas * 0.35 + k3Nota * 0.25) * 10) / 10;

  let kategori: EmployeePerformanceSummary['kategori'] = 'Sangat Baik';
  let badgeVariant: EmployeePerformanceSummary['badge_variant'] = 'green';
  if (totalSkor < 70) {
    kategori = 'Perlu Pembinaan';
    badgeVariant = 'red';
  } else if (totalSkor < 85) {
    kategori = 'Baik';
    badgeVariant = 'yellow';
  }

  return {
    karyawan,
    kedisiplinan,
    produktivitas,
    k3_nota: k3Nota,
    total_skor: totalSkor,
    kategori,
    badge_variant: badgeVariant,
    total_hadir: totalHadir,
    tepat_waktu_count: tepatWaktuCount,
    terlambat_count: terlambatCount,
    catatan_penilai: manual?.catatan_penilai,
  };
}
