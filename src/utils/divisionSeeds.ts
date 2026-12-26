import type {
  AlatDibawaLog,
  InventarisFasilitas,
  LaporanLaden,
  ManifestKeberangkatan,
  PengajuanAlat,
  Proyek,
  RotasiMandorState,
} from '../types';

function daysOffset(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

export function createInitialProyekList(): Proyek[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pry-001',
      kode_proyek: 'PRY-PLN-2026-01',
      nama_proyek: 'Pembangunan Jaringan SUTM 20kV Penyulang Merak – Cikokol',
      klien: 'PT PLN (Persero) UP3 Cikokol',
      lokasi: 'Tangerang – Banten',
      nilai_kontrak: 12_500_000_000, // Rp 12,5 Miliar
      dana_terpakai: 6_850_000_000,
      tanggal_mulai: daysOffset(-60),
      target_selesai: daysOffset(90),
      status: 'Berjalan',
      created_by: 'Direktur Utama',
      created_at: now,
      updated_at: now,
      sub_pekerjaan: [
        {
          id: 'sub-001-a',
          proyek_id: 'pry-001',
          nama_sub: 'Survey Topografi & Perizinan Jalur',
          bobot_persen: 10,
          progres_persen: 100,
          anggaran_alokasi: 1_250_000_000,
          dana_terpakai: 1_180_000_000,
          penanggung_jawab: 'Hendra Wijaya (Kepala Mandor)',
          catatan_terakhir: 'Semua titik tiang disetujui UP3 Cikokol.',
          updated_at: now,
          updated_by: 'Hendra Wijaya',
        },
        {
          id: 'sub-001-b',
          proyek_id: 'pry-001',
          nama_sub: 'Pondasi & Pemancangan Tiang Beton 12m',
          bobot_persen: 35,
          progres_persen: 78,
          anggaran_alokasi: 4_375_000_000,
          dana_terpakai: 3_120_000_000,
          penanggung_jawab: 'Tim A (Mandor Aktif)',
          catatan_terakhir: '39 dari 50 tiang selesai dipancang.',
          updated_at: now,
          updated_by: 'Slamet Riyadi (Laden)',
        },
        {
          id: 'sub-001-c',
          proyek_id: 'pry-001',
          nama_sub: 'Penarikan Kabel AAAC 150mm & Travers',
          bobot_persen: 35,
          progres_persen: 45,
          anggaran_alokasi: 4_375_000_000,
          dana_terpakai: 1_950_000_000,
          penanggung_jawab: 'Tim A (Mandor Aktif)',
          catatan_terakhir: 'Stringing segmen 1–2 berjalan lancar.',
          updated_at: now,
          updated_by: 'Slamet Riyadi (Laden)',
        },
        {
          id: 'sub-001-d',
          proyek_id: 'pry-001',
          nama_sub: 'Commissioning & Energize Gardu',
          bobot_persen: 20,
          progres_persen: 15,
          anggaran_alokasi: 2_500_000_000,
          dana_terpakai: 600_000_000,
          penanggung_jawab: 'Ir. Bagus Pratama (Direktur Teknik)',
          catatan_terakhir: 'Pengadaan panel cubical sedang proses kirim.',
          updated_at: now,
          updated_by: 'Ir. Bagus Pratama',
        },
      ],
    },
    {
      id: 'pry-002',
      kode_proyek: 'PRY-PLN-2026-02',
      nama_proyek: 'Rehabilitasi Gardu Induk & SKTM Feeder Cikupa',
      klien: 'PT PLN (Persero) UP3 Cikupa',
      lokasi: 'Cikupa, Kab. Tangerang',
      nilai_kontrak: 8_200_000_000, // Rp 8,2 Miliar
      dana_terpakai: 2_950_000_000,
      tanggal_mulai: daysOffset(-25),
      target_selesai: daysOffset(120),
      status: 'Berjalan',
      created_by: 'Direktur Utama',
      created_at: now,
      updated_at: now,
      sub_pekerjaan: [
        {
          id: 'sub-002-a',
          proyek_id: 'pry-002',
          nama_sub: 'Galian Kabel SKTM & Pipa Pelindung',
          bobot_persen: 40,
          progres_persen: 62,
          anggaran_alokasi: 3_280_000_000,
          dana_terpakai: 1_750_000_000,
          penanggung_jawab: 'Hendra Wijaya (Kepala Mandor)',
          catatan_terakhir: 'Galian jalur utama sepanjang 1,8 km rampung.',
          updated_at: now,
          updated_by: 'Hendra Wijaya',
        },
        {
          id: 'sub-002-b',
          proyek_id: 'pry-002',
          nama_sub: 'Jointing & Terminasi Kabel 20kV',
          bobot_persen: 60,
          progres_persen: 20,
          anggaran_alokasi: 4_920_000_000,
          dana_terpakai: 1_200_000_000,
          penanggung_jawab: 'Tim A (Mandor Aktif)',
          catatan_terakhir: 'Material kit terminasi tiba di gudang utama.',
          updated_at: now,
          updated_by: 'Budi Santoso',
        },
      ],
    },
  ];
}

