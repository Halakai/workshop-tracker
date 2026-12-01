// A car's entries by kind (docs/PLAN.md §14, R7-3): Service, Inspection (with registration), Insurance, Tyres,
// Repair. Each has its own fields and lines (checklist items, work, fees) with prices.
import type { Cents } from './money';
import type { WorkKind } from './work';

export type EntryKind = WorkKind;

export const ENTRY_KINDS: { value: EntryKind; label: string; hint: string }[] = [
  { value: 'service', label: 'Service', hint: 'Oil, filters, belts… what was changed' },
  { value: 'inspection', label: 'Inspection', hint: 'Technical inspection and registration' },
  { value: 'insurance', label: 'Insurance', hint: 'AO or kasko: the policy and until when' },
  { value: 'tyres', label: 'Tyres', hint: 'Seasonal swap, new tyres, balancing' },
  { value: 'repair', label: 'Repair', hint: 'Something broke: what and what was done' },
];

export function entryKind(kind: string | null | undefined): (typeof ENTRY_KINDS)[number] {
  return ENTRY_KINDS.find((k) => k.value === kind) ?? ENTRY_KINDS[0];
}

export const REPAIR_SYSTEMS: { value: string; label: string }[] = [
  { value: 'engine', label: 'Engine' },
  { value: 'gearbox', label: 'Gearbox & clutch' },
  { value: 'brakes', label: 'Brakes' },
  { value: 'suspension', label: 'Suspension & steering' },
  { value: 'electrics', label: 'Electrics' },
  { value: 'exhaust', label: 'Exhaust' },
  { value: 'cooling', label: 'Cooling & A/C' },
  { value: 'body', label: 'Body' },
  { value: 'other', label: 'Other' },
];

export const COVERS: { value: string; label: string; lines: string[] }[] = [
  { value: 'ao', label: 'AO', lines: ['AO insurance'] },
  { value: 'kasko', label: 'Kasko', lines: ['Kasko'] },
  { value: 'ao_kasko', label: 'AO + Kasko', lines: ['AO insurance', 'Kasko'] },
];

/** The fees an inspection usually has (each starts with last time's price). */
export const INSPECTION_FEES = ['Technical inspection', 'Registration', 'Road fee', 'Eco test'];

/** What can be done to tyres; each is a priced line. New tyres are a set of their own. */
export const TYRE_JOBS = ['Seasonal swap', 'Balancing', 'Puncture repair', 'Wheel alignment'];

export const ITEM_SOURCES: { value: 'bought' | 'stock' | 'had'; label: string }[] = [
  { value: 'bought', label: 'Bought' },
  { value: 'stock', label: 'From stock' },
  { value: 'had', label: 'We had it' },
];

/** The same day a year later (29 February → 28 February). */
export function addYears(iso: string, years = 1): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return `${y + years}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface EntryForTitle {
  kind: string;
  description: string | null;
  type?: { name: string } | null;
  result?: string | null;
  cover?: string | null;
  system?: string | null;
  problem?: string | null;
}

const firstLine = (s: string | null | undefined) => s?.trim().split('\n')[0] || null;

/** "Small service: oil and filters", "Inspection · failed", "Insurance · AO + Kasko", "Repair: clutch slips" */
export function entryTitle(e: EntryForTitle, lineNames: readonly string[] = []): string {
  const what = firstLine(e.description);
  switch (e.kind) {
    case 'inspection':
      return e.result === 'failed' ? 'Inspection · failed' : e.result === 'passed' ? 'Inspection · passed' : 'Inspection';
    case 'insurance': {
      const cover = COVERS.find((c) => c.value === e.cover)?.label;
      return cover ? `Insurance · ${cover}` : 'Insurance';
    }
    case 'tyres': {
      const jobs = lineNames.length ? lineNames.join(', ') : what;
      return jobs ? `Tyres: ${jobs}` : 'Tyres';
    }
    case 'repair': {
      const problem = firstLine(e.problem) ?? what ?? REPAIR_SYSTEMS.find((s) => s.value === e.system)?.label;
      return problem ? `Repair: ${problem}` : 'Repair';
    }
    default: {
      const type = e.type?.name;
      if (type && what) return `${type}: ${what}`;
      return type ?? what ?? 'Service';
    }
  }
}

export interface EntryLineMoney {
  source: string | null;
  price_cents: number | null;
}

/**
 * What an entry cost.
 *   workshop car  the money filed under it (made by the entry, or filed by hand) and parts from stock
 *   other cars    its lines (parts from stock are counted as stock) + parts from stock + parts filed under it
 */
export function entryTotal(args: {
  workshop: boolean;
  lines: readonly EntryLineMoney[];
  costs: readonly Cents[];
  stock: readonly Cents[];
  parts: readonly (Cents | null)[];
}): Cents {
  const sum = (list: readonly (Cents | null)[]) => list.reduce<number>((s, v) => s + (v ?? 0), 0);
  if (args.workshop) return sum(args.costs) + sum(args.stock);
  return sum(args.lines.filter((l) => l.source !== 'stock').map((l) => l.price_cents)) + sum(args.stock) + sum(args.parts);
}

export interface PricedLine {
  name: string;
  price_cents: number | null;
  created_at: string;
}

export interface NamePrices {
  last: Cents;
  min: Cents;
  max: Cents;
  times: number;
}

/** By name (any case): the last price and the lowest and highest, from earlier entries' lines. */
export function pricesByName(lines: readonly PricedLine[]): Map<string, NamePrices> {
  const result = new Map<string, NamePrices & { at: string }>();
  for (const l of lines) {
    if (l.price_cents == null) continue;
    const key = l.name.trim().toLowerCase();
    const seen = result.get(key);
    if (!seen) {
      result.set(key, { last: l.price_cents, min: l.price_cents, max: l.price_cents, times: 1, at: l.created_at });
      continue;
    }
    seen.times++;
    seen.min = Math.min(seen.min, l.price_cents);
    seen.max = Math.max(seen.max, l.price_cents);
    if (l.created_at > seen.at) Object.assign(seen, { last: l.price_cents, at: l.created_at });
  }
  return new Map([...result].map(([k, { at: _at, ...v }]) => [k, v]));
}
