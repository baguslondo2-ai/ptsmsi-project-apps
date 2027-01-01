import type {
  AbsensiRecord,
  AlatDibawaLog,
  AppDataset,
  Armada,
  InventarisFasilitas,
  LogPemakaianArmada,
  ManifestKeberangkatan,
  Material,
  PengajuanAlat,
  Pengeluaran,
  Proyek,
  ServisArmada,
} from '../types';
import { evaluateFleetHealth, type FleetUnitHealth } from './fleetMaintenance';
import {
  COMPANY_FULL_NAME,
  formatJamWib,
  formatRupiah,
  formatTanggal,
} from './format';

export type AdminPeriod = 'HARI_INI' | 'MINGGU_INI' | 'BULAN_INI' | 'SEMUA';
export type AdminTab =
  | 'SEMUA'
  | 'PROYEK'
  | 'PENGELUARAN'
  | 'PENGAJUAN'
  | 'GUDANG'
  | 'TIM_ABSENSI'
  | 'ARMADA';

export const ADMIN_PERIOD_LABELS: Record<AdminPeriod, string> = {
  HARI_INI: 'Hari Ini',
  MINGGU_INI: 'Minggu Ini',
  BULAN_INI: 'Bulan Ini',
  SEMUA: 'Semua Periode',
};

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  SEMUA: 'Semua Divisi (Ringkasan)',
  PROYEK: '1. Proyek',
  PENGELUARAN: '2. Pengeluaran',
  PENGAJUAN: '3. Pengajuan',
  GUDANG: '4. Gudang & Fasilitas',
  TIM_ABSENSI: '5. Tim & Absensi',
  ARMADA: '6. Armada & Log Pemakaian',
};

export interface AdminReportDataset {
  period: AdminPeriod;
  periodLabel: string;
  todayWib: string;
  // 1. Proyek
  proyekList: Proyek[];
  totalNilaiKontrak: number;
  totalDanaTerpakai: number;
  avgProgresFisik: number;
  // 2. Pengeluaran & Kas
  pengeluaranList: Pengeluaran[];
  totalPengeluaran: number;
  sisaSaldoKas: number;
  // 3. Pengajuan Divisi
  pengajuanAlatList: PengajuanAlat[];
  pengajuanPengeluaranList: Pengeluaran[];
  pengajuanMenungguCount: number;
  pengajuanDisetujuiCount: number;
  totalEstimasiPengajuan: number;
  // 4. Gudang & Fasilitas
  materialList: Material[];
  inventarisList: InventarisFasilitas[];
  alatDibawaList: AlatDibawaLog[];
  totalStokMaterial: number;
  alatTersediaCount: number;
  alatKeluarLapanganCount: number;
  // 5. Tim & Absensi
  absensiList: AbsensiRecord[];
  manifestList: ManifestKeberangkatan[];
  hadirHariIniCount: number;
  terlambatHariIniCount: number;
  timBerangkatCount: number;
  // 6. Armada & Pemakaian
  armadaList: Armada[];
  fleetHealth: FleetUnitHealth[];
  logPemakaianList: LogPemakaianArmada[];
  servisList: ServisArmada[];
  armadaDipakaiHariIniCount: number;
  armadaAlertH7Count: number;
  totalBiayaServis: number;
}

function getDateOnly(raw?: string): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function getStartOfWeekWib(todayWib: string): string {
  const [y, m, d] = todayWib.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay(); // 0 = Sun, 1 = Mon
  const diffToMon = day === 0 ? 6 : day - 1;
  dt.setUTCDate(dt.getUTCDate() - diffToMon);
  return dt.toISOString().slice(0, 10);
}

function matchesPeriod(
  rawDate: string | undefined,
  period: AdminPeriod,
  todayWib: string,
  weekStartWib: string
): boolean {
  if (period === 'SEMUA') return true;
  const dateOnly = getDateOnly(rawDate);
  if (!dateOnly) return false;
  if (period === 'HARI_INI') return dateOnly === todayWib;
  if (period === 'MINGGU_INI') return dateOnly >= weekStartWib && dateOnly <= todayWib;
  if (period === 'BULAN_INI') return dateOnly.startsWith(todayWib.slice(0, 7));
  return true;
}

export function getProyekProgres(p: Proyek): number {
  if (p.status === 'Selesai') return 100;
  if (typeof p.progres_persen === 'number' && Number.isFinite(p.progres_persen)) {
    return Math.max(0, Math.min(100, Math.round(p.progres_persen)));
  }
  if (typeof p.progres_total_persen === 'number' && Number.isFinite(p.progres_total_persen)) {
    return Math.max(0, Math.min(100, Math.round(p.progres_total_persen)));
  }
  const subs = p.sub_pekerjaan || [];
  if (subs.length > 0) {
    const totalBobot = subs.reduce((s, x) => s + Number(x.bobot_persen || 0), 0);
    if (totalBobot > 0) {
      return Math.round(
        subs.reduce(
          (s, x) => s + Number(x.progres_persen || 0) * Number(x.bobot_persen || 0),
          0
        ) / totalBobot
      );
    }
  }
  return 0;
}