export function createInitialPengajuanAlat(): PengajuanAlat[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pga-001',
      tanggal: daysOffset(-2),
      kode_pengajuan: 'REQ-ALT-001',
      nama_alat: 'Hydraulic Cable Crimper 240mm²',
      kategori: 'Alat Jaringan',
      qty: 4,
      satuan: 'Unit',
      estimasi_harga_satuan: 8_500_000,
      total_estimasi: 34_000_000,
      proyek_terkait: 'PRY-PLN-2026-01 (Merak – Cikokol)',
      prioritas: 'Mendesak',
      keterangan: 'Dibutuhkan untuk percepatan penarikan kabel AAAC segmen 3.',
      status: 'Menunggu Persetujuan',
      diajukan_oleh: 'Budi Santoso (Kepala Gudang)',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'pga-002',
      tanggal: daysOffset(-5),
      kode_pengajuan: 'REQ-ALT-002',
      nama_alat: 'Earth Grounding Tester Digital',
      kategori: 'Alat Ukur & K3',
      qty: 2,
      satuan: 'Unit',
      estimasi_harga_satuan: 6_250_000,
      total_estimasi: 12_500_000,
      proyek_terkait: 'PRY-PLN-2026-02 (Feeder Cikupa)',
      prioritas: 'Normal',
      keterangan: 'Pengujian resistansi pentanahan gardu.',
      status: 'Disetujui Keuangan',
      diajukan_oleh: 'Budi Santoso (Kepala Gudang)',
      disetujui_oleh: 'Rina Maharani (Direktur Keuangan)',
      created_at: now,
      updated_at: now,
    },
  ];
}

export function createInitialInventarisFasilitas(): InventarisFasilitas[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'inv-001',
      kode_inventaris: 'FAS-GEN-01',
      nama_item: 'Genset Silent 15 kVA Kantor & Workshop',
      kategori: 'Listrik & Genset',
      lokasi: 'Gudang Utama Cikokol',
      jumlah: 1,
      kondisi: 'Baik',
      jadwal_cek_berikutnya: daysOffset(14),
      terakhir_dicek: daysOffset(-16),
      catatan: 'Oli genset dan aki starter normal.',
      petugas: 'Andi Saputra (Staf Gudang)',
      updated_at: now,
    },
    {
      id: 'inv-002',
      kode_inventaris: 'FAS-K3-08',
      nama_item: 'Set Full Body Harness & Helm Listrik 20kV',
      kategori: 'K3 & Safety',
      lokasi: 'Rak K3 Gudang Utama',
      jumlah: 16,
      kondisi: 'Perlu Perawatan',
      jadwal_cek_berikutnya: daysOffset(5),
      terakhir_dicek: daysOffset(-25),
      catatan: '3 unit tali lanyard perlu diganti sebelum pekerjaan tiang minggu depan.',
      petugas: 'Andi Saputra (Staf Gudang)',
      updated_at: now,
    },
    {
      id: 'inv-003',
      kode_inventaris: 'FAS-GDG-03',
      nama_item: 'Rak Heavy Duty Penyimpanan Kabel Drum',
      kategori: 'Gudang',
      lokasi: 'Area Bongkar Muat',
      jumlah: 4,
      kondisi: 'Baik',
      jadwal_cek_berikutnya: daysOffset(30),
      terakhir_dicek: daysOffset(-5),
      catatan: 'Konstruksi baut kokoh.',
      petugas: 'Andi Saputra (Staf Gudang)',
      updated_at: now,
    },
    {
      id: 'inv-004',
      kode_inventaris: 'FAS-ALT-12',
      nama_item: 'Mesin Las Inverter 450A',
      kategori: 'Alat Kerja',
      lokasi: 'Workshop Lapangan',
      jumlah: 2,
      kondisi: 'Rusak',
      jadwal_cek_berikutnya: daysOffset(2),
      terakhir_dicek: daysOffset(-3),
      catatan: '1 unit kipas pendingin mati, sedang menunggu suku cadang.',
      petugas: 'Andi Saputra (Staf Gudang)',
      updated_at: now,
    },
  ];
}

