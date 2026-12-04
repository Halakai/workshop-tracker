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
  car_services: () => ({ mileage_km: null, service_type_id: null, description: null, garage: null, labor_cents: null, notes: null, kind: 'service', paid_by: null, next_due_on: null, next_due_km: null }),
  transactions: () => ({ car_id: null, job_id: null, service_id: null, made_by_service_id: null, settlement_id: null, counterparty: null, description: null, currency: 'EUR', expense_category_id: null, occurred_on: today() }),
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

/**
 * What happens after a change, per table (the database's AFTER triggers): the row as it is now, and as it was
 * before (null for a new row; for a deleted row both are the row that went).
 */
const AFTER: Record<string, (row: Row, before: Row | null, deleted: boolean) => void> = {
  job_lines: (row, before, deleted) => {
    // a part leaving its work can leave only fitted parts: the work is done then
    const left = deleted ? row.work_line_id : before && before.work_line_id !== row.work_line_id ? before.work_line_id : null;
    if (left) workFollowsParts(left);
    statusFromTicks(row.job_id);
  },
};

function workFollowsParts(workId: unknown) {
  const work = byId('job_lines', workId);
  const parts = table('job_lines').filter((p) => p.work_line_id === workId);
  if (work && !work.done_at && parts.length > 0 && parts.every((p) => p.done_at)) Object.assign(work, { done_at: new Date().toISOString(), done_by: DEMO_USER.id });
}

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
    demoDelete('job_lines', table('job_lines').filter((l) => l.transaction_id === t.id));
  },
  job_lines: (l) => {
    for (const p of table('job_lines')) if (p.work_line_id === l.id) p.work_line_id = null;
  },
  work_types: (w) => {
    for (const l of table('job_lines')) if (l.work_type_id === w.id) l.work_type_id = null;
  },
  // an entry takes its lines and the money it made; what was filed under it by hand stays on the car
  car_services: (s) => {
    DEMO_TABLES.car_service_lines = table('car_service_lines').filter((l) => l.service_id !== s.id);
    DEMO_TABLES.transactions = table('transactions').filter((t) => t.made_by_service_id !== s.id);
    for (const t of table('transactions')) if (t.service_id === s.id) t.service_id = null;
    for (const m of table('stock_movements')) if (m.service_id === s.id) m.service_id = null;
    for (const p of table('car_parts')) if (p.service_id === s.id) p.service_id = null;
  },
};

export function demoDelete(name: string, rows: Row[]): Row[] {
  DEMO_TABLES[name] = table(name).filter((r) => !rows.includes(r));
  for (const r of rows) {
    CASCADE[name]?.(r);
    AFTER[name]?.(r, r, true);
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
  AFTER[name]?.(row, null, false);
  return row;
}

export function demoUpdate(name: string, row: Row, values: Row): Row {
  const before = { ...row };
  const changed = { ...row, ...values, updated_at: new Date().toISOString(), updated_by: DEMO_USER.id };
  RULES[name]?.(changed, before);
  Object.assign(row, changed);
  AFTER[name]?.(row, before, false);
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

/** A car's entries with what the app's select joins to them: their type and lines. */
function carServices(): Row[] {
  return table('car_services').map((s) => {
    const type = byId('service_types', s.service_type_id);
    return {
      ...s,
      type: type ? { id: type.id, name: type.name } : null,
      lines: table('car_service_lines').filter((l) => l.service_id === s.id),
    };
  });
}

const DERIVED: Record<string, () => Row[]> = { car_summaries: carSummaries, job_summaries: jobSummaries, car_services: carServices };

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

const ENTRY_TITLES: Record<string, string> = { service: 'Service', inspection: 'Inspection', insurance: 'Insurance', tyres: 'Tyres', repair: 'Repair' };
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A line's details as save_car_service() keeps them: an object without empty values. */
function detailsOf(v: unknown): Row {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Row).filter(([, x]) => x != null && x !== ''));
}

/** Requests already applied (P1): the same request ID returns what it did the first time. */
const APPLIED = new Map<string, string>();

