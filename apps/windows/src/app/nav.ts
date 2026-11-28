import {
  LayoutDashboard, FileText, Users, Landmark, ArrowLeftRight, FolderKanban, Boxes,
  ScrollText, Sparkles, BarChart3, Scale, Archive, UserCog, Settings, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  key: string;          // tr.json menu.* anahtarı
  path: string;
  icon: LucideIcon;
  /** ertelenen modüller pasif gösterilir (docs/07) */
  disabled?: boolean;
  /** sidebar'da bu öğeden ÖNCE grup başlığı (menuGroup.* anahtarı) */
  group?: string;
}

export const NAV: NavItem[] = [
  { key: 'overview', path: '/overview', icon: LayoutDashboard },
  { key: 'invoices', path: '/invoices', icon: FileText, group: 'commerce' },
  { key: 'parties', path: '/parties', icon: Users },
  { key: 'debts', path: '/debts', icon: Scale },
  { key: 'cashBank', path: '/cash-bank', icon: Landmark, group: 'finance' },
  { key: 'incomeExpense', path: '/income-expense', icon: ArrowLeftRight },
  { key: 'projects', path: '/projects', icon: FolderKanban },
  { key: 'stock', path: '/stock', icon: Boxes, group: 'stock' },
  { key: 'chequesNotes', path: '/cheques-notes', icon: ScrollText },
  { key: 'reports', path: '/reports', icon: BarChart3, group: 'analysis' },
  { key: 'documents', path: '/documents', icon: Archive },
  { key: 'assistant', path: '/assistant', icon: Sparkles },
  { key: 'users', path: '/users', icon: UserCog, group: 'admin' },
  { key: 'settings', path: '/settings', icon: Settings },
];