export function createInitialRotasiMandor(): RotasiMandorState {
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  return {
    nama_tim: 'Tim A — Lapangan Jaringan 20kV (8 Orang)',
    anggota: [
      {
        id: 'tm-1',
        nama: 'Joko Susilo',
        email: 'mandor@smsi.co.id',
        keahlian: 'Penarikan SUTM & K3',
        no_hp: '0812-1001-0001',
        is_mandor_aktif: true,
        peran_normal: 'karyawan_lapangan',
        tanggal_ditunjuk: today,
      },
      {
        id: 'tm-2',
        nama: 'Slamet Riyadi',
        email: 'laden@smsi.co.id',
        keahlian: 'Logistik Lapangan & Laporan',
        no_hp: '0812-1001-0002',
        is_mandor_aktif: false,
        peran_normal: 'laden',
      },
      {
        id: 'tm-3',
        nama: 'Ahmad Fauzi',
        email: 'karyawan@smsi.co.id',
        keahlian: 'Teknisi SUTM Senior',
        no_hp: '0812-1001-0003',
        is_mandor_aktif: false,
        peran_normal: 'karyawan_lapangan',
      },
      {
        id: 'tm-4',
        nama: 'Eko Prasetyo',
        email: 'eko.lapangan@smsi.co.id',
        keahlian: 'Pancang Tiang & Crane Helper',
        no_hp: '0812-1001-0004',
        is_mandor_aktif: false,
        peran_normal: 'karyawan_lapangan',
      },
      {
        id: 'tm-5',
        nama: 'Rudi Hartono',
        email: 'rudi.lapangan@smsi.co.id',
        keahlian: 'Terminasi & Jointing Kabel',
        no_hp: '0812-1001-0005',
        is_mandor_aktif: false,
        peran_normal: 'karyawan_lapangan',
      },
      {
        id: 'tm-6',
        nama: 'Heri Gunawan',
        email: 'heri.lapangan@smsi.co.id',
        keahlian: 'Grounding & Gardu Distribusi',
        no_hp: '0812-1001-0006',
        is_mandor_aktif: false,
        peran_normal: 'karyawan_lapangan',
      },
      {
        id: 'tm-7',
        nama: 'Wahyu Hidayat',
        email: 'wahyu.lapangan@smsi.co.id',
        keahlian: 'Stringing Konduktor',
        no_hp: '0812-1001-0007',
        is_mandor_aktif: false,
        peran_normal: 'karyawan_lapangan',
      },
      {
        id: 'tm-8',
        nama: 'Imam Safii',
        email: 'imam.lapangan@smsi.co.id',
        keahlian: 'Pengukuran & Inspeksi Visual',
        no_hp: '0812-1001-0008',
        is_mandor_aktif: false,
        peran_normal: 'laden',
      },
    ],
    riwayat: [
      {
        id: 'rot-init-1',
        tanggal: today,
        nama_tim: 'Tim A — Lapangan Jaringan 20kV (8 Orang)',
        mandor_baru_nama: 'Joko Susilo',
        mandor_sebelumnya_nama: 'Ahmad Fauzi',
        ditunjuk_oleh: 'Hendra Wijaya (Kepala Mandor)',
        catatan: 'Rotasi harian segmen tiang 35–42 Penyulang Merak.',
        created_at: now,
      },
    ],
    updated_at: now,
  };
}

