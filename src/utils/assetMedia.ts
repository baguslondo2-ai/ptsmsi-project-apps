import armadaPickupImg from '../assets/images/armada_pickup_operasional_1797538812576.jpg';
import armadaToolkitImg from '../assets/images/armada_toolkit_kelistrikan_1797538813167.jpg';
import armadaTrukCraneImg from '../assets/images/armada_truk_crane_1797538813450.jpg';
import materialKabelTicImg from '../assets/images/material_kabel_tic_1797538813307.jpg';
import materialMcbPanelImg from '../assets/images/material_mcb_panel_1797538814036.jpg';
import materialTiangKonektorImg from '../assets/images/material_tiang_konektor_1797538813789.jpg';
import type { Armada, Material } from '../types';

const MEDIA_OVERRIDES_STORAGE_KEY = 'pt_smsi_media_overrides_v1';

interface MediaOverridesMap {
  armada: Record<string, string>;
  material: Record<string, string>;
}

function readMediaOverrides(): MediaOverridesMap {
  if (typeof window === 'undefined') return { armada: {}, material: {} };
  try {
    const raw = window.localStorage.getItem(MEDIA_OVERRIDES_STORAGE_KEY);
    if (!raw) return { armada: {}, material: {} };
    const parsed = JSON.parse(raw) as Partial<MediaOverridesMap>;
    return {
      armada: parsed.armada && typeof parsed.armada === 'object' ? parsed.armada : {},
      material: parsed.material && typeof parsed.material === 'object' ? parsed.material : {},
    };
  } catch {
    return { armada: {}, material: {} };
  }
}

export function saveLocalPhotoOverride(
  kind: 'armada' | 'material',
  code: string,
  url?: string
): void {
  if (typeof window === 'undefined' || !url || !code.trim()) return;
  try {
    const current = readMediaOverrides();
    current[kind][code.trim().toUpperCase()] = url;
    window.localStorage.setItem(MEDIA_OVERRIDES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Abaikan jika storage penuh
  }
}

export function getLocalPhotoOverride(
  kind: 'armada' | 'material',
  code: string
): string | undefined {
  if (!code.trim()) return undefined;
  const current = readMediaOverrides();
  return current[kind][code.trim().toUpperCase()];
}

function isUsableImageUrl(url?: string): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('/uploads/') || trimmed.startsWith('/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    // Abaikan URL domain telanjang seperti https://unsplash.com tanpa path file gambar
    if (parsed.hostname.includes('unsplash.com') && (!parsed.pathname || parsed.pathname === '/')) {
      return false;
    }
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveArmadaImage(unit: Pick<Armada, 'kode_unit' | 'nama_unit' | 'jenis' | 'foto_url'>): string {
  if (isUsableImageUrl(unit.foto_url)) return unit.foto_url;
  const override = getLocalPhotoOverride('armada', unit.kode_unit);
  if (isUsableImageUrl(override)) return override;

  const text = `${unit.kode_unit} ${unit.nama_unit} ${unit.jenis}`.toLowerCase();
  if (text.includes('crane') || text.includes('skylift') || text.includes('truk') || text.includes('truck')) {
    return armadaTrukCraneImg;
  }
  if (
    unit.jenis === 'Alat Kerja Jaringan' ||
    text.includes('tool') ||
    text.includes('alat') ||
    text.includes('tester') ||
    text.includes('ukur') ||
    text.includes('tang')
  ) {
    return armadaToolkitImg;
  }
  return armadaPickupImg;
}

export function resolveMaterialImage(
  mat: Pick<Material, 'kode_material' | 'nama_material' | 'foto_url'>
): string {
  if (isUsableImageUrl(mat.foto_url)) return mat.foto_url;
  const override = getLocalPhotoOverride('material', mat.kode_material);
  if (isUsableImageUrl(override)) return override;

  const text = `${mat.kode_material} ${mat.nama_material}`.toLowerCase();
  if (text.includes('mcb') || text.includes('panel') || text.includes('box') || text.includes('breaker')) {
    return materialMcbPanelImg;
  }
  if (
    text.includes('konektor') ||
    text.includes('piercing') ||
    text.includes('tiang') ||
    text.includes('clamp') ||
    text.includes('bracket') ||
    text.includes('tng') ||
    text.includes('kon')
  ) {
    return materialTiangKonektorImg;
  }
  return materialKabelTicImg;
}
