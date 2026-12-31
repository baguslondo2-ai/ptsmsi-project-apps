import React, { useMemo } from 'react';
import { Briefcase } from 'lucide-react';
import {
  type AppDataset,
  type UserProfile,
} from '../../types';
import { FeatureHeader } from '../FeatureHeader';
import { PenambahanPekerjaanPanel } from '../PenambahanPekerjaanPanel';

interface ProyekModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ProyekModule: React.FC<ProyekModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const proyekList = useMemo(() => data.proyek || [], [data.proyek]);

  return (
    <div className="space-y-5">
      <FeatureHeader
        title="Penambahan Pekerjaan"
        subtitle="Pilih kategori pemberi kerja, lengkapi data pelanggan, upload SPK & Gambar, serta kelola Tabel Material PLN secara real-time"
        icon={Briefcase}
        user={user}
      />

      <PenambahanPekerjaanPanel
        token={token}
        user={user}
        proyekList={proyekList}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />
    </div>
  );
};