/** R7-3: an entry, its lines, the tyre sets and (the workshop's cars) its money, like save_car_service(). */
function saveCarService(a: Row): string {
  const requestId = typeof a.p_request_id === 'string' ? a.p_request_id : null;
  if (requestId && APPLIED.has(requestId)) return APPLIED.get(requestId)!;
  const id = saveCarServiceOnce(a);
  if (requestId) APPLIED.set(requestId, id);
  return id;
}

function saveCarServiceOnce(a: Row): string {
  const car = byId('cars', a.p_car_id);
  if (!car) throw new Error('Car not found');
  const e = a.p_entry as Row;
  const values: Row = {
    kind: e.kind ?? 'service',
    performed_on: e.performed_on ?? today(),
    mileage_km: e.mileage_km ?? null,
    service_type_id: e.service_type_id ?? null,
    description: text(e.description),
    garage: text(e.garage),
    notes: text(e.notes),
    result: e.result ?? null,
    defects: text(e.defects),
    valid_from: e.valid_from ?? null,
    valid_until: e.valid_until ?? null,
    policy_number: text(e.policy_number),
    cover: e.cover ?? null,
    problem: text(e.problem),
    system: e.system ?? null,
    paid_by: car.owner_kind === 'workshop' ? (a.p_paid_by ?? null) : null,
    next_due_on: e.next_due_on ?? null,
    next_due_km: e.next_due_km ?? null,
  };
  let s = a.p_id ? byId('car_services', a.p_id) : undefined;
  if (s) demoUpdate('car_services', s, values);
  else s = demoInsert('car_services', { car_id: car.id, labor_cents: null, ...values });

  // lines: kept by id, added, or gone; parts from stock are left alone
  const sent = (a.p_lines as Row[]) ?? [];
  const keep = new Set(sent.map((l) => l.id).filter(Boolean));
  DEMO_TABLES.car_service_lines = table('car_service_lines').filter((l) => l.service_id !== s!.id || l.source === 'stock' || keep.has(l.id));
  sent.forEach((l, i) => {
    // P1: details and a reminder per line; a part from stock keeps its amount and price
    const own = { detail: text(l.detail), details: detailsOf(l.details), next_due_on: l.next_due_on ?? null, next_due_km: l.next_due_km ?? null, sort_order: i + 1 };
    const existing = l.id ? byId('car_service_lines', l.id) : undefined;
    if (l.source === 'stock') {
      if (existing?.stock_movement_id) demoUpdate('car_service_lines', existing, own);
      return;
    }
    const row = { kind: l.kind, name: String(l.name).trim(), qty: l.qty ?? null, unit: text(l.unit), source: l.source ?? null, price_cents: l.price_cents ?? null, ...own };
    if (existing) demoUpdate('car_service_lines', existing, row);
    else demoInsert('car_service_lines', { service_id: s!.id, stock_movement_id: null, ...row });
  });

  // tyre sets
  const t = a.p_tyres as Row | null;
  if (t && car.owner_kind !== 'customer') {
    const off = byId('car_parts', t.off_id);
    if (off) Object.assign(off, { state: t.off_state ?? 'stored', details: { ...(off.details as Row), ...(text(t.stored_at) ? { stored_at: text(t.stored_at) } : {}), ...(text(t.tread_mm) ? { tread_mm: text(t.tread_mm) } : {}) } });
    const on = byId('car_parts', t.on_id);
    if (on) Object.assign(on, { state: 'fitted', fitted_km: values.mileage_km ?? on.fitted_km });
    const set = t.new_set as Row | null;
    if (set) {
      const brand = byId('brands', set.brand_id);
      demoInsert('car_parts', {
        car_id: car.id,
        service_id: s.id,
        kind: 'tyres',
        name: text(set.name) ?? 'Tyres',
        brand_id: set.brand_id ?? null,
        brand: brand ? { id: brand.id, name: brand.name } : null,
        part_number: null,
        bought_on: values.performed_on,
        bought_from: values.garage,
        price_cents: null,
        fitted_km: values.mileage_km,
        state: 'fitted',
        details: set.details ?? {},
        notes: null,
      });
    }
  }

  // the workshop's money: parts, and work and fees
  if (car.owner_kind === 'workshop') {
    DEMO_TABLES.transactions = table('transactions').filter((x) => x.made_by_service_id !== s!.id);
    const lines = table('car_service_lines').filter((l) => l.service_id === s!.id);
    const sum = (f: (l: Row) => boolean) => lines.filter(f).reduce((n, l) => n + Number(l.price_cents ?? 0), 0);
    const parts = sum((l) => l.kind === 'item' && l.source === 'bought');
    const costs = sum((l) => l.kind === 'work' || l.kind === 'fee');
    if (parts + costs > 0 && !a.p_paid_by) throw new Error('Who paid?');
    const external = table('accounts').find((x) => x.kind === 'external')!;
    const base = { kind: 'expense', from_account_id: a.p_paid_by, to_account_id: external.id, occurred_on: values.performed_on, counterparty: values.garage, car_id: car.id, service_id: s.id, made_by_service_id: s.id };
    const title = ENTRY_TITLES[String(values.kind)] ?? 'Service';
    if (parts > 0) demoInsert('transactions', { ...base, category: 'car_part', amount_cents: parts, description: `${title}: parts` });
    if (costs > 0) {
      const wanted = values.kind === 'inspection' ? 'technical inspection' : values.kind === 'insurance' ? 'insurance' : 'service & repairs';
      const category = table('expense_categories').find((c) => String(c.name).toLowerCase() === wanted);
      demoInsert('transactions', { ...base, category: 'car_cost', amount_cents: costs, description: title, expense_category_id: category?.id ?? null });
    }
  }
  return String(s.id);
}

