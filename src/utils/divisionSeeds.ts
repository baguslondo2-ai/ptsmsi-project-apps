import type {
  AlatDibawaLog,
  InventarisFasilitas,
  LaporanLaden,
  ManifestKeberangkatan,
  PengajuanAlat,
  Proyek,
  RotasiMandorState,
} from '../types';

export function createInitialProyekList(): Proyek[] {
  // Tidak ada data proyek dummy miliaran rupiah — seluruh proyek berasal murni dari database Supabase
  return [];
}

export function createInitialPengajuanAlat(): PengajuanAlat[] {
  // Tidak ada data dummy pengajuan alat — seluruh data berasal murni dari database Supabase
  return [];
}

export function createInitialInventarisFasilitas(): InventarisFasilitas[] {
  // Tidak ada data inventaris/fasilitas dummy — seluruh data berasal murni dari database Supabase
  return [];
}

export function createInitialRotasiMandor(): RotasiMandorState {
  const now = new Date().toISOString();
  return {
    nama_tim: 'Tim Lapangan PT SMSI',
    anggota: [],
    riwayat: [],
    penugasan_harian: {},
    updated_at: now,
  };
}

export function createInitialLaporanLaden(): LaporanLaden[] {
  return [];
}

export function createInitialManifestKeberangkatan(): ManifestKeberangkatan[] {
  // Tidak ada data manifest dummy — seluruh manifest berasal murni dari input driver di database
  return [];
}

export function createInitialAlatDibawa(): AlatDibawaLog[] {
  // Tidak ada data alat dibawa dummy — seluruh log berasal murni dari input lapangan
  return [];
}