export function createInitialLaporanLaden(): LaporanLaden[] {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return [
    {
      id: 'lpl-001',
      tanggal: today,
      waktu: '10:30 WIB',
      proyek_id: 'pry-001',
      nama_proyek: 'Pembangunan Jaringan SUTM 20kV Penyulang Merak – Cikokol',
      sub_pekerjaan_id: 'sub-001-b',
      nama_sub: 'Pondasi & Pemancangan Tiang Beton 12m',
      progres_persen: 78,
      catatan: '39 tiang beton sudah berdiri tegak, pengecoran pondasi titik 40 sedang berjalan.',
      pelapor_nama: 'Slamet Riyadi',
      pelapor_role: 'laden',
      created_at: now,
    },
    {
      id: 'lpl-002',
      tanggal: daysOffset(-1),
      waktu: '16:15 WIB',
      proyek_id: 'pry-001',
      nama_proyek: 'Pembangunan Jaringan SUTM 20kV Penyulang Merak – Cikokol',
      sub_pekerjaan_id: 'sub-001-c',
      nama_sub: 'Penarikan Kabel AAAC 150mm & Travers',
      progres_persen: 45,
      catatan: 'Stringing segmen 1–2 selesai 45%, kondisi cuaca cerah dan aman K3.',
      pelapor_nama: 'Slamet Riyadi',
      pelapor_role: 'laden',
      created_at: now,
    },
  ];
}

export function createInitialManifestKeberangkatan(): ManifestKeberangkatan[] {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return [
    {
      id: 'mnf-001',
      tanggal: today,
      waktu_berangkat: '07:15 WIB',
      armada_id: 'arm-001',
      nama_armada: 'Truk Crane Hino 500',
      plat_nomor: 'B 9412 SMS',
      driver_nama: 'Dedi Kurniawan',
      mandor_nama: 'Joko Susilo',
      laden_list: ['Slamet Riyadi'],
      karyawan_list: ['Ahmad Fauzi', 'Eko Prasetyo', 'Rudi Hartono'],
      proyek_id: 'pry-001',
      tujuan_proyek: 'Pembangunan Jaringan SUTM 20kV Penyulang Merak – Cikokol',
      status: 'Di Lapangan',
      catatan: 'Muatan tiang beton segmen 40–42 dan perlengkapan stringing.',
      created_by: 'Dedi Kurniawan',
      created_by_role: 'driver',
      created_at: now,
      updated_at: now,
    },
  ];
}

export function createInitialAlatDibawa(): AlatDibawaLog[] {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return [
    {
      id: 'alt-001',
      tanggal: today,
      waktu: '07:20 WIB',
      proyek_id: 'pry-001',
      nama_proyek: 'Pembangunan Jaringan SUTM 20kV Penyulang Merak – Cikokol',
      armada_nama: 'Truk Crane Hino 500 (B 9412 SMS)',
      mandor_nama: 'Joko Susilo',
      pelapor_nama: 'Slamet Riyadi',
      pelapor_role: 'laden',
      items: [
        {
          id: 'alt-item-1',
          nama_alat: 'Hydraulic Cable Crimper 240mm²',
          qty: 2,
          satuan: 'Unit',
          kondisi_awal: 'Baik',
        },
        {
          id: 'alt-item-2',
          nama_alat: 'Chain Hoist / Katrol 3 Ton',
          qty: 2,
          satuan: 'Unit',
          kondisi_awal: 'Baik',
        },
        {
          id: 'alt-item-3',
          nama_alat: 'Set Full Body Harness & Helm 20kV',
          qty: 6,
          satuan: 'Set',
          kondisi_awal: 'Baik',
        },
      ],
      status: 'Keluar di Lapangan',
      catatan: 'Dibawa Tim A untuk pemancangan & stringing tiang 40–42.',
      dikonfirmasi_oleh: 'Budi Santoso (Kepala Gudang)',
      dikonfirmasi_at: now,
      created_at: now,
      updated_at: now,
    },
  ];
}