/** P1b: what a car takes, written on the car, like save_car_spec(): replaced, or gone when nothing is left. */
function saveCarSpec(a: Row): string | null {
  if (!byId('cars', a.p_car_id)) throw new Error('Car not found');
  const name = String(a.p_name ?? '').trim();
  if (!name) throw new Error('What does it take?');
  const details = detailsOf(a.p_details);
  const note = text(a.p_note);
  const qty = a.p_qty == null ? null : Number(a.p_qty);
  const rows = table('car_specs');
  const had = rows.find((r) => r.car_id === a.p_car_id && String(r.name).toLowerCase() === name.toLowerCase());
  if (!Object.keys(details).length && qty === null && !note) {
    if (had) demoDelete('car_specs', [had]);
    return null;
  }
  const values = { name, details, qty, unit: text(a.p_unit), note };
  return String((had ? demoUpdate('car_specs', had, values) : demoInsert('car_specs', { car_id: a.p_car_id, ...values })).id);
}

/** What the demo's "Find online" answers: made up, and it says so (the real search reads the web: P1c). */
const DEMO_FOUND: Row[] = [
  { name: 'Engine oil', details: { viscosity: '5W-40', norm: 'VW 505.01' }, qty: 4.3, unit: 'L', note: null, sure: true },
  { name: 'Coolant', details: { spec: 'G12' }, qty: 6, unit: 'L', note: null, sure: true },
  { name: 'Brake fluid', details: { spec: 'DOT 4' }, qty: 1, unit: 'L', note: null, sure: true },
  { name: 'Gearbox oil', details: { spec: '75W-90' }, qty: 2, unit: 'L', note: 'Depends on the gearbox code', sure: false },
  { name: 'Bulbs', details: { low_beam: 'H7', high_beam: 'H1', indicators: 'PY21W' }, qty: null, unit: null, note: null, sure: true },
  { name: 'Wheels', details: { tyre_size: '195/65 R15', pressure_front: '2.0', pressure_rear: '2.0', bolt_torque: '120' }, qty: null, unit: null, note: null, sure: true },
  { name: 'Battery', details: { ah: '72', cca: '680' }, qty: null, unit: null, note: 'Bigger with air conditioning', sure: false },
].map((r) => ({ ...r, source_url: 'https://example.com/demo-source' }));

