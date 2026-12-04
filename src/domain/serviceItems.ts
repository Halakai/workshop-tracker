// Precise services (docs/PLAN.md §15, P1): what each checklist item asks (its fields), which items a kind of service
// ticks (its template), the summary a line shows in the history, and what a car takes (the newest line of each item).

export type FieldType = 'text' | 'number' | 'choice';

export interface ItemField {
  key: string;
  label: string;
  type: FieldType;
  /** a number's unit: mm, %, °C, Ah */
  unit?: string;
  /** suggestions (text) or the choices (choice) */
  options?: string[];
  placeholder?: string;
  /** put before the value in the summary: "before 4 mm", "low H7" */
  short?: string;
  /** a reading taken at that visit (pads before, brake fluid water): it stays on its entry, not what the car takes */
  measured?: boolean;
}

/** An item's details as filled in: field key → value. */
export type Details = Record<string, string>;

export const FIELD_TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'choice', label: 'Choice' },
];

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** A checklist item's fields as saved (anything malformed is left out). */
export function parseFields(json: unknown): ItemField[] {
  if (!Array.isArray(json)) return [];
  const fields: ItemField[] = [];
  for (const f of json) {
    if (!f || typeof f !== 'object') continue;
    const r = f as Record<string, unknown>;
    const key = str(r.key);
    const label = str(r.label);
    const type = r.type === 'number' || r.type === 'choice' ? r.type : 'text';
    if (!key || !label || fields.some((x) => x.key === key)) continue;
    const options = Array.isArray(r.options) ? r.options.map(str).filter((o): o is string => Boolean(o)) : [];
    if (type === 'choice' && options.length === 0) continue;
    fields.push({
      key,
      label,
      type,
      ...(str(r.unit) && { unit: str(r.unit) }),
      ...(options.length > 0 && { options }),
      ...(str(r.placeholder) && { placeholder: str(r.placeholder) }),
      ...(str(r.short) && { short: str(r.short) }),
      ...(r.measured === true && { measured: true }),
    });
  }
  return fields;
}

