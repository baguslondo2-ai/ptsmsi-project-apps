import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, BellRing, CheckCircle2, Download, Info, X } from 'lucide-react';
import type { NotifikasiSistem, UserRole } from '../types';
import { formatWaktu } from '../utils/format';
import {
  getNotificationPermission,
  requestOsNotificationPermission,
  showOsNotification,
  type PushPermissionState,
} from '../utils/pushNotifications';

interface NotificationCenterProps {
  role: UserRole;
  notifications: NotifikasiSistem[];
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  role,
  notifications,
}) => {
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<PushPermissionState>(() =>
    getNotificationPermission()
  );
  const [readIds, setReadIds] = useState<string[]>([]);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  useEffect(() => {
    setPermission(getNotificationPermission());
  }, []);

  const relevant = useMemo(() => {
    return notifications
      .filter((n) => n.target_roles.length === 0 || n.target_roles.includes(role))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }, [notifications, role]);

  const unreadCount = useMemo(
    () => relevant.filter((n) => !n.is_read && !readIds.includes(n.id)).length,
    [relevant, readIds]
  );

  const handleEnablePush = async () => {
    const res = await requestOsNotificationPermission();
    setPermission(res);
    if (res === 'granted') {
      await showOsNotification({
        title: 'Notifikasi PT SMSI Aktif',
        body: 'Peringatan H-7 armada, kondisi crane, dan progres proyek akan muncul di jendela notifikasi perangkat Anda.',
        tag: 'ptsmsi-permission-ok',
        force: true,
      });
      setTestFeedback('Notifikasi jendela HP/Laptop berhasil diaktifkan.');
    } else if (res === 'denied') {
      setTestFeedback('Izin notifikasi diblokir browser. Aktifkan di pengaturan situs browser.');
    } else {
      setTestFeedback('Browser ini tidak mendukung Web Notification API.');
    }
  };

  const handleSendTest = async () => {
    if (permission !== 'granted') {
      await handleEnablePush();
      return;
    }
    const ok = await showOsNotification({
      title: 'Uji Notifikasi PT SMSI (H-7 Armada)',
      body: 'Notifikasi sistem berjalan normal di HP / Laptop Anda.',
      tag: 'ptsmsi-test-notification',
      force: true,
    });
    setTestFeedback(
      ok
        ? 'Notifikasi uji dikirim ke jendela HP/Laptop Anda.'
        : 'Gagal menampilkan notifikasi OS.'
    );
  };

  const markAllRead = () => {
    setReadIds(relevant.map((n) => n.id));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="no-print btn-neu relative min-h-[38px] min-w-[38px] px-2.5 py-1.5 !rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer shrink-0"
        title="Notifikasi Sistem & Push HP/Laptop"
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
      >
        {permission === 'granted' ? (
          <BellRing className={`w-4 h-4 shrink-0 ${unreadCount > 0 ? 'text-amber-300' : 'text-[#F8FAFC]'}`} />
        ) : (
          <Bell className={`w-4 h-4 shrink-0 ${unreadCount > 0 ? 'text-amber-300' : 'text-[#F8FAFC]'}`} />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold font-mono-num flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="silver-frame-3d w-full max-w-lg max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="neu-surface p-5 flex flex-col gap-4 max-h-[85vh] overflow-hidden">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BellRing className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-[#F8FAFC]">
                      Pusat Notifikasi Real-Time
                    </h3>
                    <p className="text-[11px] text-[#94A3B8]">
                      Status izin HP/Laptop:{' '}
                      <span
                        className={
                          permission === 'granted'
                            ? 'text-[#22C55E] font-bold'
                            : permission === 'denied'
                              ? 'text-[#EF4444] font-bold'
                              : 'text-amber-300 font-bold'
                        }
                      >
                        {permission === 'granted'
                          ? 'Aktif'
                          : permission === 'denied'
                            ? 'Diblokir'
                            : permission === 'unsupported'
                              ? 'Tidak Didukung'
                              : 'Belum Diaktifkan'}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn-neu p-2 cursor-pointer"
                  aria-label="Tutup panel notifikasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {permission !== 'granted' ? (
                  <button
                    type="button"
                    onClick={handleEnablePush}
                    className="btn-silver-neu-3d px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>Aktifkan Notifikasi HP / Laptop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendTest}
                    className="btn-neu px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-[#22C55E]" />
                    <span>Uji Pop-up Notifikasi OS</span>
                  </button>
                )}
                {relevant.length > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="btn-neu px-3 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Tandai Semua Dibaca
                  </button>
                )}
              </div>

              {testFeedback && (
                <div className="neu-inset px-3 py-2 text-[11px] font-semibold text-[#CBD5E1] flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                  <span>{testFeedback}</span>
                </div>
              )}

              <div className="overflow-y-auto space-y-2.5 pr-1">
                {relevant.length === 0 ? (
                  <div className="neu-inset p-6 text-center text-xs text-[#94A3B8]">
                    Belum ada notifikasi peringatan untuk peran Anda.
                  </div>
                ) : (
                  relevant.map((n) => {
                    const isRead = n.is_read || readIds.includes(n.id);
                    return (
                      <div
                        key={n.id}
                        className={`neu-inset p-3.5 border ${
                          n.severity === 'critical'
                            ? 'border-[#EF4444]/40'
                            : n.severity === 'warning'
                              ? 'border-amber-400/35'
                              : 'border-slate-400/20'
                        } ${isRead ? 'opacity-70' : ''}`}
                      >
                        <div className="flex items-start gap-2.5">
                          {n.severity === 'critical' || n.severity === 'warning' ? (
                            <AlertTriangle
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                n.severity === 'critical' ? 'text-[#EF4444]' : 'text-amber-300'
                              }`}
                            />
                          ) : (
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#CBD5E1]" />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-bold text-[#F8FAFC] leading-snug">
                              {n.judul}
                            </p>
                            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                              {n.pesan}
                            </p>
                            {n.file_url && (
                              <div className="pt-1">
                                <a
                                  href={n.file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={n.file_nama || 'Surat_Jalan_Scan.pdf'}
                                  className="btn-silver-neu-3d min-h-[32px] px-3 py-1 !rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 shrink-0" />
                                  <span>{n.file_nama || 'Unduh PDF Surat Jalan'}</span>
                                </a>
                              </div>
                            )}
                            <p className="text-[10px] text-slate-500 font-mono-num">
                              {n.created_at ? formatWaktu(n.created_at) : ''}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
