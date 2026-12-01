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
  job_lines: () => ({
    qty: 1,
    unit: null,
    movement: null,
    purchase: null,
    transaction_id: null,
    stock_movement_id: null,
    work_type_id: null,
    work_kind: null,
    hourly_rate_cents: null,
    work_line_id: null,
    done_at: null,
    done_by: null,
    sort_order: 0,
  }),
  jobs: () => ({ status: 'open', labor_price_cents: 0, done_on: null, settled_at: null, invoice_number: null, invoice_date: null, notes: null, car_id: null, mileage_km: null }),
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
  // R7-2: work is remembered by name; hourly work costs hours × rate; a part of done work is fitted
  job_lines: (row, before) => {
    if (row.kind === 'work') {
      const name = String(row.description).trim();
      row.description = name;
      if (!before || before.description !== name) {
        let type = table('work_types').find((t) => String(t.name).toLowerCase() === name.toLowerCase());
        if (!type) type = demoInsert('work_types', { name, kind: row.work_kind ?? null });
        else if (row.work_kind) type.kind = row.work_kind;
        row.work_type_id = type.id;
      } else if (row.work_kind && row.work_kind !== before.work_kind) {
        const type = byId('work_types', row.work_type_id);
        if (type) type.kind = row.work_kind;
      }
      if (row.hourly_rate_cents != null) {
        row.unit = 'h';
        row.sale_price_cents = Math.round(Number(row.qty) * Number(row.hourly_rate_cents));
      } else if (row.unit === 'h') row.unit = null;
    }
    if (row.work_line_id && (!before || row.work_line_id !== before.work_line_id)) {
      const w = byId('job_lines', row.work_line_id);
      if (!w || w.job_id !== row.job_id || w.kind !== 'work') throw new Error('A part can only belong to a work item of the same job');
      if (w.done_at && !row.done_at) Object.assign(row, { done_at: w.done_at, done_by: w.done_by });
    }
  },
  // setting a job to done by hand ticks what isn't ticked yet
  jobs: (row, before) => {
    if (before && before.status === 'open' && row.status === 'done') {
      for (const l of table('job_lines')) if (l.job_id === row.id && l.kind !== 'other' && !l.done_at) Object.assign(l, { done_at: new Date().toISOString(), done_by: DEMO_USER.id });
    }
  },
};

/** What happens after a change, per table (the database's AFTER triggers). */
const AFTER: Record<string, (row: Row) => void> = {
  job_lines: (row) => statusFromTicks(row.job_id),
};

/** The job's status follows the ticks: all ticked → done; something open again → open. Paid jobs stay. */
function statusFromTicks(jobId: unknown) {
  const job = byId('jobs', jobId);
  if (!job || job.settled_at || job.status === 'paid') return;
  const tickable = table('job_lines').filter((l) => l.job_id === jobId && l.kind !== 'other');
  const open = tickable.filter((l) => !l.done_at).length;
  if (tickable.length > 0 && open === 0 && job.status === 'open') Object.assign(job, { status: 'done', done_on: job.done_on ?? today() });
  else if (open > 0 && job.status === 'done') Object.assign(job, { status: 'open', done_on: null });
}

/** Rows that go with a deleted row (the database's "on delete cascade" and "set null"). */
const CASCADE: Record<string, (gone: Row) => void> = {
  transactions: (t) => {
    DEMO_TABLES.job_lines = table('job_lines').filter((l) => l.transaction_id !== t.id);
  },
  job_lines: (l) => {
    for (const p of table('job_lines')) if (p.work_line_id === l.id) p.work_line_id = null;
  },
  work_types: (w) => {
    for (const l of table('job_lines')) if (l.work_type_id === w.id) l.work_type_id = null;
  },
};

export function demoDelete(name: string, rows: Row[]): Row[] {
  DEMO_TABLES[name] = table(name).filter((r) => !rows.includes(r));
  for (const r of rows) {
    CASCADE[name]?.(r);
    AFTER[name]?.(r);
  }
  return rows;
}

let next = 0;
const newId = () => `00000000-0000-4000-a000-${String(++next).padStart(12, '0')}`;

export function demoInsert(name: string, values: Row): Row {
  const now = new Date().toISOString();
  const row: Row = { id: newId(), created_at: now, created_by: DEMO_USER.id, updated_at: now, updated_by: DEMO_USER.id, ...DEFAULTS[name]?.(), ...values };
  RULES[name]?.(row, null);
  table(name).push(row);
  AFTER[name]?.(row);
  return row;
}

export function demoUpdate(name: string, row: Row, values: Row): Row {
  const before = { ...row };
  const changed = { ...row, ...values, updated_at: new Date().toISOString(), updated_by: DEMO_USER.id };
  RULES[name]?.(changed, before);
  Object.assign(row, changed);
  AFTER[name]?.(row);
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

function jobSummaries(): Row[] {
  const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0);
  return table('jobs').map((j) => {
    const money = table('transactions').filter((t) => t.job_id === j.id);
    return {
      job_id: j.id,
      lines_cents: sum(table('job_lines').filter((l) => l.job_id === j.id), (l) => Number(l.sale_price_cents)),
      labor_cents: j.labor_price_cents ?? 0,
      payments_cents: sum(money.filter((t) => t.category === 'job_payment'), (t) => Number(t.amount_cents)),
      parts_cents: sum(money.filter((t) => t.category === 'job_part'), (t) => Number(t.amount_cents)),
      stock_cents: -sum(table('stock_movements').filter((m) => m.job_id === j.id), (m) => Number(m.value_delta_cents)),
    };
  });
}

