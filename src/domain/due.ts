// What's due next on our cars (docs/PLAN.md §14, R7-4): the newest entry of each kind says when the next one is
// due — a service at a mileage and/or a date, the next tyre swap; an inspection or insurance when it stops being valid.
//   overdue  the day has passed or the mileage is reached
//   soon     within 30 days or 1 000 km
//   later    the rest
import { addYears, type EntryKind } from './carEntries';

export const SOON_DAYS = 30;
export const SOON_KM = 1000;

export type DueState = 'overdue' | 'soon' | 'later';

export interface DueSource {
  id: string;
  car_id: string;
  kind: string;
  performed_on: string;
  created_at: string;
  valid_until: string | null;
  next_due_on: string | null;
  next_due_km: number | null;
}

export interface DueItem {
  carId: string;
  entryId: string;
  kind: EntryKind;
  date: string | null;
  km: number | null;
  daysLeft: number | null;
  kmLeft: number | null;
  state: DueState;
}

const DAY = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);

export function daysBetween(fromIso: string, toIso: string): number {
  return dayNumber(toIso) - dayNumber(fromIso);
}

/** The newest entry of each kind of each car, and what it says is due. */
export function dueItems(entries: readonly DueSource[], currentKm: ReadonlyMap<string, number | null>, today: string): DueItem[] {
  const newest = new Map<string, DueSource>();
  for (const e of entries) {
    const key = `${e.car_id}|${e.kind}`;
    const seen = newest.get(key);
    if (!seen || e.performed_on > seen.performed_on || (e.performed_on === seen.performed_on && e.created_at > seen.created_at)) newest.set(key, e);
  }
  const items: DueItem[] = [];
  for (const e of newest.values()) {
    const date = e.kind === 'inspection' || e.kind === 'insurance' ? e.valid_until : e.next_due_on;
    const km = e.next_due_km;
    if (!date && km == null) continue;
    const daysLeft = date ? daysBetween(today, date) : null;
    const now = currentKm.get(e.car_id) ?? null;
    const kmLeft = km != null && now != null ? km - now : null;
    const state: DueState =
      (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0)
        ? 'overdue'
        : (daysLeft !== null && daysLeft <= SOON_DAYS) || (kmLeft !== null && kmLeft <= SOON_KM)
          ? 'soon'
          : 'later';
    items.push({ carId: e.car_id, entryId: e.id, kind: e.kind as EntryKind, date, km, daysLeft, kmLeft, state });
  }
  const rank: Record<DueState, number> = { overdue: 0, soon: 1, later: 2 };
  // most urgent first: by state, then by the days (a mileage-only reminder after the dated ones)
  return items.sort((a, b) => rank[a.state] - rank[b.state] || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || (a.kmLeft ?? Infinity) - (b.kmLeft ?? Infinity));
}

/** "in 12 days", "today", "3 days ago" */
export function daysText(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** The day winter tyres go off (15 April) or on (15 November) after a swap. */
export function nextSwapDate(seasonOn: string | null | undefined, fromIso: string): string | null {
  const year = Number(fromIso.slice(0, 4));
  const at = (y: number, md: string) => `${y}-${md}`;
  if (seasonOn === 'winter') return fromIso < at(year, '04-15') ? at(year, '04-15') : at(year + 1, '04-15');
  if (seasonOn === 'summer') return fromIso < at(year, '11-15') ? at(year, '11-15') : at(year + 1, '11-15');
  return null;
}

/** Where a new service's reminder starts: the car's last interval, else 15 000 km and a year. */
export function nextServiceDefaults(args: {
  date: string;
  km: number | null;
  /** the car's previous service with a reminder, to keep its interval */
  previous?: { performed_on: string; mileage_km: number | null; next_due_on: string | null; next_due_km: number | null } | null;
}): { date: string; km: number | null } {
  const p = args.previous;
  const kmStep = p && p.next_due_km != null && p.mileage_km != null && p.next_due_km > p.mileage_km ? p.next_due_km - p.mileage_km : 15000;
  const months = p && p.next_due_on ? Math.round(daysBetween(p.performed_on, p.next_due_on) / 30.44) : 12;
  const date = months === 12 || months <= 0 ? addYears(args.date) : addMonths(args.date, months);
  return { date, km: args.km != null ? args.km + kmStep : null };
}

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
