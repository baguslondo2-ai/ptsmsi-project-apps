-- Skema Database PostgreSQL / Supabase untuk Sistem Manajemen Keuangan & Operasional PT SMSI
-- Jalankan script ini pada SQL Editor Supabase saat deployment produksi.

CREATE TYPE user_role AS ENUM (
  'direktur_utama',
  'direktur_teknik',
  'direktur_keuangan',
  'admin_kantor',
  'kepala_gudang',
  'staf_gudang',
  'kepala_mandor',
  'mandor',
  'laden',
  'karyawan_lapangan',
  'driver'
);
CREATE TYPE arus_kas_tipe AS ENUM ('MASUK', 'KELUAR');
CREATE TYPE pengeluaran_status AS ENUM ('Diajukan', 'Disetujui', 'Ditolak', 'Dibayar');
CREATE TYPE piutang_status AS ENUM ('Belum Lunas', 'Lunas Sebagian', 'Lunas');

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  nama_lengkap TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'karyawan_lapangan',
  jabatan TEXT NOT NULL DEFAULT '',
  status_akun TEXT NOT NULL DEFAULT 'aktif',
  foto_profil_url TEXT,
  password_plain TEXT DEFAULT 'Smsi2026!',
  izin_modul JSONB DEFAULT '["all"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lepaskan paksaan foreign key ke auth.users sementara agar Admin Kantor bisa langsung CRUD user & password secara instan di tabel profiles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Pastikan kolom password_plain, status_akun, dan izin_modul tersedia
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_plain TEXT DEFAULT 'Smsi2026!',
  ADD COLUMN IF NOT EXISTS status_akun TEXT DEFAULT 'aktif',
  ADD COLUMN IF NOT EXISTS izin_modul JSONB DEFAULT '["all"]'::jsonb;

-- Perbarui aturan (check constraint) kolom role agar mengizinkan seluruh 11 peran RBAC
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN (
    'direktur_utama', 'direktur_teknik', 'direktur_keuangan', 'admin_kantor',
    'kepala_gudang', 'staf_gudang', 'kepala_mandor', 'mandor',
    'laden', 'karyawan_lapangan', 'driver',
    'admin_aplikasi', 'direktur', 'admin_keuangan', 'supervisor', 'staff_gudang', 'hrd', 'karyawan'
  ));

