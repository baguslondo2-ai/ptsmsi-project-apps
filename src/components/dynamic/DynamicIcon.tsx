import React from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  Layers,
  LayoutDashboard,
  Link as LinkIcon,
  MapPin,
  MessageCircle,
  Package,
  Receipt,
  Settings,
  Shield,
  Sliders,
  Star,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import type { DynamicIconKey } from '../../types/dynamicConfig';

export const DYNAMIC_ICON_MAP: Record<
  DynamicIconKey,
  React.ComponentType<{ className?: string }>
> = {
  LayoutDashboard,
  Briefcase,
  TrendingUp,
  ClipboardCheck,
  Wallet,
  FileText,
  Package,
  CheckCircle2,
  Users,
  Truck,
  Receipt,
  Shield,
  MapPin,
  Wrench,
  Sliders,
  Layers,
  Star,
  Bell,
  Database,
  Zap,
  Link: LinkIcon,
  MessageCircle,
  BarChart3,
  Settings,
};

export function getDynamicIcon(key?: string): React.ComponentType<{ className?: string }> {
  if (!key) return Layers;
  return DYNAMIC_ICON_MAP[key as DynamicIconKey] || Layers;
}