export function buildAdminReportDataset(
  data: AppDataset,
  period: AdminPeriod,
  todayWib: string
): AdminReportDataset {
  const weekStartWib = getStartOfWeekWib(todayWib);

  // 1. Proyek (aktif & seluruh proyek yang relevan pada periode)
  const allProyek = data.proyek || [];
  const proyekList =
    period === 'SEMUA'
      ? allProyek
      : allProyek.filter((p) => {
          if (matchesPeriod(p.updated_at || p.created_at || p.tanggal_mulai, period, todayWib, weekStartWib)) {
            return true;
          }
          // Proyek berjalan selalu tetap tampil pada ringkasan aktif
          return p.status === 'Berjalan' || p.status === 'Diserahkan ke Lapangan';
        });

  const totalNilaiKontrak = allProyek.reduce((s, p) => s + Number(p.nilai_kontrak || 0), 0);
  const totalDanaTerpakai = allProyek.reduce((s, p) => s + Number(p.dana_terpakai || 0), 0);
  const avgProgresFisik =
    allProyek.length > 0
      ? Math.round(allProyek.reduce((s, p) => s + getProyekProgres(p), 0) / allProyek.length)
      : 0;

  // 2. Pengeluaran & Kas
  const pengeluaranList = (data.pengeluaran || []).filter((e) =>
    matchesPeriod(e.tanggal, period, todayWib, weekStartWib)
  );
  const totalPengeluaran = pengeluaranList.reduce((s, e) => s + Number(e.nominal || 0), 0);
  const sisaSaldoKas = (data.rekening || []).reduce(
    (s, r) => s + Number(r.saldo_berjalan || 0),
    0
  );

  // 3. Pengajuan Divisi (Alat/Servis + Pengeluaran berstatus Diajukan)
  const pengajuanAlatList = (data.pengajuan_alat || []).filter((a) =>
    matchesPeriod(a.tanggal, period, todayWib, weekStartWib)
  );
  const pengajuanPengeluaranList = pengeluaranList.filter((e) => e.status === 'Diajukan');
  const pengajuanMenungguCount =
    pengajuanAlatList.filter((a) => a.status === 'Menunggu Persetujuan').length +
    pengajuanPengeluaranList.length;
  const pengajuanDisetujuiCount =
    pengajuanAlatList.filter(
      (a) =>
        a.status === 'Disetujui Keuangan' ||
        a.status === 'Disetujui Direktur' ||
        a.status === 'Dibeli'
    ).length +
    pengeluaranList.filter((e) => e.status === 'Disetujui' || e.status === 'Dibayar').length;
  const totalEstimasiPengajuan = pengajuanAlatList.reduce(
    (s, a) => s + Number(a.total_estimasi || 0),
    0
  );

  // 4. Gudang & Fasilitas
  const materialList = data.material || [];
  const inventarisList = data.inventaris_fasilitas || [];
  const alatDibawaList = (data.alat_dibawa || []).filter((l) =>
    period === 'SEMUA' ? true : matchesPeriod(l.tanggal, period, todayWib, weekStartWib)
  );
  const totalStokMaterial = materialList.reduce(
    (s, m) => s + Number(m.stok_saat_ini || 0),
    0
  );
  const alatTersediaCount = inventarisList
    .filter((i) => i.kondisi === 'Baik')
    .reduce((s, i) => s + Number(i.jumlah || 0), 0);
  const alatKeluarLapanganCount = (data.alat_dibawa || [])
    .filter((l) => l.status === 'Keluar di Lapangan')
    .reduce(
      (s, l) => s + (l.items || []).reduce((acc, item) => acc + Number(item.qty || 0), 0),
      0
    );

  // 5. Tim & Absensi
  const allAbsensi = data.absensi || [];
  const absensiList = allAbsensi.filter((a) =>
    matchesPeriod(a.tanggal, period, todayWib, weekStartWib)
  );
  const absensiHariIni = allAbsensi.filter((a) => a.tanggal === todayWib);
  const hadirHariIniCount = absensiHariIni.filter((a) => {
    const st = String(a.status_masuk || a.status || '').toLowerCase();
    return st !== 'izin' && st !== 'sakit' && st !== 'izin/sakit';
  }).length;
  const terlambatHariIniCount = absensiHariIni.filter((a) =>
    String(a.status_masuk || a.status || '').toLowerCase().includes('terlambat')
  ).length;

  const allManifest = data.manifest_keberangkatan || [];
  const manifestList = allManifest.filter((m) =>
    matchesPeriod(m.tanggal, period, todayWib, weekStartWib)
  );
  const timBerangkatCount = allManifest.filter(
    (m) => m.tanggal === todayWib && m.status !== 'Kembali'
  ).length;

  // 6. Armada & Pemakaian
  const armadaList = data.armada || [];
  const fleetHealth = evaluateFleetHealth(armadaList);
  const allLogPemakaian = data.log_pemakaian_armada || [];
  const logPemakaianList = allLogPemakaian.filter((l) =>
    matchesPeriod(l.tanggal, period, todayWib, weekStartWib)
  );
  const servisList = (data.servis_armada || []).filter((s) =>
    matchesPeriod(s.tanggal, period, todayWib, weekStartWib)
  );
  const armadaDipakaiHariIniCount = new Set(
    allLogPemakaian
      .filter((l) => l.tanggal === todayWib && l.status === 'Sedang Dipakai')
      .map((l) => l.armada_id || l.kode_unit)
  ).size;
  const armadaAlertH7Count = fleetHealth.filter(
    (h) => h.hasH7Alert || h.hasCraneAlert
  ).length;
  const totalBiayaServis = servisList.reduce((s, x) => s + Number(x.biaya || 0), 0);

  return {
    period,
    periodLabel: ADMIN_PERIOD_LABELS[period],
    todayWib,
    proyekList,
    totalNilaiKontrak,
    totalDanaTerpakai,
    avgProgresFisik,
    pengeluaranList,
    totalPengeluaran,
    sisaSaldoKas,
    pengajuanAlatList,
    pengajuanPengeluaranList,
    pengajuanMenungguCount,
    pengajuanDisetujuiCount,
    totalEstimasiPengajuan,
    materialList,
    inventarisList,
    alatDibawaList,
    totalStokMaterial,
    alatTersediaCount,
    alatKeluarLapanganCount,
    absensiList,
    manifestList,
    hadirHariIniCount,
    terlambatHariIniCount,
    timBerangkatCount,
    armadaList,
    fleetHealth,
    logPemakaianList,
    servisList,
    armadaDipakaiHariIniCount,
    armadaAlertH7Count,
    totalBiayaServis,
  };
}

function safeSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function exportAdminKantorExcel(
  report: AdminReportDataset,
  activeTab: AdminTab,
  format: 'xlsx' | 'xls' | 'csv' = 'xlsx'
) {
  const XLSX = await import('xlsx');
  const summaryRows = [
    { Divisi: '1. Proyek Aktif', Metrik: 'Total Nilai Kontrak', Nilai: formatRupiah(report.totalNilaiKontrak), Keterangan: `${report.proyekList.length} proyek (${report.avgProgresFisik}% rata-rata progres)` },
    { Divisi: '2. Pengeluaran & Kas', Metrik: `Total Pengeluaran (${report.periodLabel})`, Nilai: formatRupiah(report.totalPengeluaran), Keterangan: `Sisa saldo kas: ${formatRupiah(report.sisaSaldoKas)}` },
    { Divisi: '3. Pengajuan Divisi', Metrik: 'Menunggu ACC / Disetujui', Nilai: `${report.pengajuanMenungguCount} / ${report.pengajuanDisetujuiCount}`, Keterangan: `Estimasi pengajuan alat: ${formatRupiah(report.totalEstimasiPengajuan)}` },
    { Divisi: '4. Gudang & Material', Metrik: 'Stok Material / Alat Tersedia / Keluar', Nilai: `${report.totalStokMaterial} / ${report.alatTersediaCount} / ${report.alatKeluarLapanganCount}`, Keterangan: `${report.materialList.length} jenis material & ${report.inventarisList.length} inventaris` },
    { Divisi: '5. Tim & Absensi', Metrik: 'Hadir / Terlambat / Tim Berangkat Hari Ini', Nilai: `${report.hadirHariIniCount} / ${report.terlambatHariIniCount} / ${report.timBerangkatCount}`, Keterangan: `${report.absensiList.length} log absensi pada periode` },
    { Divisi: '6. Armada & Pemakaian', Metrik: 'Total / Dipakai Hari Ini / Alert H-7', Nilai: `${report.armadaList.length} / ${report.armadaDipakaiHariIniCount} / ${report.armadaAlertH7Count}`, Keterangan: `Biaya servis periode: ${formatRupiah(report.totalBiayaServis)}` },
  ];

  const proyekRows = report.proyekList.map((p) => ({
    Kode: p.kode_proyek,
    Nama_Proyek: p.nama_proyek,
    Klien: p.klien,
    Lokasi: p.lokasi,
    Nilai_Kontrak_Rp: p.nilai_kontrak,
    Dana_Terpakai_Rp: p.dana_terpakai,
    Sisa_Anggaran_Rp: Math.max(0, p.nilai_kontrak - p.dana_terpakai),
    Progres_Persen: getProyekProgres(p),
    Status: p.status,
  }));

  const pengeluaranRows = report.pengeluaranList.map((e) => ({
    Tanggal: e.tanggal,
    Kategori: e.kategori,
    Uraian: e.uraian,
    Lokasi_Proyek: e.lokasi_proyek,
    Nominal_Rp: e.nominal,
    Status: e.status,
    Pengaju: e.created_by_name,
    Disetujui_Oleh: e.approved_by_name || '-',
  }));

  const pengajuanRows = report.pengajuanAlatList.map((a) => ({
    Kode: a.kode_pengajuan,
    Tanggal: a.tanggal,
    Nama_Alat_Servis: a.nama_alat,
    Kategori: a.kategori,
    Qty: a.qty,
    Satuan: a.satuan,
    Total_Estimasi_Rp: a.total_estimasi,
    Proyek: a.proyek_terkait,
    Prioritas: a.prioritas,
    Status: a.status,
    Pengaju: a.diajukan_oleh,
  }));

  const materialRows = report.materialList.map((m) => ({
    Kode: m.kode_material,
    Nama_Material: m.nama_material,
    Stok: m.stok_saat_ini,
    Stok_Minimum: m.stok_minimum,
    Satuan: m.satuan,
    Harga_Satuan_Rp: m.harga_satuan_terakhir,
    Lokasi_Gudang: m.lokasi_gudang,
  }));

  const inventarisRows = report.inventarisList.map((i) => ({
    Kode: i.kode_inventaris,
    Nama_Item: i.nama_item,
    Kategori: i.kategori,
    Lokasi: i.lokasi,
    Jumlah: i.jumlah,
    Kondisi: i.kondisi,
    Terakhir_Dicek: i.terakhir_dicek,
    Jadwal_Cek_Berikutnya: i.jadwal_cek_berikutnya,
  }));

  const absensiRows = report.absensiList.map((a) => ({
    Tanggal: a.tanggal,
    Karyawan: a.nama_karyawan,
    Divisi: a.divisi || '-',
    Jam_Masuk: a.jam_masuk ? `${formatJamWib(a.jam_masuk)} WIB` : '-',
    Jam_Pulang: a.jam_pulang ? `${formatJamWib(a.jam_pulang)} WIB` : '-',
    Status: a.status_masuk || a.status || '-',
    Lokasi: a.lokasi_masuk || a.lokasi || '-',
  }));

  const manifestRows = report.manifestList.map((m) => ({
    Tanggal: m.tanggal,
    Waktu_Berangkat: m.waktu_berangkat,
    Armada: `${m.nama_armada} (${m.plat_nomor})`,
    Driver: m.driver_nama,
    Mandor: m.mandor_nama,
    Tujuan_Proyek: m.tujuan_proyek,
    Status: m.status,
  }));

  const armadaRows = report.fleetHealth.map((h) => ({
    Kode_Unit: h.unit.kode_unit,
    Nama_Unit: h.unit.nama_unit,
    Kategori: h.unit.kategori_armada || h.unit.jenis,
    Plat_Nomor: h.unit.plat_nomor,
    Kondisi: h.unit.kondisi,
    Status_H7: h.hasH7Alert || h.hasCraneAlert ? 'Perlu Perhatian' : 'Normal',
    Oli_Mesin: h.oliMesin.dueDateFormatted,
    Oli_Gardan: h.oliGardan.dueDateFormatted,
    Ban: h.ban.dueDateFormatted,
    Crane: h.hasCrane ? h.craneCondition : 'Non-Crane',
  }));

  const logPemakaianRows = report.logPemakaianList.map((l) => ({
    Tanggal: l.tanggal,
    Jam_Mulai: l.jam_mulai,
    Jam_Selesai: l.jam_selesai || '-',
    Nama_Driver: l.driver_nama,
    Unit_Armada: l.nama_armada,
    Plat_Nomor: l.plat_nomor,
    Status: l.status,
  }));

  const fileBase = `Rekap-Admin-Kantor-PT-SMSI-${safeSlug(ADMIN_TAB_LABELS[activeTab])}-${safeSlug(report.periodLabel)}-${report.todayWib}`;

  if (format === 'csv') {
    const csvSource =
      activeTab === 'PROYEK'
        ? proyekRows
        : activeTab === 'PENGELUARAN'
          ? pengeluaranRows
          : activeTab === 'PENGAJUAN'
            ? pengajuanRows
            : activeTab === 'GUDANG'
              ? materialRows
              : activeTab === 'TIM_ABSENSI'
                ? absensiRows
                : activeTab === 'ARMADA'
                  ? logPemakaianRows.length > 0
                    ? logPemakaianRows
                    : armadaRows
                  : summaryRows;
    const ws = XLSX.utils.json_to_sheet(
      csvSource.length > 0 ? csvSource : [{ Info: 'Tidak ada data pada periode ini' }]
    );
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const wb = XLSX.utils.book_new();
  const appendSheet = (name: string, rows: Record<string, unknown>[]) => {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        rows.length > 0 ? rows : [{ Info: 'Tidak ada data pada periode ini' }]
      ),
      name.slice(0, 31)
    );
  };

  appendSheet('Ringkasan 6 Divisi', summaryRows);
  if (activeTab === 'SEMUA' || activeTab === 'PROYEK') {
    appendSheet('1. Proyek', proyekRows);
  }
  if (activeTab === 'SEMUA' || activeTab === 'PENGELUARAN') {
    appendSheet('2. Pengeluaran', pengeluaranRows);
  }
  if (activeTab === 'SEMUA' || activeTab === 'PENGAJUAN') {
    appendSheet('3. Pengajuan', pengajuanRows);
  }
  if (activeTab === 'SEMUA' || activeTab === 'GUDANG') {
    appendSheet('4. Gudang Material', materialRows);
    appendSheet('4b. Inventaris Alat', inventarisRows);
  }
  if (activeTab === 'SEMUA' || activeTab === 'TIM_ABSENSI') {
    appendSheet('5. Absensi', absensiRows);
    appendSheet('5b. Manifest Tim', manifestRows);
  }
  if (activeTab === 'SEMUA' || activeTab === 'ARMADA') {
    appendSheet('6. Armada', armadaRows);
    appendSheet('6b. Log Pemakaian', logPemakaianRows);
  }

  if (format === 'xls') {
    XLSX.writeFile(wb, `${fileBase}.xls`, { bookType: 'biff8' });
    return;
  }

  XLSX.writeFile(wb, `${fileBase}.xlsx`);
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtmlTable(headers: string[], rows: string[][]): string {
  const thead = headers
    .map(
      (h) =>
        `<th style="background:#1e293b;color:#ffffff;padding:6px 8px;border:1px solid #cbd5e1;font-size:10pt;text-align:left;">${escapeHtml(h)}</th>`
    )
    .join('');
  const tbody =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}" style="padding:8px;border:1px solid #cbd5e1;font-size:9.5pt;color:#64748b;text-align:center;">Tidak ada data pada periode ini.</td></tr>`
      : rows
          .map(
            (r) =>
              `<tr>${r
                .map(
                  (c) =>
                    `<td style="padding:5px 8px;border:1px solid #cbd5e1;font-size:9.5pt;color:#0f172a;">${escapeHtml(c)}</td>`
                )
                .join('')}</tr>`
          )
          .join('');
  return `<table style="width:100%;border-collapse:collapse;margin-bottom:14px;"><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`;
}

