import React from 'react';
import {
  isFullAccessRole,
  type AppDataset,
  type UserProfile,
} from '../../types';
import { AlatDibawaPanel } from '../AlatDibawaPanel';
import { DirectorPersetujuanView } from '../DirectorPersetujuanView';

interface GudangPengajuanModuleProps {
  token: string;
  user: UserProfile;
  data: AppDataset;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const GudangPengajuanModule: React.FC<GudangPengajuanModuleProps> = ({
  token,
  user,
  data,
  onRefresh,
  onNotify,
}) => {
  const showAlatDibawa = user.role !== 'driver';

  return (
    <div className="space-y-6">
      <DirectorPersetujuanView
        token={token}
        data={data}
        user={user}
        onRefresh={onRefresh}
        onNotify={onNotify}
      />

      {showAlatDibawa && (
        <AlatDibawaPanel
          data={data}
          token={token}
          mode={isFullAccessRole(user.role) || user.role === 'kepala_gudang' ? 'kepala_gudang' : 'readonly'}
          title="Konfirmasi Keluar-Masuk Alat Lapangan (Input Laden)"
          subtitle="Kepala Gudang dapat mengonfirmasi alat keluar proyek dan mencatat pengembalian."
          onRefresh={onRefresh}
          onToast={(type, text) => onNotify(text, type === 'error' ? 'error' : 'success')}
        />
      )}
    </div>
  );
};
