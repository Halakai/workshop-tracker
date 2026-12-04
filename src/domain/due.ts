// What's due next on our cars (docs/PLAN.md §14 R7-4, §15 P1). The newest entry of each kind says when the next one
// is due: an inspection or insurance when it stops being valid, the next tyre swap. Services are due per item: the
// newest line of an item on a car (engine oil, timing belt kit, brake fluid …), whatever kind of entry it came in,
// says when that item is due next, so a timing belt doesn't replace the oil change. A service's own reminder (from
// before items had theirs) still counts until a newer service comes.
//   overdue  the day has passed or the mileage is reached
//   soon     within 30 days or 1 000 km
//   later    the rest
import { addYears, type EntryKind } from './carEntries';

export const SOON_DAYS = 30;
export const SOON_KM = 1000;

export type DueState = 'overdue' | 'soon' | 'later';

export interface DueLine {
  kind: string;
  name: string;
  next_due_on: string | null;
  next_due_km: number | null;
}

export interface DueSource {
  id: string;
  car_id: string;
  kind: string;
  performed_on: string;
  created_at: string;
  valid_until: string | null;
  next_due_on: string | null;
  next_due_km: number | null;
  lines?: readonly DueLine[] | null;
}

export interface DueItem {
  carId: string;
  entryId: string;
  kind: EntryKind;
  /** the checklist item it's about ("Engine oil"), or null for a whole entry */
  item: string | null;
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

const newer = (a: DueSource, b: DueSource) => a.performed_on > b.performed_on || (a.performed_on === b.performed_on && a.created_at > b.created_at);
const itemKey = (name: string) => name.trim().toLowerCase();

/** The newest entry of each kind of each car and the newest line of each item, and what they say is due. */
export function dueItems(entries: readonly DueSource[], currentKm: ReadonlyMap<string, number | null>, today: string): DueItem[] {
  const newest = new Map<string, DueSource>();
  const newestLine = new Map<string, { entry: DueSource; line: DueLine }>();
  for (const e of entries) {
    const key = `${e.car_id}|${e.kind}`;
    const seen = newest.get(key);
    if (!seen || newer(e, seen)) newest.set(key, e);
    for (const line of e.lines ?? []) {
      if (line.kind !== 'item') continue;
      const lineKey = `${e.car_id}|${itemKey(line.name)}`;
      const had = newestLine.get(lineKey);
      const hasDue = line.next_due_on != null || line.next_due_km != null;
      // the same item twice on one entry: the one with a reminder
      if (!had || newer(e, had.entry) || (had.entry === e && hasDue)) newestLine.set(lineKey, { entry: e, line });
    }
  }

  const items: DueItem[] = [];
  const add = (e: DueSource, kind: EntryKind, item: string | null, date: string | null, km: number | null) => {
    if (!date && km == null) return;
    const daysLeft = date ? daysBetween(today, date) : null;
    const now = currentKm.get(e.car_id) ?? null;
    const kmLeft = km != null && now != null ? km - now : null;
    const state: DueState =
      (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft <= 0)
        ? 'overdue'
        : (daysLeft !== null && daysLeft <= SOON_DAYS) || (kmLeft !== null && kmLeft <= SOON_KM)
          ? 'soon'
          : 'later';
    items.push({ carId: e.car_id, entryId: e.id, kind, item, date, km, daysLeft, kmLeft, state });
  };
  for (const e of newest.values()) {
    const date = e.kind === 'inspection' || e.kind === 'insurance' ? e.valid_until : e.next_due_on;
    add(e, e.kind as EntryKind, null, date, e.next_due_km);
  }
  for (const { entry, line } of newestLine.values()) add(entry, 'service', line.name, line.next_due_on, line.next_due_km);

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

export interface PreviousDue {
  performed_on: string;
  mileage_km: number | null;
  next_due_on: string | null;
  next_due_km: number | null;
}

/**
 * When an item is due next: as far as it was the last time on this car (its own interval, kept as it was: a
 * reminder at a mileage only stays at a mileage only), else the checklist's interval; null when neither says.
 */
export function nextDueDefaults(args: {
  date: string;
  km: number | null;
  intervalKm?: number | null;
  intervalMonths?: number | null;
  previous?: PreviousDue | null;
}): { date: string | null; km: number | null } | null {
  const p = args.previous;
  let kmStep: number | null;
  let months: number | null;
  if (p && (p.next_due_on || p.next_due_km != null)) {
    kmStep = p.next_due_km != null && p.mileage_km != null && p.next_due_km > p.mileage_km ? p.next_due_km - p.mileage_km : null;
    months = p.next_due_on ? Math.round(daysBetween(p.performed_on, p.next_due_on) / 30.44) : null;
    // a reminder at a mileage whose start wasn't known: the checklist's step
    if (kmStep === null && p.next_due_km != null) kmStep = args.intervalKm ?? null;
  } else {
    kmStep = args.intervalKm ?? null;
    months = args.intervalMonths ?? null;
  }
  if (months !== null && months <= 0) months = null;
  const date = months === null ? null : months % 12 === 0 ? addYears(args.date, months / 12) : addMonths(args.date, months);
  const km = kmStep !== null && args.km != null ? args.km + kmStep : null;
  if (date === null && km === null) return null;
  return { date, km };
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