/** Details as saved: only text values. */
export function parseDetails(json: unknown): Details {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return {};
  const out: Details = {};
  for (const [k, v] of Object.entries(json as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = String(v);
  }
  return out;
}

const NUMBER = /^-?\d+(?:[.,]\d+)?$/;

/** "4,5" → "4.5"; null when it isn't a number. */
export function parseFieldNumber(input: string): string | null {
  const v = input.trim().replace(/\s/g, '');
  if (!NUMBER.test(v)) return null;
  return String(Number(v.replace(',', '.')));
}

/** The details to save: trimmed, empty ones left out, numbers checked. */
export function cleanDetails(fields: readonly ItemField[], values: Details): { details: Details } | { error: string } {
  const details: Details = {};
  for (const [key, raw] of Object.entries(values)) {
    const value = raw.trim();
    if (!value) continue;
    const field = fields.find((f) => f.key === key);
    if (field?.type === 'number') {
      const n = parseFieldNumber(value);
      if (n === null) return { error: `${field.label}: a number` };
      details[key] = n;
    } else details[key] = value;
  }
  return { details };
}

/** "5W-30 · VW 507.00 · Castrol", "TRW · GDB1550 · before 4 mm", "Varta · 74 Ah · 680 A", "low H7 · high H1" */
export function detailSummary(fields: readonly ItemField[], details: Details): string | null {
  const parts: string[] = [];
  for (const f of fields) {
    const v = details[f.key]?.trim();
    if (!v) continue;
    parts.push([f.short, f.type === 'number' && f.unit ? `${v} ${f.unit}` : v].filter(Boolean).join(' '));
  }
  // values of fields that were taken off the item since
  for (const [k, v] of Object.entries(details)) if (!fields.some((f) => f.key === k) && v.trim()) parts.push(v.trim());
  return parts.length ? parts.join(' · ').slice(0, 200) : null;
}

/** A key for a new field from its label: "Part no." → "part_no", unique among the others. */
export function fieldKey(label: string, taken: readonly string[]): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30) || 'field';
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}_${n}`;
  return key;
}

/** What a car's fuel says about its engine: petrol or diesel, or null when it doesn't say. */
export function engineOf(fuel: string | null | undefined): 'petrol' | 'diesel' | null {
  if (!fuel) return null;
  if (/diesel|dizel/i.test(fuel)) return 'diesel';
  if (/petrol|benzin|gasoline|lpg|cng|hybrid|hibrid/i.test(fuel)) return 'petrol';
  return null;
}

/** Whether an item fits a car: a petrol-only item is left out on a diesel and the other way round. */
export function fitsEngine(onlyFuel: string | null | undefined, fuel: string | null | undefined): boolean {
  const engine = engineOf(fuel);
  return !onlyFuel || !engine || onlyFuel === engine;
}

/** The items a kind of service ticks on a car, in the checklist's order. */
export function templateItems<T extends { id: string; only_fuel: string | null }>(
  itemIds: readonly string[],
  checklist: readonly T[],
  fuel: string | null | undefined,
): T[] {
  return checklist.filter((i) => itemIds.includes(i.id) && fitsEngine(i.only_fuel, fuel));
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export interface TakesLine {
  kind: string;
  name: string;
  detail: string | null;
  details: unknown;
  qty: number | string | null;
  unit: string | null;
}

export interface TakesEntry {
  performed_on: string;
  created_at: string;
  mileage_km: number | null;
  lines: readonly TakesLine[];
}

/** What a car takes written on the car itself (car_specs), not in an entry. */
export interface TakesSpec {
  name: string;
  details: unknown;
  qty: number | string | null;
  unit: string | null;
  note: string | null;
  updated_at: string;
  /** found by "Find online" (P1c), with the page it came from */
  found_online?: boolean;
  source_url?: string | null;
}

export interface Takes {
  name: string;
  /** what it takes: the details without the readings of that visit */
  details: Details;
  /** the details' summary, or the line's text from before */
  summary: string | null;
  qty: number | null;
  unit: string | null;
  /** the entry's date, or the day it was written on the car */
  on: string;
  km: number | null;
  /** written on the car, not from an entry */
  written: boolean;
  /** the note written on the car (kept when a newer entry says what it took) */
  note: string | null;
  /** found online, not written by a person: the page it came from */
  foundAt: string | null;
}

/** An item's fields without the readings taken at a visit. */
export const specFields = (fields: readonly ItemField[]): ItemField[] => fields.filter((f) => !f.measured);

/** Details without the readings: what the car takes. */
export function specDetails(fields: readonly ItemField[], details: Details): Details {
  const readings = new Set(fields.filter((f) => f.measured).map((f) => f.key));
  return Object.fromEntries(Object.entries(details).filter(([k]) => !readings.has(k)));
}

/**
 * What a car takes: for each item the newest of its entries' lines and what was written on the car, the one that
 * says something (its details, its text or its amount; the readings of a visit don't count), in the checklist's
 * order and then by name. `fieldsOf` gives an item's fields for the summary.
 */
export function carTakes(
  entries: readonly TakesEntry[],
  fieldsOf: (name: string) => readonly ItemField[],
  order: readonly string[] = [],
  specs: readonly TakesSpec[] = [],
): Takes[] {
  interface Source {
    date: string;
    stamp: string;
    km: number | null;
    name: string;
    details: unknown;
    text: string | null;
    qty: number | string | null;
    unit: string | null;
    written: boolean;
    foundAt: string | null;
  }
  const sources: Source[] = [
    ...entries.flatMap((e) =>
      e.lines
        .filter((l) => l.kind === 'item')
        .map((l): Source => ({ date: e.performed_on, stamp: e.created_at, km: e.mileage_km, name: l.name, details: l.details, text: l.detail, qty: l.qty, unit: l.unit, written: false, foundAt: null })),
    ),
    ...specs.map((s): Source => ({ date: s.updated_at.slice(0, 10), stamp: s.updated_at, km: null, name: s.name, details: s.details, text: null, qty: s.qty, unit: s.unit, written: true, foundAt: s.found_online ? (s.source_url ?? '') : null })),
  ];
  sources.sort((a, b) => (a.date === b.date ? b.stamp.localeCompare(a.stamp) : b.date.localeCompare(a.date)));
  const notes = new Map(specs.filter((s) => s.note?.trim()).map((s) => [s.name.trim().toLowerCase(), s.note!.trim()]));
  const seen = new Map<string, Takes>();
  for (const s of sources) {
    const key = s.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    const fields = fieldsOf(s.name);
    const all = parseDetails(s.details);
    const details = specDetails(fields, all);
    const qty = s.qty == null ? null : Number(s.qty);
    // old free text only when the line had no details at all (its text is then all it said)
    const summary = Object.keys(details).length ? detailSummary(specFields(fields), details) : Object.keys(all).length ? null : s.text?.trim() || null;
    const note = notes.get(key) ?? null;
    if (!summary && qty === null && !(s.written && note)) continue;
    seen.set(key, { name: s.name.trim(), details, summary, qty, unit: s.unit, on: s.date, km: s.km, written: s.written, note, foundAt: s.foundAt });
  }
  // a note written on the car, under a newer entry's line or on its own
  for (const [key, note] of notes) {
    const t = seen.get(key);
    if (t) t.note = note;
  }
  const rank = (name: string) => {
    const i = order.findIndex((o) => sameName(o, name));
    return i === -1 ? Infinity : i;
  };
  return [...seen.values()].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
