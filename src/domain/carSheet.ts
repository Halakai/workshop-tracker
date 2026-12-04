// What this car takes, in full (docs/PLAN.md §15, P1b): every checklist item in its section, what the car takes
// (from its entries or written on it), and for the ones not known yet what one of our other cars like it took.
import { formatQuantity, toMilli } from './quantity';
import { fitsEngine, sameName, type Takes } from './serviceItems';

export type Section = 'engine' | 'brakes' | 'gearbox' | 'cooling' | 'electrical' | 'other';

export const SECTIONS: { value: Section; label: string }[] = [
  { value: 'engine', label: 'Engine' },
  { value: 'brakes', label: 'Brakes' },
  { value: 'gearbox', label: 'Gearbox' },
  { value: 'cooling', label: 'Cooling & A/C' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'other', label: 'Wheels & other' },
];

export const sectionOf = (value: string | null | undefined): Section => SECTIONS.find((s) => s.value === value)?.value ?? 'other';
export const sectionLabel = (value: string | null | undefined): string => SECTIONS.find((s) => s.value === sectionOf(value))!.label;

export interface SheetCar {
  id: string;
  make: string;
  model: string;
  generation: string | null;
  engine: string | null;
}

const norm = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/** Makers that build the same engines: a VW 1.9 TDI is also a Škoda's, a Seat's, an Audi's. */
const FAMILIES: string[][] = [
  ['volkswagen', 'vw', 'skoda', 'seat', 'cupra', 'audi'],
  ['peugeot', 'citroen', 'ds'],
  ['renault', 'dacia'],
  ['fiat', 'alfa romeo', 'lancia', 'abarth'],
  ['hyundai', 'kia'],
  ['toyota', 'lexus'],
  ['mercedes-benz', 'mercedes', 'smart'],
  ['bmw', 'mini'],
  ['opel', 'vauxhall'],
];

export function makeFamily(make: string): string {
  const m = norm(make);
  return FAMILIES.find((f) => f.includes(m))?.[0] ?? m;
}

/** The same engine: the same name ("1.9 TDI 77 kW (105 HP)") from the same maker or its group. */
export function sameEngine(a: SheetCar, b: SheetCar): boolean {
  return norm(a.engine) !== '' && norm(a.engine) === norm(b.engine) && makeFamily(a.make) === makeFamily(b.make);
}

/** The same model and generation (a generation left out on either matches). */
export function sameModel(a: SheetCar, b: SheetCar): boolean {
  if (norm(a.make) !== norm(b.make) || norm(a.model) !== norm(b.model)) return false;
  return !a.generation || !b.generation || norm(a.generation) === norm(b.generation);
}

/** Whether another car's item is a good hint for this one: the engine's by engine, the rest by model. */
export function alike(section: Section, a: SheetCar, b: SheetCar): boolean {
  if (a.id === b.id) return false;
  if (section === 'engine') return sameEngine(a, b);
  if (section === 'gearbox') return sameModel(a, b) && (!norm(a.engine) || !norm(b.engine) || norm(a.engine) === norm(b.engine));
  return sameModel(a, b);
}

export interface SheetItem {
  name: string;
  section: string;
  unit: string | null;
  only_fuel: string | null;
}

export interface SheetRow<C extends SheetCar = SheetCar> {
  name: string;
  unit: string | null;
  /** what this car takes, or null when nobody has said yet */
  takes: Takes | null;
  /** not known on this car: what the newest of our other cars like it took */
  like: { takes: Takes; car: C } | null;
}

export interface SheetSection<C extends SheetCar = SheetCar> {
  section: Section;
  label: string;
  rows: SheetRow<C>[];
}

/**
 * The car's sheet: the checklist's items that fit its fuel, by section in the checklist's order, then the other
 * parts its entries name (in "Wheels & other"). Sections without rows are left out.
 */
export function carSheet<C extends SheetCar>(args: {
  car: SheetCar & { fuel: string | null };
  items: readonly SheetItem[];
  takes: readonly Takes[];
  others: readonly { car: C; takes: readonly Takes[] }[];
}): SheetSection<C>[] {
  const { car, items, takes, others } = args;
  const rowOf = (name: string, unit: string | null, section: Section): SheetRow<C> => {
    const own = takes.find((t) => sameName(t.name, name)) ?? null;
    let like: SheetRow<C>['like'] = null;
    if (!own) {
      for (const o of others) {
        if (!alike(section, car, o.car)) continue;
        const t = o.takes.find((x) => sameName(x.name, name));
        if (t && (!like || t.on > like.takes.on)) like = { takes: t, car: o.car };
      }
    }
    return { name, unit: unit ?? own?.unit ?? null, takes: own, like };
  };
  const listed = items.filter((i) => fitsEngine(i.only_fuel, car.fuel));
  const extra = takes.filter((t) => !items.some((i) => sameName(i.name, t.name)));
  return SECTIONS.map(({ value, label }) => {
    const rows = listed.filter((i) => sectionOf(i.section) === value).map((i) => rowOf(i.name, i.unit, value));
    if (value === 'other') rows.push(...extra.map((t) => rowOf(t.name, t.unit, 'other')));
    return { section: value, label, rows };
  }).filter((s) => s.rows.length > 0);
}

/** "5W-30 · VW 507.00 · Castrol · 4.3 L" */
export function takesText(t: Takes): string {
  return [t.summary, t.qty !== null && formatQuantity(toMilli(t.qty), t.unit ?? '×')].filter(Boolean).join(' · ');
}

/** The sheet as text to send (a parts shop, a friend): the known rows only, by section. */
export function sheetText(title: string, sections: readonly SheetSection[], extra: readonly string[] = []): string {
  const out = [title];
  for (const s of sections) {
    const known = s.rows.filter((r) => r.takes);
    if (!known.length) continue;
    out.push('', s.label);
    for (const r of known) {
      const t = r.takes!;
      const text = takesText(t);
      out.push(`${r.name}: ${[text, t.note && `(${t.note})`].filter(Boolean).join(' ')}`);
    }
  }
  if (extra.length) out.push('', ...extra);
  return out.join('\n');
}
