import type { AppDataset } from '../types';
import { formatJamWib, formatRupiah, NAMA_BULAN } from './format';

export async function exportLaporanBulananExcel(
  data: AppDataset,
  bulan: number,
  tahun: number,
  format: 'xlsx' | 'csv' = 'xlsx'
) {
  const XLSX = await import('xlsx');
  const prefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
  const kasBulan = data.arus_kas.filter((k) => k.tanggal.startsWith(prefix));
  const expBulan = data.pengeluaran.filter((e) => e.tanggal.startsWith(prefix));
  const makanBulan = data.makan_bbm.filter((m) => m.tanggal.startsWith(prefix));

  const kasRows = kasBulan.map((k) => ({
    Tanggal: k.tanggal,
    Rekening: k.nama_bank || k.rekening_id,
    Tipe: k.tipe,
    Kategori: k.kategori,
    Nominal_Rp: k.nominal,
    Modul: k.referensi_modul,
    Keterangan: k.keterangan,
    Oleh: k.created_by_name || '-',
  }));

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(
      kasRows.length > 0
        ? kasRows
        : [{ Info: `Tidak ada transaksi arus kas pada ${NAMA_BULAN[bulan - 1]} ${tahun}` }]
    );
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-Keuangan-PT-SMSI-${NAMA_BULAN[bulan - 1]}-${tahun}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const wb = XLSX.utils.book_new();

  const rekRows = data.rekening.map((r) => ({
    Bank_Kas: r.nama_bank,
    Nomor_Rekening: r.nomor_rekening,
    Saldo_Awal_Rp: r.saldo_awal,
    Saldo_Berjalan_Rp: r.saldo_berjalan,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rekRows), 'Saldo Rekening');

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      kasRows.length > 0 ? kasRows : [{ Info: 'Belum ada transaksi pada periode ini' }]
    ),
    'Arus Kas'
  );

  const expRows = expBulan.map((e) => ({
    Tanggal: e.tanggal,
    Kategori: e.kategori,
    Uraian: e.uraian,
    Lokasi_Proyek: e.lokasi_proyek,
    Nominal_Rp: e.nominal,
    Status: e.status,
    Pengaju: e.created_by_name,
    Disetujui_Oleh: e.approved_by_name || '-',
    Catatan: e.catatan_approval || '-',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      expRows.length > 0 ? expRows : [{ Info: 'Belum ada pengajuan pengeluaran pada periode ini' }]
    ),
    'Pengeluaran'
  );

  const mbRows = makanBulan.map((m) => ({
    Tanggal: m.tanggal,
    Karyawan: m.nama_karyawan,
    Jenis: m.jenis,
    Nominal_Rp: m.nominal,
    Lokasi_Proyek: m.lokasi_proyek,
    Status_Bayar: m.status_bayar,
    Keterangan: m.keterangan,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(mbRows.length > 0 ? mbRows : [{ Info: 'Belum ada data makan & BBM' }]),
    'Makan & BBM'
  );

  const piuRows = data.piutang.map((p) => ({
    Invoice: p.nomor_invoice,
    Pihak: p.nama_pihak,
    Proyek: p.proyek,
    Total_Rp: p.total_piutang,
    Terbayar_Rp: p.terbayar,
    Sisa_Rp: p.sisa_piutang,
    Jatuh_Tempo: p.jatuh_tempo,
    Status: p.status,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(piuRows), 'Piutang');

  XLSX.writeFile(wb, `Laporan-Keuangan-PT-SMSI-${NAMA_BULAN[bulan - 1]}-${tahun}.xlsx`);
}

export async function exportLaporanBulananPdf(data: AppDataset, bulan: number, tahun: number) {
  const { jsPDF } = await import('jspdf');
  const prefix = `${tahun}-${String(bulan).padStart(2, '0')}`;
  const kasBulan = data.arus_kas.filter((k) => k.tanggal.startsWith(prefix));
  const totalKas = data.rekening.reduce((s, r) => s + r.saldo_berjalan, 0);
  const kasMasuk = kasBulan
    .filter((k) => k.tipe === 'MASUK')
    .reduce((s, k) => s + k.nominal, 0);
  const kasKeluar = kasBulan
    .filter((k) => k.tipe === 'KELUAR')
    .reduce((s, k) => s + k.nominal, 0);
  const totalPiutang = data.piutang.reduce((s, p) => s + p.sisa_piutang, 0);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(122, 0, 0);
  doc.rect(14, 14, 182, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text('PT Sentosa Makmur Sejahtera Indonesia (PT SMSI)', 20, 23);
  doc.setFontSize(9.5);
  doc.text(`Laporan Keuangan & Operasional Vendor PLN · Periode: ${NAMA_BULAN[bulan - 1]} ${tahun}`, 20, 31);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text('Ringkasan Saldo & Arus Kas Periode', 14, 46);

  doc.setFontSize(10);
  const summaryLines = [
    `Total Saldo Kas & Bank : ${formatRupiah(totalKas)}`,
    `Kas Masuk Bulan Ini    : ${formatRupiah(kasMasuk)}`,
    `Kas Keluar Bulan Ini   : ${formatRupiah(kasKeluar)}`,
    `Total Piutang Berjalan : ${formatRupiah(totalPiutang)}`,
  ];
  summaryLines.forEach((line, idx) => {
    doc.text(line, 14, 54 + idx * 6);
  });

  doc.setFontSize(11);
  doc.text('Daftar Rekening Perusahaan', 14, 84);
  doc.setFontSize(9);
  data.rekening.slice(0, 6).forEach((rek, idx) => {
    doc.text(
      `${idx + 1}. ${rek.nama_bank} (${rek.nomor_rekening}) - ${formatRupiah(rek.saldo_berjalan)}`,
      14,
      91 + idx * 5.5
    );
  });

  const startKasY = 95 + Math.min(data.rekening.length, 6) * 5.5 + 8;
  doc.setFontSize(11);
  doc.text(`Transaksi Arus Kas (${kasBulan.length} entri)`, 14, startKasY);
  doc.setFontSize(8.5);
  kasBulan.slice(0, 18).forEach((item, idx) => {
    const y = startKasY + 7 + idx * 5.5;
    if (y > 265) return;
    const label = `${item.tanggal} | ${item.tipe} | ${item.kategori} | ${formatRupiah(item.nominal)}`;
    doc.text(label.slice(0, 95), 14, y);
  });

  doc.setFontSize(9);
  doc.text('Disahkan Oleh: Direktur Utama (PT Sentosa Makmur Sejahtera Indonesia)', 14, 280);

  doc.save(`Laporan-Keuangan-PT-SMSI-${NAMA_BULAN[bulan - 1]}-${tahun}.pdf`);
}

export async function exportLaporanGabunganDivisiExcel(data: AppDataset) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const proyekRows = (data.proyek || []).map((p) => {
    const subs = p.sub_pekerjaan || [];
    const totalBobot = subs.reduce((s, x) => s + (x.bobot_persen || 0), 0);
    const avgPct =
      totalBobot > 0
        ? Math.round(
            subs.reduce((s, x) => s + (x.progres_persen || 0) * (x.bobot_persen || 0), 0) /
              totalBobot
          )
        : 0;
    return {
      Kode: p.kode_proyek,
      Nama_Proyek: p.nama_proyek,
      Klien: p.klien,
      Lokasi: p.lokasi,
      Nilai_Kontrak_Rp: p.nilai_kontrak,
      Dana_Terpakai_Rp: p.dana_terpakai,
      Sisa_Anggaran_Rp: Math.max(0, p.nilai_kontrak - p.dana_terpakai),
      Progres_Persen: avgPct,
      Status: p.status,
    };
  });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(proyekRows.length > 0 ? proyekRows : [{ Info: 'Belum ada proyek' }]),
    'Proyek'
  );

  const kasRows = (data.arus_kas || []).map((k) => ({
    Tanggal: k.tanggal,
    Bank: k.nama_bank || k.rekening_id,
    Tipe: k.tipe,
    Kategori: k.kategori,
    Nominal_Rp: k.nominal,
    Keterangan: k.keterangan,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(kasRows.length > 0 ? kasRows : [{ Info: 'Belum ada arus kas' }]),
    'Arus Kas'
  );

  const pengajuanRows = (data.pengajuan_alat || []).map((a) => ({
    Kode: a.kode_pengajuan,
    Tanggal: a.tanggal,
    Nama_Alat: a.nama_alat,
    Qty: a.qty,
    Satuan: a.satuan,
    Total_Estimasi_Rp: a.total_estimasi,
    Prioritas: a.prioritas,
    Status: a.status,
    Pengaju: a.diajukan_oleh,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(pengajuanRows.length > 0 ? pengajuanRows : [{ Info: 'Kosong' }]),
    'Pengajuan Alat'
  );

  const invRows = (data.inventaris_fasilitas || []).map((i) => ({
    Kode: i.kode_inventaris,
    Nama_Item: i.nama_item,
    Kategori: i.kategori,
    Lokasi: i.lokasi,
    Jumlah: i.jumlah,
    Kondisi: i.kondisi,
    Terakhir_Dicek: i.terakhir_dicek,
    Jadwal_Cek_Berikutnya: i.jadwal_cek_berikutnya,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(invRows.length > 0 ? invRows : [{ Info: 'Kosong' }]),
    'Inventaris'
  );

  const armadaRows = (data.armada || []).map((u) => ({
    Kode: u.kode_unit,
    Nama_Unit: u.nama_unit,
    Kategori: u.kategori_armada || u.jenis,
    Plat_Nomor: u.plat_nomor,
    Driver_Pemegang: u.driver_aktif || u.pemegang,
    Kondisi: u.kondisi,
    Oli_Mesin_Terakhir: u.tgl_ganti_oli_mesin || '-',
    Oli_Gardan_Terakhir: u.tgl_ganti_oli_gardan || '-',
    Ban_Terakhir: u.tgl_ganti_ban || '-',
    Kondisi_Crane: u.punya_crane ? u.kondisi_crane || 'Normal' : '-',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(armadaRows.length > 0 ? armadaRows : [{ Info: 'Kosong' }]),
    '12 Armada'
  );

  const ladenRows = (data.laporan_laden || []).map((l) => ({
    Tanggal: l.tanggal,
    Waktu: l.waktu,
    Proyek: l.nama_proyek,
    Sub_Pekerjaan: l.nama_sub,
    Progres_Persen: l.progres_persen,
    Pelapor: l.pelapor_nama,
    Catatan: l.catatan,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(ladenRows.length > 0 ? ladenRows : [{ Info: 'Kosong' }]),
    'Laporan Laden'
  );

  const absRows = (data.absensi || []).slice(0, 100).map((a) => ({
    Tanggal: a.tanggal,
    Karyawan: a.nama_karyawan,
    Masuk: a.jam_masuk ? `${formatJamWib(a.jam_masuk)} WIB` : '-',
    Pulang: a.jam_pulang ? `${formatJamWib(a.jam_pulang)} WIB` : '-',
    Status: a.status_masuk || a.status || '-',
    Lokasi: a.lokasi_masuk || a.lokasi || '-',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(absRows.length > 0 ? absRows : [{ Info: 'Kosong' }]),
    'Absensi'
  );

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Laporan-Gabungan-Seluruh-Divisi-PT-SMSI-${stamp}.xlsx`);
}

export async function exportLaporanGabunganDivisiPdf(data: AppDataset) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const stamp = new Date().toISOString().slice(0, 10);

  doc.setFillColor(15, 23, 42);
  doc.rect(14, 14, 182, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('PT Sentosa Makmur Sejahtera Indonesia (PT SMSI)', 20, 23);
  doc.setFontSize(9.5);
  doc.text(`Laporan Gabungan Seluruh Divisi · Dicetak: ${stamp}`, 20, 31);

  const totalNilai = (data.proyek || []).reduce((s, p) => s + (p.nilai_kontrak || 0), 0);
  const totalDana = (data.proyek || []).reduce((s, p) => s + (p.dana_terpakai || 0), 0);
  const totalKas = (data.rekening || []).reduce((s, r) => s + r.saldo_berjalan, 0);
  const totalPiutang = (data.piutang || []).reduce((s, p) => s + p.sisa_piutang, 0);
  const activeMandor = (data.rotasi_mandor?.anggota || []).find((a) => a.is_mandor_aktif);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text('Ringkasan Eksekutif Multi-Divisi', 14, 46);
  doc.setFontSize(9.5);
  const lines = [
    `Total Nilai Proyek      : ${formatRupiah(totalNilai)} (${(data.proyek || []).length} Proyek)`,
    `Total Dana Terpakai     : ${formatRupiah(totalDana)}`,
    `Sisa Anggaran Proyek    : ${formatRupiah(Math.max(0, totalNilai - totalDana))}`,
    `Total Saldo Kas & Bank  : ${formatRupiah(totalKas)}`,
    `Total Piutang Berjalan  : ${formatRupiah(totalPiutang)}`,
    `Mandor Aktif Hari Ini   : ${activeMandor ? activeMandor.nama : '-'}`,
    `Total Armada Dipantau   : ${(data.armada || []).length} Unit`,
    `Pengajuan Alat Aktif    : ${(data.pengajuan_alat || []).filter((a) => a.status === 'Menunggu Persetujuan').length} Menunggu`,
    `Laporan Laden Masuk     : ${(data.laporan_laden || []).length} Laporan`,
  ];
  lines.forEach((line, idx) => doc.text(line, 14, 54 + idx * 5.8));

  let y = 114;
  doc.setFontSize(11);
  doc.text('Daftar Proyek Aktif', 14, y);
  y += 6;
  doc.setFontSize(8.5);
  (data.proyek || []).slice(0, 8).forEach((p) => {
    if (y > 265) return;
    doc.text(
      `${p.kode_proyek} | ${p.nama_proyek.slice(0, 38)} | Kontrak ${formatRupiah(p.nilai_kontrak)} | ${p.status}`,
      14,
      y
    );
    y += 5.2;
  });

  y += 6;
  if (y < 245) {
    doc.setFontSize(11);
    doc.text('Ringkasan 12 Armada Operasional', 14, y);
    y += 6;
    doc.setFontSize(8.2);
    (data.armada || []).slice(0, 12).forEach((u) => {
      if (y > 272) return;
      doc.text(
        `${u.kode_unit} | ${u.nama_unit.slice(0, 34)} | ${u.plat_nomor} | Kondisi: ${u.kondisi}${u.punya_crane ? ` (Crane: ${u.kondisi_crane || 'Normal'})` : ''}`,
        14,
        y
      );
      y += 4.8;
    });
  }

  doc.setFontSize(8.5);
  doc.text('Dokumen resmi terpadu PT SMSI — Disusun oleh Admin Kantor / Direktur Utama', 14, 282);
  doc.save(`Laporan-Gabungan-Seluruh-Divisi-PT-SMSI-${stamp}.pdf`);
}