export function exportAdminKantorWord(
  report: AdminReportDataset,
  activeTab: AdminTab,
  printedByName: string
) {
  const sections: string[] = [];

  sections.push(
    `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">RINGKASAN LINTAS 6 DIVISI (DATA REAL-TIME)</h3>` +
      buildHtmlTable(
        ['Divisi', 'Metrik Utama', 'Keterangan'],
        [
          ['1. Proyek Aktif', formatRupiah(report.totalNilaiKontrak), `${report.proyekList.length} proyek · rata-rata progres ${report.avgProgresFisik}%`],
          ['2. Pengeluaran & Kas', formatRupiah(report.totalPengeluaran), `Sisa saldo kas: ${formatRupiah(report.sisaSaldoKas)}`],
          ['3. Pengajuan Divisi', `${report.pengajuanMenungguCount} Menunggu / ${report.pengajuanDisetujuiCount} Disetujui`, `Total estimasi alat: ${formatRupiah(report.totalEstimasiPengajuan)}`],
          ['4. Gudang & Material', `${report.totalStokMaterial} Unit Stok`, `Alat tersedia: ${report.alatTersediaCount} · Keluar di lapangan: ${report.alatKeluarLapanganCount}`],
          ['5. Tim & Absensi', `${report.hadirHariIniCount} Hadir Hari Ini`, `Terlambat: ${report.terlambatHariIniCount} · Tim berangkat: ${report.timBerangkatCount}`],
          ['6. Armada & Pemakaian', `${report.armadaList.length} Total Unit`, `Dipakai hari ini: ${report.armadaDipakaiHariIniCount} · Alert H-7: ${report.armadaAlertH7Count}`],
        ]
      )
  );

  if (activeTab === 'SEMUA' || activeTab === 'PROYEK') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">1. REKAP PROYEK (${report.proyekList.length})</h3>` +
        buildHtmlTable(
          ['Kode', 'Nama Proyek', 'Klien', 'Nilai Kontrak', 'Dana Terpakai', 'Progres', 'Status'],
          report.proyekList.map((p) => [
            p.kode_proyek,
            p.nama_proyek,
            p.klien,
            formatRupiah(p.nilai_kontrak),
            formatRupiah(p.dana_terpakai),
            `${getProyekProgres(p)}%`,
            p.status,
          ])
        )
    );
  }

  if (activeTab === 'SEMUA' || activeTab === 'PENGELUARAN') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">2. REKAP PENGELUARAN (${report.pengeluaranList.length})</h3>` +
        buildHtmlTable(
          ['Tanggal', 'Kategori', 'Uraian', 'Lokasi', 'Pengaju', 'Nominal', 'Status'],
          report.pengeluaranList.map((e) => [
            formatTanggal(e.tanggal),
            e.kategori,
            e.uraian,
            e.lokasi_proyek || '-',
            e.created_by_name,
            formatRupiah(e.nominal),
            e.status,
          ])
        )
    );
  }

  if (activeTab === 'SEMUA' || activeTab === 'PENGAJUAN') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">3. REKAP PENGAJUAN (${report.pengajuanAlatList.length})</h3>` +
        buildHtmlTable(
          ['Kode', 'Tanggal', 'Nama Alat / Servis', 'Qty', 'Estimasi', 'Pengaju', 'Status'],
          report.pengajuanAlatList.map((a) => [
            a.kode_pengajuan,
            formatTanggal(a.tanggal),
            a.nama_alat,
            `${a.qty} ${a.satuan}`,
            formatRupiah(a.total_estimasi),
            a.diajukan_oleh,
            a.status,
          ])
        )
    );
  }

  if (activeTab === 'SEMUA' || activeTab === 'GUDANG') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">4. REKAP GUDANG & MATERIAL (${report.materialList.length})</h3>` +
        buildHtmlTable(
          ['Kode', 'Nama Material', 'Lokasi Gudang', 'Stok', 'Min', 'Harga Satuan'],
          report.materialList.map((m) => [
            m.kode_material,
            m.nama_material,
            m.lokasi_gudang || '-',
            `${m.stok_saat_ini} ${m.satuan}`,
            String(m.stok_minimum),
            formatRupiah(m.harga_satuan_terakhir),
          ])
        )
    );
  }

  if (activeTab === 'SEMUA' || activeTab === 'TIM_ABSENSI') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">5. REKAP TIM & ABSENSI (${report.absensiList.length})</h3>` +
        buildHtmlTable(
          ['Tanggal', 'Nama Karyawan', 'Jam Masuk', 'Jam Pulang', 'Lokasi', 'Status'],
          report.absensiList.map((a) => [
            formatTanggal(a.tanggal),
            a.nama_karyawan,
            a.jam_masuk ? `${formatJamWib(a.jam_masuk)} WIB` : '-',
            a.jam_pulang ? `${formatJamWib(a.jam_pulang)} WIB` : '-',
            a.lokasi_masuk || a.lokasi || '-',
            String(a.status_masuk || a.status || 'Hadir'),
          ])
        )
    );
  }

  if (activeTab === 'SEMUA' || activeTab === 'ARMADA') {
    sections.push(
      `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">6. REKAP ARMADA & STATUS H-7 (${report.fleetHealth.length} Unit)</h3>` +
        buildHtmlTable(
          ['Kode & Plat', 'Nama Unit', 'Kondisi', 'Crane', 'Oli Mesin', 'Ban', 'Status H-7'],
          report.fleetHealth.map((h) => [
            `${h.unit.kode_unit} · ${h.unit.plat_nomor}`,
            h.unit.nama_unit,
            h.unit.kondisi || 'Baik',
            h.hasCrane ? h.craneCondition : 'Non-Crane',
            h.oliMesin.dueDateFormatted,
            h.ban.dueDateFormatted,
            h.hasH7Alert || h.hasCraneAlert ? 'Perlu Cek H-7' : 'Normal',
          ])
        )
    );
    if (report.logPemakaianList.length > 0) {
      sections.push(
        `<h3 style="margin:14px 0 6px;color:#0f172a;font-size:11pt;">6b. LOG PEMAKAIAN ARMADA (${report.logPemakaianList.length})</h3>` +
          buildHtmlTable(
            ['Tanggal', 'Jam Mulai', 'Jam Selesai', 'Nama Driver', 'Armada & Plat', 'Status'],
            report.logPemakaianList.map((l) => [
              formatTanggal(l.tanggal),
              l.jam_mulai,
              l.jam_selesai || '-',
              l.driver_nama,
              `${l.nama_armada} (${l.plat_nomor})`,
              l.status,
            ])
          )
      );
    }
  }

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>Laporan Resmi PT SMSI</title>
</head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;">
  <div style="background:#0c1017;color:#ffffff;padding:16px 20px;border:2px solid #94a3b8;margin-bottom:18px;">
    <h1 style="margin:0;font-size:16pt;letter-spacing:0.5px;">${escapeHtml(COMPANY_FULL_NAME.toUpperCase())}</h1>
    <p style="margin:4px 0 0;font-size:9.5pt;color:#cbd5e1;">Vendor &amp; Kontraktor Konstruksi Jaringan Distribusi PLN</p>
    <p style="margin:6px 0 0;font-size:9.5pt;color:#e2e8f0;">
      <strong>Laporan Rekapitulasi:</strong> ${escapeHtml(ADMIN_TAB_LABELS[activeTab])} &nbsp;|&nbsp;
      <strong>Periode:</strong> ${escapeHtml(report.periodLabel)} &nbsp;|&nbsp;
      <strong>Tanggal Cetak:</strong> ${escapeHtml(formatTanggal(report.todayWib))}
    </p>
  </div>
  ${sections.join('')}
  <table style="width:100%;margin-top:28px;border-top:1px solid #94a3b8;padding-top:14px;">
    <tr>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Disusun Oleh,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:180px;"><strong>${escapeHtml(printedByName)}</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">Admin Kantor · PT SMSI</p>
      </td>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Mengetahui &amp; Mengesahkan,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:180px;"><strong>Direktur Utama</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">${escapeHtml(COMPANY_FULL_NAME)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Laporan-Resmi-PT-SMSI-${safeSlug(ADMIN_TAB_LABELS[activeTab])}-${safeSlug(report.periodLabel)}-${report.todayWib}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportAdminKantorPdf(
  report: AdminReportDataset,
  activeTab: AdminTab,
  printedByName: string
) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  const drawHeader = () => {
    doc.setFillColor(12, 16, 23);
    doc.rect(marginX, 12, contentWidth, 24, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);
    doc.rect(marginX, 12, contentWidth, 24);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12.5);
    doc.setFont('helvetica', 'bold');
    doc.text(COMPANY_FULL_NAME.toUpperCase(), marginX + 6, 20.5);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text('Vendor & Kontraktor Konstruksi Jaringan Distribusi PLN', marginX + 6, 26);
    doc.text(
      `Laporan Rekapitulasi: ${ADMIN_TAB_LABELS[activeTab]}  |  Periode: ${report.periodLabel}`,
      marginX + 6,
      31.5
    );

    doc.setFontSize(8);
    doc.text(`Tanggal Cetak: ${formatTanggal(report.todayWib)}`, pageWidth - marginX - 4, 21, {
      align: 'right',
    });
    doc.text(`Dicetak: ${printedByName}`, pageWidth - marginX - 4, 26, {
      align: 'right',
    });

    y = 43;
    doc.setTextColor(15, 23, 42);
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > 274) {
      doc.addPage();
      drawHeader();
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(12);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y - 4, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginX + 2.5, y + 0.8);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
  };

  const drawRow = (cols: Array<{ text: string; width: number; align?: 'left' | 'right' }>, isHeader = false) => {
    ensureSpace(7);
    if (isHeader) {
      doc.setFillColor(30, 41, 59);
      doc.rect(marginX, y - 3.6, contentWidth, 6, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
    } else {
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + 2, marginX + contentWidth, y + 2);
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
    }
    let x = marginX + 1.5;
    for (const c of cols) {
      const clipped = c.text.length > 44 ? `${c.text.slice(0, 41)}...` : c.text;
      if (c.align === 'right') {
        doc.text(clipped, x + c.width - 2.5, y, { align: 'right' });
      } else {
        doc.text(clipped, x, y);
      }
      x += c.width;
    }
    y += 5.8;
  };

  drawHeader();

  // Ringkasan 6 Divisi
  drawSectionTitle('RINGKASAN LINTAS 6 DIVISI (DATA REAL-TIME)');
  const summaryLines = [
    ['1. Proyek Aktif', `Kontrak: ${formatRupiah(report.totalNilaiKontrak)}`, `${report.proyekList.length} Proyek · Progres ${report.avgProgresFisik}%`],
    ['2. Pengeluaran & Kas', `Keluar: ${formatRupiah(report.totalPengeluaran)}`, `Sisa Kas: ${formatRupiah(report.sisaSaldoKas)}`],
    ['3. Pengajuan Divisi', `Menunggu ACC: ${report.pengajuanMenungguCount}`, `Disetujui: ${report.pengajuanDisetujuiCount} Pengajuan`],
    ['4. Gudang & Material', `Stok Material: ${report.totalStokMaterial}`, `Alat Tersedia: ${report.alatTersediaCount} · Keluar: ${report.alatKeluarLapanganCount}`],
    ['5. Tim & Absensi', `Hadir Hari Ini: ${report.hadirHariIniCount}`, `Terlambat: ${report.terlambatHariIniCount} · Berangkat: ${report.timBerangkatCount} Tim`],
    ['6. Armada & Pemakaian', `Total: ${report.armadaList.length} Unit`, `Dipakai: ${report.armadaDipakaiHariIniCount} · Alert H-7: ${report.armadaAlertH7Count}`],
  ];
  drawRow(
    [
      { text: 'Divisi', width: 46 },
      { text: 'Metrik Utama', width: 66 },
      { text: 'Keterangan', width: 70 },
    ],
    true
  );
  for (const [d, m, k] of summaryLines) {
    drawRow([
      { text: d, width: 46 },
      { text: m, width: 66 },
      { text: k, width: 70 },
    ]);
  }
  y += 3;

  // Section 1: Proyek
  if (activeTab === 'SEMUA' || activeTab === 'PROYEK') {
    drawSectionTitle(`1. REKAP PROYEK (${report.proyekList.length} Unit)`);
    drawRow(
      [
        { text: 'Kode', width: 22 },
        { text: 'Nama Proyek & Klien', width: 68 },
        { text: 'Nilai Kontrak', width: 36, align: 'right' },
        { text: 'Progres', width: 20, align: 'right' },
        { text: 'Status', width: 36, align: 'right' },
      ],
      true
    );
    const items = activeTab === 'SEMUA' ? report.proyekList.slice(0, 10) : report.proyekList;
    if (items.length === 0) {
      drawRow([{ text: 'Belum ada data proyek pada periode ini.', width: contentWidth }]);
    } else {
      for (const p of items) {
        drawRow([
          { text: p.kode_proyek, width: 22 },
          { text: `${p.nama_proyek} (${p.klien})`, width: 68 },
          { text: formatRupiah(p.nilai_kontrak), width: 36, align: 'right' },
          { text: `${getProyekProgres(p)}%`, width: 20, align: 'right' },
          { text: p.status, width: 36, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Section 2: Pengeluaran
  if (activeTab === 'SEMUA' || activeTab === 'PENGELUARAN') {
    drawSectionTitle(`2. REKAP PENGELUARAN (${report.pengeluaranList.length} Transaksi)`);
    drawRow(
      [
        { text: 'Tanggal', width: 24 },
        { text: 'Uraian & Lokasi', width: 74 },
        { text: 'Kategori', width: 28 },
        { text: 'Nominal', width: 32, align: 'right' },
        { text: 'Status', width: 24, align: 'right' },
      ],
      true
    );
    const items =
      activeTab === 'SEMUA' ? report.pengeluaranList.slice(0, 10) : report.pengeluaranList;
    if (items.length === 0) {
      drawRow([{ text: 'Belum ada pengeluaran pada periode ini.', width: contentWidth }]);
    } else {
      for (const e of items) {
        drawRow([
          { text: e.tanggal, width: 24 },
          { text: `${e.uraian} (${e.lokasi_proyek || '-'})`, width: 74 },
          { text: e.kategori, width: 28 },
          { text: formatRupiah(e.nominal), width: 32, align: 'right' },
          { text: e.status, width: 24, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Section 3: Pengajuan
  if (activeTab === 'SEMUA' || activeTab === 'PENGAJUAN') {
    drawSectionTitle(`3. REKAP PENGAJUAN DIVISI (${report.pengajuanAlatList.length} Pengajuan Alat/Servis)`);
    drawRow(
      [
        { text: 'Kode', width: 24 },
        { text: 'Nama Alat / Servis', width: 64 },
        { text: 'Qty', width: 20, align: 'right' },
        { text: 'Estimasi', width: 34, align: 'right' },
        { text: 'Status', width: 40, align: 'right' },
      ],
      true
    );
    const items =
      activeTab === 'SEMUA' ? report.pengajuanAlatList.slice(0, 10) : report.pengajuanAlatList;
    if (items.length === 0) {
      drawRow([{ text: 'Belum ada pengajuan pada periode ini.', width: contentWidth }]);
    } else {
      for (const a of items) {
        drawRow([
          { text: a.kode_pengajuan, width: 24 },
          { text: a.nama_alat, width: 64 },
          { text: `${a.qty} ${a.satuan}`, width: 20, align: 'right' },
          { text: formatRupiah(a.total_estimasi), width: 34, align: 'right' },
          { text: a.status, width: 40, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Section 4: Gudang & Fasilitas
  if (activeTab === 'SEMUA' || activeTab === 'GUDANG') {
    drawSectionTitle(`4. REKAP GUDANG & MATERIAL (${report.materialList.length} Material · ${report.inventarisList.length} Inventaris)`);
    drawRow(
      [
        { text: 'Kode', width: 24 },
        { text: 'Nama Material / Lokasi', width: 82 },
        { text: 'Stok', width: 26, align: 'right' },
        { text: 'Min', width: 18, align: 'right' },
        { text: 'Harga Satuan', width: 32, align: 'right' },
      ],
      true
    );
    const items =
      activeTab === 'SEMUA' ? report.materialList.slice(0, 10) : report.materialList;
    if (items.length === 0) {
      drawRow([{ text: 'Belum ada data material.', width: contentWidth }]);
    } else {
      for (const m of items) {
        drawRow([
          { text: m.kode_material, width: 24 },
          { text: `${m.nama_material} (${m.lokasi_gudang || '-'})`, width: 82 },
          { text: `${m.stok_saat_ini} ${m.satuan}`, width: 26, align: 'right' },
          { text: String(m.stok_minimum), width: 18, align: 'right' },
          { text: formatRupiah(m.harga_satuan_terakhir), width: 32, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Section 5: Tim & Absensi
  if (activeTab === 'SEMUA' || activeTab === 'TIM_ABSENSI') {
    drawSectionTitle(`5. REKAP TIM & ABSENSI (${report.absensiList.length} Absensi · ${report.manifestList.length} Manifest)`);
    drawRow(
      [
        { text: 'Tanggal', width: 24 },
        { text: 'Nama Karyawan', width: 58 },
        { text: 'Masuk', width: 26, align: 'right' },
        { text: 'Pulang', width: 26, align: 'right' },
        { text: 'Status', width: 48, align: 'right' },
      ],
      true
    );
    const items =
      activeTab === 'SEMUA' ? report.absensiList.slice(0, 10) : report.absensiList;
    if (items.length === 0) {
      drawRow([{ text: 'Belum ada catatan absensi pada periode ini.', width: contentWidth }]);
    } else {
      for (const a of items) {
        drawRow([
          { text: a.tanggal, width: 24 },
          { text: a.nama_karyawan, width: 58 },
          { text: a.jam_masuk ? formatJamWib(a.jam_masuk) : '-', width: 26, align: 'right' },
          { text: a.jam_pulang ? formatJamWib(a.jam_pulang) : '-', width: 26, align: 'right' },
          { text: String(a.status_masuk || a.status || '-'), width: 48, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Section 6: Armada & Log Pemakaian
  if (activeTab === 'SEMUA' || activeTab === 'ARMADA') {
    drawSectionTitle(
      `6. REKAP ARMADA & LOG PEMAKAIAN (${report.armadaList.length} Unit · ${report.logPemakaianList.length} Log)`
    );
    drawRow(
      [
        { text: 'Kode & Plat', width: 34 },
        { text: 'Nama Unit Armada', width: 64 },
        { text: 'Kondisi', width: 26 },
        { text: 'Crane', width: 24 },
        { text: 'Status H-7', width: 34, align: 'right' },
      ],
      true
    );
    const units = activeTab === 'SEMUA' ? report.fleetHealth.slice(0, 12) : report.fleetHealth;
    for (const h of units) {
      drawRow([
        { text: `${h.unit.kode_unit} · ${h.unit.plat_nomor}`, width: 34 },
        { text: h.unit.nama_unit, width: 64 },
        { text: h.unit.kondisi || 'Baik', width: 26 },
        { text: h.hasCrane ? h.craneCondition : 'Non-Crane', width: 24 },
        {
          text: h.hasH7Alert || h.hasCraneAlert ? 'Perlu Cek H-7' : 'Normal',
          width: 34,
          align: 'right',
        },
      ]);
    }

    if (report.logPemakaianList.length > 0) {
      y += 2;
      drawRow(
        [
          { text: 'Tanggal', width: 24 },
          { text: 'Jam', width: 20 },
          { text: 'Nama Driver', width: 44 },
          { text: 'Armada & Plat', width: 60 },
          { text: 'Status', width: 34, align: 'right' },
        ],
        true
      );
      const logs =
        activeTab === 'SEMUA' ? report.logPemakaianList.slice(0, 10) : report.logPemakaianList;
      for (const l of logs) {
        drawRow([
          { text: l.tanggal, width: 24 },
          { text: l.jam_mulai, width: 20 },
          { text: l.driver_nama, width: 44 },
          { text: `${l.nama_armada} (${l.plat_nomor})`, width: 60 },
          { text: l.status, width: 34, align: 'right' },
        ]);
      }
    }
    y += 3;
  }

  // Dual Signature Block (Admin Kantor & Direktur Utama)
  ensureSpace(38);
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Disusun Oleh,', marginX + 24, y, { align: 'center' });
  doc.text('Mengetahui & Mengesahkan,', pageWidth - marginX - 30, y, { align: 'center' });

  y += 18;
  doc.line(marginX + 4, y, marginX + 54, y);
  doc.line(pageWidth - marginX - 58, y, pageWidth - marginX - 4, y);
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(printedByName, marginX + 29, y, { align: 'center' });
  doc.text('Direktur Utama', pageWidth - marginX - 31, y, { align: 'center' });
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Admin Kantor · PT SMSI', marginX + 29, y, { align: 'center' });
  doc.text(COMPANY_FULL_NAME, pageWidth - marginX - 31, y, { align: 'center' });

  const fileName = `Laporan-Resmi-PT-SMSI-${safeSlug(ADMIN_TAB_LABELS[activeTab])}-${safeSlug(report.periodLabel)}-${report.todayWib}.pdf`;
  doc.save(fileName);
}

export interface CompletedJobLogRow {
  no: number;
  id: string;
  kodeProyek: string;
  tanggalSelesaiIso: string;
  tanggalSelesaiFormatted: string;
  pemberiKerjaDanSub: string;
  namaPelanggan: string;
  jenisPekerjaan: string;
  namaMandor: string;
  materialPlnList: string[];
  materialPlnText: string;
  progresAkhir: string;
  statusKonfirmasi: string;
  catatanTerakhir: string;
  dikonfirmasiOleh: string;
}

function resolvePemberiKerja(p: Proyek): string {
  if (p.pemberi_kerja && p.pemberi_kerja.trim()) return p.pemberi_kerja.trim();
  const k = String(p.klien || '').toLowerCase();
  if (k.includes('pekalongan') || p.sumber_klien === 'PLN') return 'PLN UP3 Pekalongan';
  if (k.includes('key point')) return 'Key Point';
  if (k.includes('pelanggan')) return 'Pelanggan';
  if (k.includes('kautsar')) return 'Al-Kautsar';
  if (k.includes('jaya terang')) return 'Jaya Terang Restu';
  return p.klien || 'PLN UP3 Pekalongan';
}

export function buildCompletedJobsLogRows(data: AppDataset): CompletedJobLogRow[] {
  const proyekList = data.proyek || [];
  const archiveList = data.completed_jobs_archive || [];
  const logs = data.log_progres_pekerjaan || [];
  const laporan = data.laporan_laden || [];

  const mergedById = new Map<string, Proyek>();
  for (const archived of archiveList) {
    if (archived?.id) mergedById.set(archived.id, archived);
  }
  for (const p of proyekList) {
    if (p?.id && p.status === 'Selesai') {
      mergedById.set(p.id, p);
    }
  }

  const completed = Array.from(mergedById.values()).sort((a, b) =>
    String(b.dikonfirmasi_selesai_at || b.updated_at || b.created_at || '').localeCompare(
      String(a.dikonfirmasi_selesai_at || a.updated_at || a.created_at || '')
    )
  );

  return completed.map((p, idx) => {
    const rawDoneDate =
      getDateOnly(p.dikonfirmasi_selesai_at || p.updated_at || p.created_at) ||
      new Date().toISOString().slice(0, 10);
    const pemberi = resolvePemberiKerja(p);
    const pemberiKerjaDanSub = p.sub_kategori ? `${pemberi} · ${p.sub_kategori}` : pemberi;

    const latestLog =
      logs.find(
        (l) =>
          l.proyek_id === p.id &&
          (l.pelapor_role === 'mandor' || Boolean(l.mandor_nama))
      ) ||
      logs.find((l) => l.proyek_id === p.id);
    const latestLaporan =
      laporan.find((r) => r.proyek_id === p.id && r.pelapor_role === 'mandor') ||
      laporan.find((r) => r.proyek_id === p.id);

    const namaMandor =
      (p.mandor_pelapor && p.mandor_pelapor.trim()) ||
      (p.mandor_ditugaskan && p.mandor_ditugaskan.trim()) ||
      (latestLog?.mandor_nama && latestLog.mandor_nama.trim()) ||
      (latestLog?.pelapor_nama && latestLog.pelapor_nama.trim()) ||
      (latestLaporan?.pelapor_nama && latestLaporan.pelapor_nama.trim()) ||
      'Mandor Lapangan';

    const mats = Array.isArray(p.material_pln) ? p.material_pln : [];
    const materialPlnList = mats.map(
      (m) => `${m.nama_material || '-'} (${m.jumlah || '-'}) [${m.status_barang || '-'}]`
    );
    const materialPlnText = materialPlnList.length > 0 ? materialPlnList.join('; ') : '-';
    const dikonfirmasiOleh =
      (p.dikonfirmasi_selesai_by && p.dikonfirmasi_selesai_by.trim()) || 'Manager Teknik';

    return {
      no: idx + 1,
      id: p.id,
      kodeProyek: p.kode_proyek || '-',
      tanggalSelesaiIso: rawDoneDate,
      tanggalSelesaiFormatted: formatTanggal(rawDoneDate),
      pemberiKerjaDanSub,
      namaPelanggan: p.nama_pelanggan || p.nama_proyek || '-',
      jenisPekerjaan: p.jenis_pekerjaan || p.nama_proyek || '-',
      namaMandor,
      materialPlnList,
      materialPlnText,
      progresAkhir: '100%',
      statusKonfirmasi: `Terkonfirmasi (${dikonfirmasiOleh})`,
      catatanTerakhir:
        (p.catatan_progres_terakhir && p.catatan_progres_terakhir.trim()) ||
        latestLog?.catatan ||
        latestLaporan?.catatan ||
        'Pekerjaan selesai 100%',
      dikonfirmasiOleh,
    };
  });
}

export function exportCompletedJobsWord(data: AppDataset, printedByName: string) {
  const rows = buildCompletedJobsLogRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const managerSigner = rows[0]?.dikonfirmasiOleh || 'Manager Teknik';

  const tableHtml = buildHtmlTable(
    [
      'No',
      'Tanggal Selesai',
      'Pemberi Kerja & Sub-Kategori',
      'Nama Pelanggan',
      'Jenis Pekerjaan',
      'Nama Mandor',
      'Daftar Material PLN',
      'Progres Akhir',
      'Status Konfirmasi',
    ],
    rows.map((r) => [
      String(r.no),
      r.tanggalSelesaiFormatted,
      r.pemberiKerjaDanSub,
      r.namaPelanggan,
      r.jenisPekerjaan,
      r.namaMandor,
      r.materialPlnText,
      r.progresAkhir,
      r.statusKonfirmasi,
    ])
  );

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>Log Pekerjaan Selesai PT SMSI</title>
</head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;">
  <div style="background:#0c1017;color:#ffffff;padding:16px 20px;border:2px solid #94a3b8;margin-bottom:18px;">
    <h1 style="margin:0;font-size:15pt;letter-spacing:0.5px;">${escapeHtml(COMPANY_FULL_NAME.toUpperCase())}</h1>
    <p style="margin:4px 0 0;font-size:9.5pt;color:#cbd5e1;">Vendor &amp; Kontraktor Konstruksi Jaringan Distribusi PLN</p>
    <p style="margin:6px 0 0;font-size:9.5pt;color:#e2e8f0;">
      <strong>Dokumen:</strong> Log Pekerjaan Selesai (Terkonfirmasi Manager Teknik) &nbsp;|&nbsp;
      <strong>Total Pekerjaan Selesai:</strong> ${rows.length} &nbsp;|&nbsp;
      <strong>Tanggal Cetak:</strong> ${escapeHtml(formatTanggal(todayWib))}
    </p>
  </div>
  ${tableHtml}
  <table style="width:100%;margin-top:28px;border-top:1px solid #94a3b8;padding-top:14px;">
    <tr>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Disusun / Dicetak Oleh,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:190px;"><strong>${escapeHtml(printedByName)}</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">Admin Kantor · PT SMSI</p>
      </td>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Dikonfirmasi Selesai Oleh,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:190px;"><strong>${escapeHtml(managerSigner)}</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">Manager Teknik · ${escapeHtml(COMPANY_FULL_NAME)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Log-Pekerjaan-Selesai-PT-SMSI-${todayWib}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportCompletedJobsPdf(data: AppDataset, printedByName: string) {
  const { jsPDF } = await import('jspdf');
  const rows = buildCompletedJobsLogRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const managerSigner = rows[0]?.dikonfirmasiOleh || 'Manager Teknik';

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  let y = 12;

  const drawHeader = () => {
    doc.setFillColor(12, 16, 23);
    doc.rect(marginX, 10, contentWidth, 22, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);
    doc.rect(marginX, 10, contentWidth, 22);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12.5);
    doc.setFont('helvetica', 'bold');
    doc.text(COMPANY_FULL_NAME.toUpperCase(), marginX + 5, 17.5);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(
      `LOG PEKERJAAN SELESAI (TERKONFIRMASI MANAGER TEKNIK)  |  Total: ${rows.length} Pekerjaan`,
      marginX + 5,
      23.5
    );
    doc.text('Vendor & Kontraktor Konstruksi Jaringan Distribusi PLN', marginX + 5, 28.5);

    doc.setFontSize(8);
    doc.text(`Tanggal Cetak: ${formatTanggal(todayWib)}`, pageWidth - marginX - 4, 18, {
      align: 'right',
    });
    doc.text(`Dicetak Oleh: ${printedByName}`, pageWidth - marginX - 4, 23.5, {
      align: 'right',
    });

    y = 39;
    doc.setTextColor(15, 23, 42);
  };

  const cols: Array<{ header: string; width: number; align?: 'left' | 'right' }> = [
    { header: 'No', width: 9 },
    { header: 'Tgl Selesai', width: 25 },
    { header: 'Pemberi Kerja & Sub', width: 42 },
    { header: 'Nama Pelanggan', width: 42 },
    { header: 'Jenis Pekerjaan', width: 44 },
    { header: 'Nama Mandor', width: 28 },
    { header: 'Daftar Material PLN', width: 43 },
    { header: 'Progres', width: 15, align: 'right' },
    { header: 'Status Konfirmasi', width: 25, align: 'right' },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(30, 41, 59);
    doc.rect(marginX, y - 4, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    let x = marginX + 1.5;
    for (const c of cols) {
      if (c.align === 'right') {
        doc.text(c.header, x + c.width - 2, y, { align: 'right' });
      } else {
        doc.text(c.header, x, y);
      }
      x += c.width;
    }
    y += 5.5;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      drawHeader();
      drawTableHeader();
    }
  };

  drawHeader();
  drawTableHeader();

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada pekerjaan yang dikonfirmasi Selesai 100% oleh Manager Teknik.', marginX + 2, y + 3);
    y += 10;
  } else {
    for (const r of rows) {
      const cells = [
        String(r.no),
        r.tanggalSelesaiFormatted,
        r.pemberiKerjaDanSub,
        r.namaPelanggan,
        r.jenisPekerjaan,
        r.namaMandor,
        r.materialPlnText,
        r.progresAkhir,
        r.statusKonfirmasi,
      ];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      const wrappedCells = cells.map((val, idx) =>
        doc.splitTextToSize(val, Math.max(8, cols[idx].width - 2.5)) as string[]
      );
      const maxLines = Math.max(1, ...wrappedCells.map((arr) => arr.length));
      const rowHeight = maxLines * 3.6 + 3.2;

      ensureSpace(rowHeight + 2);

      doc.setTextColor(15, 23, 42);
      let x = marginX + 1.5;
      for (let idx = 0; idx < cols.length; idx++) {
        const col = cols[idx];
        const lines = wrappedCells[idx];
        if (col.align === 'right') {
          doc.text(lines[0] || '', x + col.width - 2, y, { align: 'right' });
        } else {
          doc.text(lines, x, y);
        }
        x += col.width;
      }

      y += rowHeight - 1.5;
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y, marginX + contentWidth, y);
      y += 3.2;
    }
  }

  if (y + 34 > pageHeight - 10) {
    doc.addPage();
    drawHeader();
  }
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.line(marginX, y, marginX + contentWidth, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Disusun / Dicetak Oleh,', marginX + 36, y, { align: 'center' });
  doc.text('Dikonfirmasi Selesai Oleh,', pageWidth - marginX - 40, y, { align: 'center' });

  y += 16;
  doc.line(marginX + 10, y, marginX + 62, y);
  doc.line(pageWidth - marginX - 66, y, pageWidth - marginX - 14, y);
  y += 4.5;
  doc.text(printedByName, marginX + 36, y, { align: 'center' });
  doc.text(managerSigner, pageWidth - marginX - 40, y, { align: 'center' });
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Admin Kantor · PT SMSI', marginX + 36, y, { align: 'center' });
  doc.text(`Manager Teknik · ${COMPANY_FULL_NAME}`, pageWidth - marginX - 40, y, {
    align: 'center',
  });

  doc.save(`Log-Pekerjaan-Selesai-PT-SMSI-${todayWib}.pdf`);
}

export async function exportCompletedJobsExcel(data: AppDataset, printedByName: string) {
  const XLSX = await import('xlsx');
  const rows = buildCompletedJobsLogRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const sheetData: Array<Array<string | number>> = [
    [COMPANY_FULL_NAME.toUpperCase()],
    ['LOG PEKERJAAN SELESAI (TERKONFIRMASI MANAGER TEKNIK)'],
    [`Dicetak oleh: ${printedByName} | Tanggal: ${formatTanggal(todayWib)}`],
    [],
    [
      'No',
      'Tanggal Selesai',
      'Pemberi Kerja & Sub-Kategori',
      'Nama Pelanggan',
      'Jenis Pekerjaan',
      'Nama Mandor',
      'Daftar Material PLN',
      'Progres Akhir (100%)',
      'Status Dikonfirmasi Manager Teknik',
    ],
    ...rows.map((r) => [
      r.no,
      r.tanggalSelesaiFormatted,
      r.pemberiKerjaDanSub,
      r.namaPelanggan,
      r.jenisPekerjaan,
      r.namaMandor,
      r.materialPlnText,
      r.progresAkhir,
      r.statusKonfirmasi,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 26 },
    { wch: 26 },
    { wch: 28 },
    { wch: 20 },
    { wch: 42 },
    { wch: 18 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Log Pekerjaan Selesai');
  XLSX.writeFile(wb, `Log-Pekerjaan-Selesai-PT-SMSI-${todayWib}.xlsx`);
}

export interface PersiapanKeberangkatanReportRow {
  no: number;
  tanggalFormatted: string;
  waktu: string;
  namaProyek: string;
  mandor: string;
  driver: string;
  laden: string;
  armada: string;
  karyawanText: string;
  materialText: string;
  alatText: string;
  catatan: string;
}

export function buildPersiapanKeberangkatanRows(
  data: AppDataset
): PersiapanKeberangkatanReportRow[] {
  const list = (data.persiapan_keberangkatan || [])
    .slice()
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

  return list.map((item, idx) => ({
    no: idx + 1,
    tanggalFormatted: formatTanggal(item.tanggal),
    waktu: item.waktu || '-',
    namaProyek: item.pemberi_kerja ? `${item.nama_proyek} (${item.pemberi_kerja})` : item.nama_proyek,
    mandor: item.mandor_nama || '-',
    driver: item.driver_nama || '-',
    laden: item.laden_nama || item.pelapor_nama || '-',
    armada: item.nama_armada || '-',
    karyawanText:
      item.karyawan_list && item.karyawan_list.length > 0 ? item.karyawan_list.join(', ') : '-',
    materialText:
      item.material_list && item.material_list.length > 0
        ? item.material_list.map((m) => `${m.nama} (${m.qty})`).join('; ')
        : '-',
    alatText:
      item.alat_list && item.alat_list.length > 0
        ? item.alat_list.map((a) => `${a.nama} (${a.qty})`).join('; ')
        : '-',
    catatan: item.catatan || '-',
  }));
}

export function exportPersiapanKeberangkatanWord(data: AppDataset, printedByName: string) {
  const rows = buildPersiapanKeberangkatanRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const tableHtml = buildHtmlTable(
    [
      'No',
      'Tanggal & Waktu',
      'Proyek Tujuan',
      'Mandor',
      'Driver & Armada',
      'Laden',
      'Karyawan Lapangan',
      'Material Dibawa',
      'Alat Kerja Dibawa',
    ],
    rows.map((r) => [
      String(r.no),
      `${r.tanggalFormatted} · ${r.waktu}`,
      r.namaProyek,
      r.mandor,
      `${r.driver} (${r.armada})`,
      r.laden,
      r.karyawanText,
      r.materialText,
      r.alatText,
    ])
  );

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>Laporan Keberangkatan Tim, Material & Alat PT SMSI</title>
</head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;">
  <div style="background:#0c1017;color:#ffffff;padding:16px 20px;border:2px solid #94a3b8;margin-bottom:18px;">
    <h1 style="margin:0;font-size:15pt;letter-spacing:0.5px;">${escapeHtml(COMPANY_FULL_NAME.toUpperCase())}</h1>
    <p style="margin:4px 0 0;font-size:9.5pt;color:#cbd5e1;">Vendor &amp; Kontraktor Konstruksi Jaringan Distribusi PLN</p>
    <p style="margin:6px 0 0;font-size:9.5pt;color:#e2e8f0;">
      <strong>Dokumen:</strong> Rekap Laporan Keberangkatan Tim, Material &amp; Alat &nbsp;|&nbsp;
      <strong>Total Keberangkatan:</strong> ${rows.length} &nbsp;|&nbsp;
      <strong>Tanggal Cetak:</strong> ${escapeHtml(formatTanggal(todayWib))}
    </p>
  </div>
  ${tableHtml}
  <table style="width:100%;margin-top:28px;border-top:1px solid #94a3b8;padding-top:14px;">
    <tr>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Disusun / Dicetak Oleh,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:190px;"><strong>${escapeHtml(printedByName)}</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">Admin Kantor · PT SMSI</p>
      </td>
      <td style="width:50%;text-align:center;vertical-align:top;font-size:10pt;">
        <p style="margin:0;">Mengetahui,</p>
        <div style="height:56px;"></div>
        <p style="margin:0;border-top:1px solid #0f172a;display:inline-block;padding-top:4px;min-width:190px;"><strong>Manager Teknik / Direktur</strong></p>
        <p style="margin:2px 0 0;font-size:9pt;color:#475569;">${escapeHtml(COMPANY_FULL_NAME)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Laporan-Keberangkatan-Tim-Material-Alat-PT-SMSI-${todayWib}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportPersiapanKeberangkatanPdf(data: AppDataset, printedByName: string) {
  const { jsPDF } = await import('jspdf');
  const rows = buildPersiapanKeberangkatanRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  let y = 12;

  const drawHeader = () => {
    doc.setFillColor(12, 16, 23);
    doc.rect(marginX, 10, contentWidth, 22, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);
    doc.rect(marginX, 10, contentWidth, 22);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(12.5);
    doc.setFont('helvetica', 'bold');
    doc.text(COMPANY_FULL_NAME.toUpperCase(), marginX + 5, 17.5);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(
      `LAPORAN KEBERANGKATAN TIM, MATERIAL & ALAT (LADEN)  |  Total: ${rows.length} Laporan`,
      marginX + 5,
      23.5
    );
    doc.text('Vendor & Kontraktor Konstruksi Jaringan Distribusi PLN', marginX + 5, 28.5);

    doc.setFontSize(8);
    doc.text(`Tanggal Cetak: ${formatTanggal(todayWib)}`, pageWidth - marginX - 4, 18, {
      align: 'right',
    });
    doc.text(`Dicetak Oleh: ${printedByName}`, pageWidth - marginX - 4, 23.5, {
      align: 'right',
    });

    y = 39;
    doc.setTextColor(15, 23, 42);
  };

  const cols: Array<{ header: string; width: number }> = [
    { header: 'No', width: 9 },
    { header: 'Tanggal', width: 26 },
    { header: 'Proyek Tujuan', width: 42 },
    { header: 'Mandor / Driver / Laden', width: 44 },
    { header: 'Karyawan Lapangan', width: 42 },
    { header: 'Material Dibawa', width: 55 },
    { header: 'Alat Kerja Dibawa', width: 55 },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(30, 41, 59);
    doc.rect(marginX, y - 4, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    let x = marginX + 1.5;
    for (const c of cols) {
      doc.text(c.header, x, y);
      x += c.width;
    }
    y += 5.5;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      drawHeader();
      drawTableHeader();
    }
  };

  drawHeader();
  drawTableHeader();

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada laporan persiapan keberangkatan dari akun Laden.', marginX + 2, y + 3);
    y += 10;
  } else {
    for (const r of rows) {
      const cells = [
        String(r.no),
        `${r.tanggalFormatted}\n${r.waktu}`,
        r.namaProyek,
        `M: ${r.mandor}\nD: ${r.driver} (${r.armada})\nL: ${r.laden}`,
        r.karyawanText,
        r.materialText,
        r.alatText,
      ];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      const wrappedCells = cells.map((val, idx) =>
        doc.splitTextToSize(val, Math.max(8, cols[idx].width - 2.5)) as string[]
      );
      const maxLines = Math.max(1, ...wrappedCells.map((arr) => arr.length));
      const rowHeight = maxLines * 3.6 + 3.2;

      ensureSpace(rowHeight + 2);

      doc.setTextColor(15, 23, 42);
      let x = marginX + 1.5;
      for (let idx = 0; idx < cols.length; idx++) {
        doc.text(wrappedCells[idx], x, y);
        x += cols[idx].width;
      }

      y += rowHeight - 1.5;
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y, marginX + contentWidth, y);
      y += 3.2;
    }
  }

  doc.save(`Laporan-Keberangkatan-Tim-Material-Alat-PT-SMSI-${todayWib}.pdf`);
}

export async function exportPersiapanKeberangkatanExcel(data: AppDataset, printedByName: string) {
  const XLSX = await import('xlsx');
  const rows = buildPersiapanKeberangkatanRows(data);
  const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const sheetData: Array<Array<string | number>> = [
    [COMPANY_FULL_NAME.toUpperCase()],
    ['REKAP LAPORAN KEBERANGKATAN TIM, MATERIAL & ALAT (LADEN)'],
    [`Dicetak oleh: ${printedByName} | Tanggal: ${formatTanggal(todayWib)}`],
    [],
    [
      'No',
      'Tanggal',
      'Waktu',
      'Proyek Tujuan',
      'Mandor',
      'Driver',
      'Laden',
      'Armada',
      'Karyawan Lapangan',
      'Material Dibawa',
      'Alat Kerja Dibawa',
      'Catatan',
    ],
    ...rows.map((r) => [
      r.no,
      r.tanggalFormatted,
      r.waktu,
      r.namaProyek,
      r.mandor,
      r.driver,
      r.laden,
      r.armada,
      r.karyawanText,
      r.materialText,
      r.alatText,
      r.catatan,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 12 },
    { wch: 28 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 30 },
    { wch: 38 },
    { wch: 38 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Keberangkatan Tim & Alat');
  XLSX.writeFile(wb, `Laporan-Keberangkatan-Tim-Material-Alat-PT-SMSI-${todayWib}.xlsx`);
}

