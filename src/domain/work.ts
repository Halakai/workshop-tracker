// Work items in jobs (docs/PLAN.md §14, R7-2): the work list's figures, hourly prices, ticks and progress.
import type { Cents } from './money';

/** What kind of work it is; the same kinds as a car's entries (R7-3). */
export type WorkKind = 'service' | 'inspection' | 'insurance' | 'tyres' | 'repair';

export const WORK_KINDS: { value: WorkKind; label: string }[] = [
  { value: 'service', label: 'Service' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'tyres', label: 'Tyres' },
  { value: 'repair', label: 'Repair' },
];

export function workKindLabel(kind: string | null | undefined): string | null {
  return WORK_KINDS.find((k) => k.value === kind)?.label ?? null;
}

/** Hours (in thousandths, like quantities) × rate per hour, rounded to cents. */
export function hourlyPrice(hoursMilli: number, rateCents: Cents): Cents {
  return Math.round((hoursMilli * rateCents) / 1000);
}

export type PriceMode = 'fixed' | 'hourly';

/** How a work line was priced. */
export interface WorkPrice {
  mode: PriceMode;
  /** hourly: the hours, in thousandths */
  hoursMilli: number | null;
  /** hourly: the rate per hour */
  rateCents: Cents | null;
  /** the line total */
  priceCents: Cents;
}

export interface WorkLineFigures {
  work_type_id: string | null;
  /** numeric from the database: hours on hourly lines */
  qty: number | string;
  hourly_rate_cents: number | null;
  sale_price_cents: number;
  created_at: string;
}

export interface WorkStats {
  times: number;
  /** what was used the last time, to start the next line with */
  last: WorkPrice;
  minPrice: Cents;
  maxPrice: Cents;
  /** hourly lines only */
  minRate: Cents | null;
  maxRate: Cents | null;
}

const toMilliQty = (qty: number | string) => Math.round(Number(qty) * 1000);

export function priceOf(line: Pick<WorkLineFigures, 'qty' | 'hourly_rate_cents' | 'sale_price_cents'>): WorkPrice {
  return line.hourly_rate_cents != null
    ? { mode: 'hourly', hoursMilli: toMilliQty(line.qty), rateCents: line.hourly_rate_cents, priceCents: line.sale_price_cents }
    : { mode: 'fixed', hoursMilli: null, rateCents: null, priceCents: line.sale_price_cents };
}

/** Per work: how often it was done, the last price and the lowest and highest asked. */
export function workStats(lines: readonly WorkLineFigures[]): Map<string, WorkStats> {
  const byType = new Map<string, WorkLineFigures[]>();
  for (const l of lines) {
    if (!l.work_type_id) continue;
    byType.set(l.work_type_id, [...(byType.get(l.work_type_id) ?? []), l]);
  }
  const result = new Map<string, WorkStats>();
  for (const [type, list] of byType) {
    const newest = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const prices = list.map((l) => l.sale_price_cents);
    const rates = list.map((l) => l.hourly_rate_cents).filter((r): r is number => r != null);
    result.set(type, {
      times: list.length,
      last: priceOf(newest),
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      minRate: rates.length ? Math.min(...rates) : null,
      maxRate: rates.length ? Math.max(...rates) : null,
    });
  }
  return result;
}

/** "1.5 h" */
export function formatHours(hoursMilli: number): string {
  return `${parseFloat((hoursMilli / 1000).toFixed(3))} h`;
}

export interface Tickable {
  id: string;
  kind: string;
  done_at: string | null;
  work_line_id: string | null;
}

/** Work lines and parts can be ticked; other lines can't. */
export function isTickable(line: Pick<Tickable, 'kind'>): boolean {
  return line.kind !== 'other';
}

/** How much of the job is ticked: work done and parts fitted. */
export function jobProgress(lines: readonly Pick<Tickable, 'kind' | 'done_at'>[]): { done: number; total: number } {
  const tickable = lines.filter(isTickable);
  return { done: tickable.filter((l) => l.done_at).length, total: tickable.length };
}

/**
 * The lines in the order the job page shows them: each work line with the parts that belong to it, then the parts
 * that belong to no work, then the other lines.
 */
export function groupLines<T extends Tickable>(lines: readonly T[]): { work: { line: T; parts: T[] }[]; parts: T[]; other: T[] } {
  const work = lines.filter((l) => l.kind === 'work');
  const workIds = new Set(work.map((w) => w.id));
  return {
    work: work.map((line) => ({ line, parts: lines.filter((l) => l.kind !== 'work' && l.work_line_id === line.id) })),
    parts: lines.filter((l) => (l.kind === 'stock' || l.kind === 'bought') && !(l.work_line_id && workIds.has(l.work_line_id))),
    other: lines.filter((l) => l.kind === 'other'),
  };
}

/** A job's title made from its work when none is typed: "Small service, Brake pads front +1". */
export function titleFromWork(names: readonly string[]): string {
  const list = names.map((n) => n.trim()).filter(Boolean);
  if (list.length <= 2) return list.join(', ');
  return `${list.slice(0, 2).join(', ')} +${list.length - 2}`;
}
