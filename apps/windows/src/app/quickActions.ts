import { ScrollText, ArrowDownLeft, ArrowUpRight, Boxes, FileText, Receipt, Scale, ShoppingCart, Users, type LucideIcon } from 'lucide-react';
import type { Permission } from '@/core/types';

export interface QuickAction { key: string; icon: LucideIcon; to: string; perm: Permission }

/** "+ Yeni" menüsü ve Genel Bakış hızlı işlemleri. `to`, ilgili sayfada `?new=` ile diyalog açar. */
export const QUICK_ACTIONS: QuickAction[] = [
  { key: 'salesInvoice', icon: FileText, to: '/invoices/new?type=sales', perm: 'invoice.write' },
  { key: 'purchaseInvoice', icon: ShoppingCart, to: '/invoices/new?type=purchase', perm: 'invoice.write' },
  { key: 'collection', icon: ArrowDownLeft, to: '/cash-bank?new=in', perm: 'finance.write' },
  { key: 'payment', icon: ArrowUpRight, to: '/cash-bank?new=out', perm: 'finance.write' },
  { key: 'expense', icon: Receipt, to: '/income-expense?new=1', perm: 'finance.write' },
  { key: 'cheque', icon: ScrollText, to: '/cheques-notes?new=in', perm: 'finance.write' },
  { key: 'debt', icon: Scale, to: '/debts?new=1', perm: 'invoice.write' },
  { key: 'party', icon: Users, to: '/parties?new=1', perm: 'party.write' },
  { key: 'product', icon: Boxes, to: '/stock?new=1', perm: 'stock.write' },
];
