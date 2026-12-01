// The icon of each kind of entry (kept small: Home and lists use it without the entry form).
import { ClipboardCheck, Disc3, Hammer, ShieldCheck, Wrench, type LucideIcon } from 'lucide-react';
import type { EntryKind } from '@/domain/carEntries';

export const ENTRY_ICONS: Record<EntryKind, LucideIcon> = {
  service: Wrench,
  inspection: ClipboardCheck,
  insurance: ShieldCheck,
  tyres: Disc3,
  repair: Hammer,
};
