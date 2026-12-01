// The demo's stand-in for the database's writing side: inserts, updates, the rules our triggers apply, figures the
// database adds up (views), and the database functions the app calls. Everything stays in memory until the page is
// reloaded. Only what the pages being tried out need; the real rules live in supabase/migrations.
import { DEMO_TABLES, DEMO_USER } from './data';

export type Row = Record<string, unknown>;

const table = (name: string): Row[] => (DEMO_TABLES[name] ??= []);
const today = () => new Date().toISOString().slice(0, 10);
const byId = (name: string, id: unknown) => table(name).find((r) => r.id === id);

/** Columns the database fills in on insert. */
const DEFAULTS: Record<string, () => Row> = {
  cars: () => ({
    status: 'bought',
    for_sale: true,
    is_private: false,
    owner_kind: 'workshop',
    owner_member_id: null,
    owner_contact_id: null,
    settled_at: null,
    sale_date: null,
    sale_mileage_km: null,
    buyer_id: null,
    seller_id: null,
    asking_price_cents: null,
    listing_url: null,
    purchase_date: today(),
    bought_for_cents: null,
    worth_cents: null,
    worth_on: null,
    status_changed_at: new Date().toISOString(),
  }),
  transactions: () => ({ car_id: null, job_id: null, service_id: null, settlement_id: null, counterparty: null, description: null, currency: 'EUR', expense_category_id: null, occurred_on: today() }),
};

/** What the database's triggers do, per table: (row after the change, row before it or null on insert). */
const RULES: Record<string, (row: Row, before: Row | null) => void> = {
  cars: (row, before) => {
    // joined contacts, as the app's select asks for them
    const contact = (id: unknown) => {
      const c = byId('contacts', id);
      return c ? { id: c.id, name: c.name, phone: c.phone } : null;
    };
    row.seller = contact(row.seller_id);
    row.buyer = contact(row.buyer_id);
    row.owner_contact = contact(row.owner_contact_id);
    if (row.owner_kind !== 'workshop') row.for_sale = false;
    // R7-1: only the vehicles in Ours keep a price paid outside the app and a value
    if (row.owner_kind === 'customer' || (row.owner_kind === 'workshop' && row.for_sale)) {
      row.bought_for_cents = null;
      row.worth_cents = null;
    }
    if (row.worth_cents == null) row.worth_on = null;
    else if (!before) row.worth_on ??= today();
    else if (row.worth_cents !== before.worth_cents && row.worth_on === before.worth_on) row.worth_on = today();
    if (before && row.bought_for_cents != null && table('transactions').some((t) => t.car_id === row.id && t.category === 'car_purchase')) {
      throw new Error('This vehicle’s purchase was paid through the app; remove that money entry first');
    }
  },
  transactions: (row, before) => {
    const car = byId('cars', row.car_id);
    row.car = car ? { id: car.id, ref: car.ref, make: car.make, model: car.model, year: car.year } : null;
    const category = byId('expense_categories', row.expense_category_id);
    row.expense_category = category ? { id: category.id, name: category.name } : null;
    // a purchase paid through the app replaces a price typed in as "not through the app"
    if (!before && row.category === 'car_purchase' && car) car.bought_for_cents = null;
  },
};

let next = 0;
const newId = () => `00000000-0000-4000-a000-${String(++next).padStart(12, '0')}`;

export function demoInsert(name: string, values: Row): Row {
  const now = new Date().toISOString();
  const row: Row = { id: newId(), created_at: now, created_by: DEMO_USER.id, updated_at: now, updated_by: DEMO_USER.id, ...DEFAULTS[name]?.(), ...values };
  RULES[name]?.(row, null);
  table(name).push(row);
  return row;
}

export function demoUpdate(name: string, row: Row, values: Row): Row {
  const before = { ...row };
  const changed = { ...row, ...values, updated_at: new Date().toISOString(), updated_by: DEMO_USER.id };
  RULES[name]?.(changed, before);
  Object.assign(row, changed);
  return row;
}

// ---------------------------------------------------------------------------
// Figures the database adds up (views): the demo's made-up starting figures plus whatever was changed since
// ---------------------------------------------------------------------------
const startingMoney = new Map(table('transactions').map((t) => [t.id, t]));
const CAR_FIGURE: Record<string, string> = { car_purchase: 'purchase_cents', car_part: 'parts_cents', car_cost: 'other_costs_cents', car_sale: 'sale_cents' };

function carSummaries(): Row[] {
  const base = new Map(table('car_summaries').map((s) => [s.car_id, s]));
  const now = new Set(table('transactions').map((t) => t.id));
  return table('cars')
    .filter((c) => c.owner_kind === 'workshop')
    .map((c) => {
      const s: Row = { car_id: c.id, purchase_cents: 0, stock_cents: 0, parts_cents: 0, other_costs_cents: 0, sale_cents: 0, sale_count: 0, ...base.get(c.id) };
      const add = (t: Row, sign: number) => {
        const figure = CAR_FIGURE[String(t.category)];
        if (t.car_id !== c.id || !figure) return;
        s[figure] = Number(s[figure]) + sign * Number(t.amount_cents);
        if (t.category === 'car_sale') s.sale_count = Number(s.sale_count) + sign;
      };
      for (const t of table('transactions')) if (!startingMoney.has(t.id)) add(t, 1);
      for (const [id, t] of startingMoney) if (!now.has(id)) add(t, -1);
      return s;
    });
}

const DERIVED: Record<string, () => Row[]> = { car_summaries: carSummaries };

/** Rows of a view the demo adds up itself, or undefined for a plain table. */
export function derived(name: string): Row[] | undefined {
  return DERIVED[name]?.();
}

// ---------------------------------------------------------------------------
// Database functions
// ---------------------------------------------------------------------------
export const DEMO_RPC: Record<string, (args: Row) => unknown> = {};