CREATE TABLE IF NOT EXISTS public.rbac_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.rekening (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_bank TEXT NOT NULL,
  nomor_rekening TEXT NOT NULL,
  saldo_awal NUMERIC(18,2) NOT NULL DEFAULT 0,
  saldo_berjalan NUMERIC(18,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.arus_kas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  rekening_id UUID NOT NULL REFERENCES public.rekening(id),
  tipe arus_kas_tipe NOT NULL,
  kategori TEXT NOT NULL,
  nominal NUMERIC(18,2) NOT NULL CHECK (nominal > 0),
  keterangan TEXT NOT NULL DEFAULT '',
  referensi_modul TEXT NOT NULL DEFAULT 'Manual',
  referensi_id UUID,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.kategori_pengeluaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL UNIQUE,
  deskripsi TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.pengeluaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  kategori TEXT NOT NULL,
  uraian TEXT NOT NULL,
  lokasi_proyek TEXT NOT NULL,
  nominal NUMERIC(18,2) NOT NULL CHECK (nominal > 0),
  status pengeluaran_status NOT NULL DEFAULT 'Diajukan',
  catatan_approval TEXT,
  rekening_id UUID REFERENCES public.rekening(id),
  foto_nota_url TEXT,
  created_by UUID REFERENCES public.profiles(id),
  approved_by UUID REFERENCES public.profiles(id),
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.karyawan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nik TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  jabatan TEXT NOT NULL,
  divisi TEXT NOT NULL,
  no_hp TEXT NOT NULL DEFAULT '',
  gaji_pokok NUMERIC(18,2) NOT NULL DEFAULT 0,
  status_aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.makan_bbm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  karyawan_id UUID NOT NULL REFERENCES public.karyawan(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('Uang Makan', 'BBM', 'Uang Makan & BBM')),
  nominal NUMERIC(18,2) NOT NULL CHECK (nominal > 0),
  lokasi_proyek TEXT NOT NULL,
  keterangan TEXT NOT NULL DEFAULT '',
  foto_nota_url TEXT,
  rekening_id UUID REFERENCES public.rekening(id),
  status_bayar TEXT NOT NULL DEFAULT 'Dicatat',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.material (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_material TEXT NOT NULL UNIQUE,
  nama_material TEXT NOT NULL,
  satuan TEXT NOT NULL,
  stok_saat_ini NUMERIC(14,2) NOT NULL DEFAULT 0,
  stok_minimum NUMERIC(14,2) NOT NULL DEFAULT 0,
  harga_satuan_terakhir NUMERIC(18,2) NOT NULL DEFAULT 0,
  lokasi_gudang TEXT NOT NULL DEFAULT 'Gudang Utama PT SMSI',
  foto_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.material_transaksi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  material_id UUID NOT NULL REFERENCES public.material(id),
  tipe TEXT NOT NULL CHECK (tipe IN ('PEMBELIAN', 'PEMAKAIAN', 'PENJUALAN_SISA')),
  qty NUMERIC(14,2) NOT NULL CHECK (qty > 0),
  harga_satuan NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_nilai NUMERIC(18,2) NOT NULL DEFAULT 0,
  proyek_jaringan TEXT NOT NULL DEFAULT '',
  pembeli_supplier TEXT NOT NULL DEFAULT '',
  rekening_id UUID REFERENCES public.rekening(id),
  keterangan TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.armada (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_unit TEXT NOT NULL UNIQUE,
  nama_unit TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('Kendaraan Operasional', 'Alat Kerja Jaringan')),
  plat_nomor TEXT NOT NULL DEFAULT '-',
  pemegang TEXT NOT NULL DEFAULT '',
  kondisi TEXT NOT NULL DEFAULT 'Baik',
  foto_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.servis_armada (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  armada_id UUID NOT NULL REFERENCES public.armada(id),
  jenis_servis TEXT NOT NULL,
  bengkel_vendor TEXT NOT NULL,
  biaya NUMERIC(18,2) NOT NULL CHECK (biaya >= 0),
  keterangan TEXT NOT NULL DEFAULT '',
  foto_nota_url TEXT,
  rekening_id UUID REFERENCES public.rekening(id),
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payroll (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bulan INT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun INT NOT NULL,
  karyawan_id UUID NOT NULL REFERENCES public.karyawan(id),
  gaji_pokok NUMERIC(18,2) NOT NULL DEFAULT 0,
  lembur NUMERIC(18,2) NOT NULL DEFAULT 0,
  tunjangan NUMERIC(18,2) NOT NULL DEFAULT 0,
  potongan NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_bersih NUMERIC(18,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Disetujui', 'Dibayar')),
  rekening_id UUID REFERENCES public.rekening(id),
  dibayar_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.piutang (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  nama_pihak TEXT NOT NULL,
  nomor_invoice TEXT NOT NULL,
  proyek TEXT NOT NULL,
  total_piutang NUMERIC(18,2) NOT NULL CHECK (total_piutang > 0),
  terbayar NUMERIC(18,2) NOT NULL DEFAULT 0,
  sisa_piutang NUMERIC(18,2) NOT NULL,
  jatuh_tempo DATE NOT NULL,
  status piutang_status NOT NULL DEFAULT 'Belum Lunas',
  keterangan TEXT NOT NULL DEFAULT '',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id UUID REFERENCES public.profiles(id),
  user_name TEXT NOT NULL,
  user_role user_role NOT NULL,
  aksi TEXT NOT NULL,
  modul TEXT NOT NULL,
  entitas_id TEXT NOT NULL,
  ringkasan TEXT NOT NULL,
  detail TEXT
);

-- Trigger otomatis update saldo rekening ketika transaksi arus_kas masuk/keluar
CREATE OR REPLACE FUNCTION public.sync_saldo_rekening()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    IF NEW.tipe = 'MASUK' THEN
      UPDATE public.rekening SET saldo_berjalan = saldo_berjalan + NEW.nominal WHERE id = NEW.rekening_id;
    ELSE
      UPDATE public.rekening SET saldo_berjalan = saldo_berjalan - NEW.nominal WHERE id = NEW.rekening_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_saldo_rekening ON public.arus_kas;
CREATE TRIGGER trg_sync_saldo_rekening
AFTER INSERT ON public.arus_kas
FOR EACH ROW EXECUTE FUNCTION public.sync_saldo_rekening();

-- Aktifkan Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rekening ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arus_kas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengeluaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.karyawan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.makan_bbm ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_transaksi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.armada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.servis_armada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.piutang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.pengaturan_absensi (
  id TEXT PRIMARY KEY DEFAULT 'default',
  jam_masuk TEXT NOT NULL DEFAULT '08:00',
  toleransi_terlambat_menit INT NOT NULL DEFAULT 15,
  jam_pulang TEXT NOT NULL DEFAULT '17:00',
  nama_lokasi TEXT NOT NULL DEFAULT 'Kantor Pusat PT SMSI',
  latitude DOUBLE PRECISION NOT NULL DEFAULT -6.178306,
  longitude DOUBLE PRECISION NOT NULL DEFAULT 106.631889,
  radius_meter INT NOT NULL DEFAULT 150,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS public.absensi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  karyawan_id UUID NOT NULL REFERENCES public.karyawan(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id),
  jam_masuk TEXT,
  jam_pulang TEXT,
  lat_masuk DOUBLE PRECISION,
  lng_masuk DOUBLE PRECISION,
  jarak_masuk_meter INT,
  lat_pulang DOUBLE PRECISION,
  lng_pulang DOUBLE PRECISION,
  jarak_pulang_meter INT,
  mode_simulasi BOOLEAN NOT NULL DEFAULT FALSE,
  status_masuk TEXT CHECK (status_masuk IN ('Tepat Waktu', 'Terlambat')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.kinerja_karyawan (
  karyawan_id UUID PRIMARY KEY REFERENCES public.karyawan(id) ON DELETE CASCADE,
  skor_produktivitas NUMERIC(5,2) NOT NULL DEFAULT 85,
  skor_k3_nota NUMERIC(5,2) NOT NULL DEFAULT 85,
  catatan_penilai TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

CREATE POLICY "Authenticated users read all operational tables" ON public.rekening FOR SELECT TO authenticated USING (true);
CREATE POLICY "Direktur and Admin Keuangan manage rekening" ON public.rekening FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('direktur', 'admin_keuangan')));

-- Izinkan akses baca/tulis dari aplikasi menggunakan anon key (dilindungi RBAC aplikasi)
DROP POLICY IF EXISTS "Authenticated users access" ON public.profiles;
DROP POLICY IF EXISTS "Public app access profiles" ON public.profiles;
CREATE POLICY "Public app access profiles" ON public.profiles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users access rbac" ON public.rbac_settings;
DROP POLICY IF EXISTS "Public app access rbac" ON public.rbac_settings;
CREATE POLICY "Public app access rbac" ON public.rbac_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
