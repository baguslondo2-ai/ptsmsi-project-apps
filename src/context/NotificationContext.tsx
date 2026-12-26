import React, { createContext, useContext } from 'react';
import type { NotifikasiSistem, UserRole } from '../types';

interface NotificationContextValue {
  role: UserRole;
  notifications: NotifikasiSistem[];
}

const NotificationContext = createContext<NotificationContextValue>({
  role: 'karyawan_lapangan',
  notifications: [],
});

export const NotificationProvider: React.FC<{
  role: UserRole;
  notifications: NotifikasiSistem[];
  children: React.ReactNode;
}> = ({ role, notifications, children }) => (
  <NotificationContext.Provider value={{ role, notifications }}>
    {children}
  </NotificationContext.Provider>
);

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext);
}