/** Like save_found_specs(): only what the car doesn't know yet (or found before). */
function saveFoundSpecs(carId: unknown, rows: Row[]): string[] {
  const filled: string[] = [];
  const entries = table('car_services').filter((s) => s.car_id === carId);
  for (const r of rows) {
    const name = String(r.name);
    const same = (x: Row) => String(x.name).trim().toLowerCase() === name.toLowerCase();
    const had = table('car_specs').find((s) => s.car_id === carId && same(s));
    if (had && !had.found_online) continue;
    const said = table('car_service_lines').some(
      (l) => entries.some((e) => e.id === l.service_id) && l.kind === 'item' && same(l) && (Object.keys((l.details as Row) ?? {}).length > 0 || text(l.detail) || l.qty != null),
    );
    if (said) continue;
    const values = { details: r.details, qty: r.qty, unit: r.unit, note: r.note, source_url: r.source_url, found_online: true };
    if (had) demoUpdate('car_specs', had, values);
    else demoInsert('car_specs', { car_id: carId, name, ...values });
    filled.push(name);
  }
  return filled;
}

/** The spec-lookup function in the demo: "searches" for 5 seconds, then fills in made-up values. */
export function demoSpecLookup(body: Row): Row {
  const car = byId('cars', body.car_id);
  if (!car) throw new Error('Car not found');
  const code = table('car_specs').find((s) => s.car_id === car.id && String(s.name).toLowerCase() === 'engine code');
  const engineCode = text((code?.details as Row | undefined)?.code);
  const lookup = demoInsert('spec_lookups', { car_id: car.id, status: 'running', engine_code: engineCode, model: 'demo', found: [], filled: [], codes: [], message: null });
  setTimeout(() => {
    const filled = saveFoundSpecs(car.id, DEMO_FOUND.filter((r) => r.sure));
    demoUpdate('spec_lookups', lookup, {
      status: 'done',
      found: DEMO_FOUND,
      filled,
      codes: engineCode ? [] : ['DEMO-1', 'DEMO-2'],
      message: 'Demo: these values are made up. The real search reads the web and links each value to its page.',
      cost_usd: 0,
      finished_at: new Date().toISOString(),
    });
  }, 5000);
  return { id: lookup.id };
}

export const DEMO_RPC: Record<string, (args: Row) => unknown> = {
  save_car_service: saveCarService,
  save_car_spec: saveCarSpec,
  add_service_stock_line: (a) => {
    const m = byId('stock_movements', a.p_movement_id);
    if (!m) throw new Error('Those parts weren’t used on this car');
    // added once: sent again, it's the same line
    const had = table('car_service_lines').find((l) => l.stock_movement_id === m.id);
    if (had) return had.id;
    m.service_id = a.p_service_id;
    const unit = (m.item as Row | undefined)?.unit as Row | undefined;
    return demoInsert('car_service_lines', {
      service_id: a.p_service_id,
      kind: 'item',
      name: String(a.p_name).trim(),
      detail: text(a.p_detail),
      details: detailsOf(a.p_details),
      qty: -Number(m.qty_delta),
      unit: unit?.name ?? null,
      source: 'stock',
      price_cents: -Number(m.value_delta_cents),
      stock_movement_id: m.id,
      sort_order: 99,
      next_due_on: a.p_next_due_on ?? null,
      next_due_km: a.p_next_due_km ?? null,
    }).id;
  },
  // parts from stock on a car (the item's history and its average price, simplified)
  post_stock_movement: (a) => {
    const item = byId('items', a.p_item_id);
    if (!item) throw new Error('Item not found');
    const qty = Number(a.p_qty_delta);
    const value = Number(a.p_value_delta_cents);
    Object.assign(item, { qty_on_hand: Number(item.qty_on_hand) + qty, stock_value_cents: Number(item.stock_value_cents) + value, version: Number(item.version) + 1 });
    return demoInsert('stock_movements', {
      item_id: item.id,
      item: { id: item.id, name: item.name, part_number: item.part_number, unit: (item.unit as Row | undefined) ?? { name: 'pcs', whole_only: true } },
      type: a.p_type,
      occurred_on: a.p_occurred_on ?? today(),
      qty_delta: qty,
      value_delta_cents: value,
      car_id: a.p_car_id ?? null,
      job_id: a.p_job_id ?? null,
      service_id: null,
      supplier: null,
      reason: a.p_reason ?? null,
      note: a.p_note ?? null,
      transaction_id: null,
      reverses_id: null,
      seq: table('stock_movements').length + 1,
    }).id;
  },
  set_movement_service: ({ p_movement_id, p_service_id }) => {
    const m = byId('stock_movements', p_movement_id);
    if (m) m.service_id = p_service_id ?? null;
  },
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