const DERIVED: Record<string, () => Row[]> = { car_summaries: carSummaries, job_summaries: jobSummaries };

/** Rows of a view the demo adds up itself, or undefined for a plain table. */
export function derived(name: string): Row[] | undefined {
  return DERIVED[name]?.();
}

// ---------------------------------------------------------------------------
// Database functions
// ---------------------------------------------------------------------------
const lineOf = (id: unknown) => {
  const line = byId('job_lines', id);
  if (!line) throw new Error('Line not found');
  return line;
};

export const DEMO_RPC: Record<string, (args: Row) => unknown> = {
  // R7-2: a work ticks its parts; a work whose parts are all ticked is done; the job follows
  set_job_line_done: ({ p_line_id, p_done }) => {
    const line = lineOf(p_line_id);
    if (line.kind === 'other') throw new Error('Only work and parts are ticked');
    const tick = (l: Row) => Object.assign(l, p_done ? { done_at: l.done_at ?? new Date().toISOString(), done_by: l.done_by ?? DEMO_USER.id } : { done_at: null, done_by: null });
    tick(line);
    if (line.kind === 'work') {
      for (const p of table('job_lines')) if (p.work_line_id === line.id) tick(p);
    } else if (line.work_line_id) {
      const w = lineOf(line.work_line_id);
      const allFitted = table('job_lines').every((p) => p.work_line_id !== w.id || p.done_at);
      Object.assign(w, allFitted ? { done_at: w.done_at ?? new Date().toISOString(), done_by: w.done_by ?? DEMO_USER.id } : { done_at: null, done_by: null });
    }
    statusFromTicks(line.job_id);
  },
  rename_work_type: ({ p_id, p_name }) => {
    const name = String(p_name).trim();
    const other = table('work_types').find((t) => t.id !== p_id && String(t.name).toLowerCase() === name.toLowerCase());
    if (other) {
      for (const l of table('job_lines')) if (l.work_type_id === p_id) l.work_type_id = other.id;
      DEMO_TABLES.work_types = table('work_types').filter((t) => t.id !== p_id);
    } else Object.assign(byId('work_types', p_id) ?? {}, { name });
  },
  add_job_stock_line: (a) => {
    const item = byId('items', a.p_item_id);
    if (!item) throw new Error('Item not found');
    const qty = Number(a.p_qty_delta);
    const value = Number(a.p_value_delta_cents);
    Object.assign(item, { qty_on_hand: Number(item.qty_on_hand) + qty, stock_value_cents: Number(item.stock_value_cents) + value, version: Number(item.version) + 1 });
    const movement = demoInsert('stock_movements', {
      item_id: item.id,
      item: { id: item.id, name: item.name, part_number: item.part_number, unit: { name: 'pcs', whole_only: true } },
      type: 'use_job',
      occurred_on: a.p_occurred_on ?? today(),
      qty_delta: qty,
      value_delta_cents: value,
      job_id: a.p_job_id,
      car_id: null,
      service_id: null,
      seq: table('stock_movements').length + 1,
    });
    return demoInsert('job_lines', {
      job_id: a.p_job_id,
      kind: 'stock',
      description: String(a.p_description).trim(),
      qty: -qty,
      unit: 'pcs',
      sale_price_cents: Number(a.p_sale_price_cents),
      stock_movement_id: movement.id,
      movement: { id: movement.id, item_id: item.id, qty_delta: qty, value_delta_cents: value },
    }).id;
  },
  remove_job_stock_line: ({ p_line_id }) => {
    demoDelete('job_lines', [lineOf(p_line_id)]);
  },
  save_job_bought_line: (a) => {
    const external = table('accounts').find((x) => x.kind === 'external')!;
    const values = { description: String(a.p_description).trim(), qty: Number(a.p_qty), sale_price_cents: Number(a.p_sale_price_cents) };
    const money = { occurred_on: a.p_occurred_on ?? today(), amount_cents: Number(a.p_cost_cents), from_account_id: a.p_paid_by, counterparty: String(a.p_supplier ?? '').trim() || null };
    if (a.p_line_id) {
      const line = lineOf(a.p_line_id);
      const t = byId('transactions', line.transaction_id);
      if (t) Object.assign(t, money, { description: values.description });
      demoUpdate('job_lines', line, { ...values, purchase: { id: line.transaction_id, ...money } });
      return line.id;
    }
    const t = demoInsert('transactions', { kind: 'expense', category: 'job_part', to_account_id: external.id, job_id: a.p_job_id, description: values.description, ...money });
    return demoInsert('job_lines', { job_id: a.p_job_id, kind: 'bought', ...values, transaction_id: t.id, purchase: { id: t.id, ...money } }).id;
  },
};
