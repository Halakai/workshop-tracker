// Made-up data for the demo (demo.html): a small workshop with two partners.
type Row = Record<string, unknown>;

const ME = '00000000-0000-4000-8000-000000000001';
const PARTNER = '00000000-0000-4000-8000-000000000002';
const WALLET = '00000000-0000-4000-8000-0000000000a0';
const OUTSIDE = '00000000-0000-4000-8000-0000000000a1';
const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const stamps = (ago = 20): Row => ({ created_at: `${day(ago)}T09:00:00Z`, created_by: ME, updated_at: `${day(ago)}T09:00:00Z`, updated_by: ME });
let n = 100;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

export const DEMO_USER = { id: ME, email: 'demo@example.com' };

const profiles: Row[] = [
  { id: ME, display_name: 'Ivan', email: 'demo@example.com', role: 'admin', is_active: true, default_share_bp: 5000, ...stamps(200) },
  { id: PARTNER, display_name: 'Marko', email: 'marko@example.com', role: 'member', is_active: true, default_share_bp: 5000, ...stamps(200) },
];

const accounts: Row[] = [
  { id: WALLET, kind: 'wallet', partner_id: null, ...stamps(200) },
  { id: OUTSIDE, kind: 'external', partner_id: null, ...stamps(200) },
  { id: id(), kind: 'partner', partner_id: ME, ...stamps(200) },
  { id: id(), kind: 'partner', partner_id: PARTNER, ...stamps(200) },
];

const contacts: Row[] = [
  { id: id(), name: 'Ana Horvat', phone: '091 234 5678', notes: null, ...stamps() },
  { id: id(), name: 'Petar Novak', phone: '098 765 4321', notes: null, ...stamps() },
  { id: id(), name: 'Auto Kuća Sjever', phone: null, notes: null, ...stamps() },
];
const contact = (i: number) => ({ id: contacts[i].id, name: contacts[i].name, phone: contacts[i].phone });

const car = (ref: string, values: Row): Row => ({
  id: id(),
  ref,
  asking_price_cents: null,
  buyer_id: null,
  buyer: null,
  colour: 'Grey',
  fuel: 'Diesel',
  listing_url: null,
  mileage_km: 214000,
  notes: null,
  purchase_date: day(40),
  sale_date: null,
  sale_mileage_km: null,
  seller_id: contacts[2].id,
  seller: contact(2),
  settled_at: null,
  status_changed_at: `${day(30)}T09:00:00Z`,
  status: 'bought',
  vin: null,
  owner_kind: 'workshop',
  owner_member_id: null,
  owner_contact_id: null,
  owner_contact: null,
  for_sale: true,
  is_private: false,
  bought_for_cents: null,
  worth_cents: null,
  worth_on: null,
  ...stamps(40),
  ...values,
});
const ownedBy = (i: number): Row => ({ owner_kind: 'customer', owner_contact_id: contacts[i].id, owner_contact: contact(i), for_sale: false, seller_id: null, seller: null });
const cars: Row[] = [
  car('CAR-003', { make: 'Volkswagen', model: 'Golf', generation: 'IV (1J)', year: 2002, engine: '1.9 TDI 96 kW (130 HP)', plate: 'ZG1234AB', status: 'in_repair' }),
  car('CAR-002', { make: 'Škoda', model: 'Octavia', generation: 'II (1Z)', year: 2008, engine: '1.9 TDI 77 kW (105 HP)', plate: 'ČK555CD', status: 'listed', asking_price_cents: 420000 }),
  car('CAR-001', { make: 'BMW', model: '3 Series', generation: 'E46', year: 2003, engine: '320d 2.0 110 kW (150 HP)', plate: null, status: 'sold', sale_date: day(60), buyer: contact(0), settled_at: `${day(50)}T09:00:00Z` }),
  // the workshop's own van, a private car of yours, the partner's car, and two customers' cars
  car('CAR-004', { make: 'Volkswagen', model: 'Caddy', generation: null, year: 2009, engine: '1.9 TDI 77 kW (105 HP)', plate: 'ZG4455RA', for_sale: false, colour: 'White', mileage_km: 301000, bought_for_cents: 350000, worth_cents: 320000, worth_on: day(30) }),
  car('CAR-005', { make: 'Opel', model: 'Astra', generation: 'H', year: 2007, engine: '1.9 CDTI 88 kW (120 HP)', plate: 'ZG777IV', owner_kind: 'member', owner_member_id: ME, for_sale: false, is_private: true, seller_id: null, seller: null, mileage_km: 243500, colour: 'Black', bought_for_cents: 380000, worth_cents: 250000, worth_on: day(60) }),
  car('CAR-006', { make: 'Škoda', model: 'Octavia', generation: 'I (1U)', year: 2004, engine: '1.9 TDI 66 kW (90 HP)', plate: 'ZG100MK', owner_kind: 'member', owner_member_id: PARTNER, for_sale: false, seller_id: null, seller: null, mileage_km: 388000, ...stamps(70), created_by: PARTNER }),
  car('CAR-007', { make: 'Volkswagen', model: 'Passat', generation: 'B5.5 (3BG)', year: 2003, engine: '1.9 TDI 96 kW (130 HP)', plate: 'VŽ987XY', colour: 'Blue', mileage_km: null, ...ownedBy(0), ...stamps(200) }),
  car('CAR-008', { make: 'Renault', model: 'Megane', generation: 'II', year: 2006, engine: '1.5 dCi 78 kW (106 HP)', plate: 'KR321EF', colour: 'Red', mileage_km: null, ...ownedBy(1), ...stamps(6) }),
];
const car_summaries: Row[] = [
  { car_id: cars[0].id, purchase_cents: 90000, stock_cents: 8200, parts_cents: 21500, other_costs_cents: 4300, sale_cents: 0, sale_count: 0 },
  { car_id: cars[1].id, purchase_cents: 260000, stock_cents: 4100, parts_cents: 38000, other_costs_cents: 9000, sale_cents: 0, sale_count: 0 },
  { car_id: cars[2].id, purchase_cents: 180000, stock_cents: 6000, parts_cents: 42000, other_costs_cents: 7000, sale_cents: 310000, sale_count: 1 },
  { car_id: cars[3].id, purchase_cents: 0, stock_cents: 3200, parts_cents: 14000, other_costs_cents: 25000, sale_cents: 0, sale_count: 0 },
];

const job = (ref: string, customer: number, values: Row): Row => ({
  id: id(),
  ref,
  customer_id: contacts[customer].id,
  customer: contact(customer),
  car_vin: null,
  car_id: null,
  mileage_km: null,
  done_on: null,
  invoice_date: null,
  invoice_number: null,
  notes: null,
  settled_at: null,
  ...stamps(6),
  ...values,
});
const jobs: Row[] = [
  job('JOB-012', 0, { car_id: cars[6].id, mileage_km: 251300, car_make: 'Volkswagen', car_model: 'Passat', car_generation: 'B5.5 (3BG)', car_year: 2003, car_engine: '1.9 TDI 96 kW (130 HP)', car_plate: 'VŽ987XY', description: 'Big service: timing belt, water pump, all filters', labor_price_cents: 0, status: 'open' }),
  job('JOB-011', 1, { car_id: cars[7].id, mileage_km: 176400, car_make: 'Renault', car_model: 'Megane', car_generation: 'II', car_year: 2006, car_engine: '1.5 dCi 78 kW (106 HP)', car_plate: 'KR321EF', description: 'Front brake discs and pads', labor_price_cents: 0, status: 'done', done_on: day(3) }),
  job('JOB-008', 0, { car_id: cars[6].id, mileage_km: 236900, car_make: 'Volkswagen', car_model: 'Passat', car_generation: 'B5.5 (3BG)', car_year: 2003, car_engine: '1.9 TDI 96 kW (130 HP)', car_plate: 'VŽ987XY', description: 'Oil and filters, rear brake pads', labor_price_cents: 0, status: 'paid', done_on: day(190), ...stamps(195) }),
];

// the work done before (R7-2): remembered by name, with its kind
const work_types: Row[] = (
  [
    ['Timing belt and water pump', 'service'],
    ['Oil and filters', 'service'],
    ['Front brake discs and pads', 'repair'],
    ['Rear brake pads', 'repair'],
    ['Wheel alignment', 'tyres'],
    ['Diagnostics', null],
  ] as const
).map(([name, kind]) => ({ id: id(), name, kind, ...stamps(200) }));
const typeNamed = (name: string) => work_types.find((t) => t.name === name)!;

const jobLine = (j: Row, ago: number, values: Row): Row => ({
  id: id(),
  job_id: j.id,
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
  ...stamps(ago),
  ...values,
});
const ticked = (ago: number): Row => ({ done_at: `${day(ago)}T15:00:00Z`, done_by: ME });
const work = (j: Row, ago: number, name: string, values: Row): Row => {
  const t = typeNamed(name);
  return jobLine(j, ago, { kind: 'work', description: name, work_type_id: t.id, work_kind: t.kind, ...values });
};
// parts bought for jobs: the line and its purchase (added to the money below)
const jobPurchases: Row[] = [];
const bought = (j: Row, ago: number, description: string, price: number, cost: number, values: Row = {}): Row => {
  const purchase = { id: id(), amount_cents: cost, from_account_id: WALLET, counterparty: 'Tokić', occurred_on: day(ago) };
  jobPurchases.push({ ...purchase, job_id: j.id, description, ...stamps(ago) });
  return jobLine(j, ago, { kind: 'bought', description, sale_price_cents: price, transaction_id: purchase.id, purchase, ...values });
};

const [belt, oil] = [
  work(jobs[0], 5, 'Timing belt and water pump', { qty: 4, unit: 'h', hourly_rate_cents: 3000, sale_price_cents: 12000 }),
  work(jobs[0], 5, 'Oil and filters', { sale_price_cents: 6000, ...ticked(1) }),
];
const discs = work(jobs[1], 4, 'Front brake discs and pads', { sale_price_cents: 6000, ...ticked(3) });
const job_lines: Row[] = [
  belt,
  oil,
  bought(jobs[0], 5, 'Timing belt kit with water pump', 16900, 13200, { work_line_id: belt.id }),
  bought(jobs[0], 5, 'Filters: oil, air, fuel, pollen', 6500, 4700, { work_line_id: oil.id, ...ticked(1) }),
  jobLine(jobs[0], 5, { kind: 'other', description: 'Disposal of old oil', sale_price_cents: 500 }),
  discs,
  bought(jobs[1], 4, 'Brake discs and pads, front (TRW)', 11500, 8200, { work_line_id: discs.id, ...ticked(3) }),
  work(jobs[2], 195, 'Oil and filters', { sale_price_cents: 3500, ...ticked(190) }),
  work(jobs[2], 195, 'Rear brake pads', { sale_price_cents: 1500, ...ticked(190) }),
];

const category = { id: id(), name: 'Filters', code: 'FIL' };
const unit = { id: id(), name: 'pcs', whole_only: true };
const item = (name: string, part_number: string, qty: number, min: number, value: number): Row => ({
  id: id(),
  name,
  part_number,
  archived_at: null,
  brand_id: null,
  brand: { id: id(), name: 'MANN', code: 'MANN' },
  category_id: category.id,
  category,
  unit_id: unit.id,
  unit,
  location: 'Shelf A2',
  manufacturer_ref: null,
  min_qty: min,
  notes: null,
  qty_on_hand: qty,
  stock_value_cents: value,
  version: 1,
  ...stamps(90),
});
const items: Row[] = [
  item('Oil filter 1.9 TDI PD', 'FIL-MANN-001', 1, 2, 700),
  item('Air filter Octavia II', 'FIL-MANN-002', 4, 1, 4400),
  item('Engine oil 5W-40 VW 505.01', 'FLD-CAST-001', 12, 5, 8400),
];
// oil comes in litres
Object.assign(items[2], { unit: { id: id(), name: 'L', whole_only: false }, brand: { id: id(), name: 'Castrol', code: 'CAST' } });

// 4.5 L of oil from stock on JOB-008, fitted with its oil change
const jobOilMovement: Row = {
  id: id(),
  seq: 0,
  item_id: items[2].id,
  item: { id: items[2].id, name: items[2].name, part_number: items[2].part_number, unit: { name: 'L', whole_only: false } },
  type: 'use_job',
  occurred_on: day(190),
  qty_delta: -4.5,
  value_delta_cents: -3150,
  car_id: null,
  job_id: jobs[2].id,
  service_id: null,
  supplier: null,
  reason: null,
  note: null,
  transaction_id: null,
  reverses_id: null,
  ...stamps(190),
};
job_lines.push(
  jobLine(jobs[2], 190, {
    kind: 'stock',
    description: items[2].name,
    qty: 4.5,
    unit: 'L',
    sale_price_cents: 9800,
    stock_movement_id: jobOilMovement.id,
    movement: { id: jobOilMovement.id, item_id: items[2].id, qty_delta: -4.5, value_delta_cents: -3150 },
    work_line_id: job_lines[7].id,
    ...ticked(190),
  }),
);

const tool = (name: string, code: string, values: Row = {}): Row => ({
  id: id(),
  name,
  code,
  bought_from: null,
  bought_on: null,
  brand_id: null,
  brand: null,
  category_id: id(),
  category: { id: id(), name: 'Hand tools', sort_order: 1 },
  condition: 'good',
  gone_on: null,
  gone_reason: null,
  lent_on: null,
  lent_to: null,
  location: 'Cabinet 1',
  model: null,
  notes: null,
  owner_id: null,
  payment: null,
  price_cents: 4500,
  qty: 1,
  serial_number: null,
  transaction_id: null,
  warranty_until: null,
  ...stamps(90),
  ...values,
});
const tools: Row[] = [tool('Torque wrench 40–200 Nm', 'T-001'), tool('PD locking tool set T10050', 'T-002', { lent_to: 'Marko', lent_on: day(12) }), tool('Spring compressor', 'T-003')];

// entries (V2, by kind since R7-3): your private Astra, the workshop's van, Ana's Passat
const service_types: Row[] = ['Small service', 'Big service', 'Timing belt', 'Brakes', 'A/C service', 'Gearbox oil', 'Battery', 'Other'].map((name, i) => ({
  id: id(),
  name,
  sort_order: (i + 1) * 10,
  ...stamps(200),
}));
const typeOf = (name: string) => {
  const t = service_types.find((s) => s.name === name)!;
  return { service_type_id: t.id, type: { id: t.id, name } };
};
const service = (car: Row, ago: number, values: Row): Row => ({
  id: id(),
  car_id: car.id,
  performed_on: day(ago),
  mileage_km: null,
  service_type_id: null,
  type: null,
  description: null,
  garage: null,
  labor_cents: null,
  notes: null,
  kind: 'service',
  paid_by: null,
  result: null,
  defects: null,
  valid_from: null,
  valid_until: null,
  policy_number: null,
  cover: null,
  problem: null,
  system: null,
  next_due_on: null,
  next_due_km: null,
  ...stamps(ago),
  ...values,
});
const [astra, van, passat] = [cars[4], cars[3], cars[6]];
const yearAfter = (ago: number) => day(ago - 365);
const car_services: Row[] = [
  service(astra, 25, { id: '00000000-0000-4000-9000-000000000001', mileage_km: 241800, ...typeOf('Small service'), description: 'Checked the brakes and the coolant, all good' }),
  service(astra, 30, { kind: 'tyres', mileage_km: 241500, garage: 'Vulkanizer Horvat', next_due_on: '2027-04-15' }),
  service(astra, 340, { kind: 'inspection', mileage_km: 216000, garage: 'STP Zagreb', result: 'passed', valid_until: yearAfter(340) }),
  service(astra, 338, { kind: 'insurance', garage: 'Croatia osiguranje', cover: 'ao', policy_number: 'AO-2025-114477', valid_from: day(338), valid_until: yearAfter(338) }),
  service(van, 12, { kind: 'repair', mileage_km: 300800, system: 'brakes', problem: 'Brakes squealing, front pads worn down', description: 'Front pads and discs', paid_by: WALLET }),
  service(passat, 500, { mileage_km: 210000, ...typeOf('Timing belt'), description: 'Belt kit and water pump, before it came to us', garage: 'VW servis Kovač' }),
  // an older service on your Astra: the timing belt (its own reminder, years away) and the brake fluid
  service(astra, 700, { mileage_km: 198500, ...typeOf('Timing belt'), description: 'Belt kit, water pump and fresh coolant' }),
];
// what the entries are made of
const entryLine = (s: Row, values: Row): Row => ({
  id: id(),
  service_id: s.id,
  detail: null,
  qty: null,
  unit: null,
  source: null,
  price_cents: null,
  stock_movement_id: null,
  sort_order: 0,
  details: {},
  next_due_on: null,
  next_due_km: null,
  ...stamps(Math.max(0, Math.round((Date.now() - Date.parse(String(s.performed_on))) / 86_400_000))),
  ...values,
});
const astraOilMovementId = id();
const car_service_lines: Row[] = [
  entryLine(car_services[0], {
    kind: 'item',
    name: 'Engine oil',
    detail: '5W-40 · VW 505.01 · Castrol',
    details: { viscosity: '5W-40', norm: 'VW 505.01', brand: 'Castrol' },
    qty: 4,
    unit: 'L',
    source: 'stock',
    price_cents: 2800,
    stock_movement_id: astraOilMovementId,
    sort_order: 1,
    next_due_km: 256800,
    next_due_on: day(25 - 365),
  }),
  entryLine(car_services[0], { kind: 'item', name: 'Oil filter', detail: 'MANN · HU 712/11 x', details: { brand: 'MANN', part_no: 'HU 712/11 x' }, source: 'bought', price_cents: 900, sort_order: 2 }),
  entryLine(car_services[0], { kind: 'item', name: 'Air filter', detail: 'MANN C 30 005', source: 'bought', price_cents: 1600, sort_order: 3, next_due_km: 271800, next_due_on: day(25 - 730) }),
  entryLine(car_services[1], { kind: 'work', name: 'Seasonal swap', price_cents: 2000, sort_order: 1 }),
  entryLine(car_services[1], { kind: 'work', name: 'Balancing', price_cents: 1200, sort_order: 2 }),
  entryLine(car_services[2], { kind: 'fee', name: 'Technical inspection', price_cents: 2800, sort_order: 1 }),
  entryLine(car_services[2], { kind: 'fee', name: 'Registration', price_cents: 4500, sort_order: 2 }),
  entryLine(car_services[2], { kind: 'fee', name: 'Road fee', price_cents: 12000, sort_order: 3 }),
  entryLine(car_services[3], { kind: 'fee', name: 'AO insurance', price_cents: 29000, sort_order: 1 }),
  entryLine(car_services[4], { kind: 'item', name: 'Brake pads front', detail: 'TRW', source: 'bought', price_cents: 6000, sort_order: 1 }),
  entryLine(car_services[4], { kind: 'item', name: 'Brake discs front', detail: 'TRW', source: 'bought', price_cents: 8000, sort_order: 2 }),
  entryLine(car_services[5], { kind: 'item', name: 'Timing belt kit', detail: 'INA · 530 0550 10', details: { brand: 'INA', part_no: '530 0550 10' }, source: 'had', sort_order: 1, next_due_km: 330000, next_due_on: day(500 - 1826) }),
  entryLine(car_services[5], { kind: 'work', name: 'Work (VW servis Kovač)', price_cents: 45000, sort_order: 2 }),
  entryLine(car_services[6], { kind: 'item', name: 'Timing belt kit', detail: 'Contitech · CT1028K2', details: { brand: 'Contitech', part_no: 'CT1028K2' }, source: 'bought', price_cents: 14500, sort_order: 1, next_due_km: 318500, next_due_on: day(700 - 1826) }),
  entryLine(car_services[6], { kind: 'item', name: 'Water pump', detail: 'SKF · VKPC 81230', details: { brand: 'SKF', part_no: 'VKPC 81230' }, source: 'bought', price_cents: 6500, sort_order: 2 }),
  entryLine(car_services[6], { kind: 'item', name: 'Coolant', detail: 'G12+ · to -30 °C', details: { spec: 'G12+', protects_c: '-30' }, qty: 6, unit: 'L', source: 'bought', price_cents: 2400, sort_order: 3, next_due_on: day(700 - 1826) }),
  entryLine(car_services[6], { kind: 'item', name: 'Brake fluid', detail: 'DOT 4', details: { spec: 'DOT 4' }, qty: 1, unit: 'L', source: 'bought', price_cents: 1200, sort_order: 4, next_due_on: day(700 - 730) }),
];
// the checklist as the P1 and P1b migrations make it: fields, how often it's due, which engines, where it is on the
// car's sheet, sheet-only items (docs/PLAN.md §15)
const fBrand = { key: 'brand', label: 'Brand', type: 'text' };
const fPart = { key: 'part_no', label: 'Part no.', type: 'text' };
const brandPart = [fBrand, fPart];
const measured = (label: string) => [fBrand, fPart, { key: 'before_mm', label, type: 'number', unit: 'mm', short: 'before', measured: true }];
const discFields = [
  fBrand,
  fPart,
  { key: 'size', label: 'Size', type: 'text', placeholder: 'e.g. 288 × 25 mm' },
  { key: 'min_mm', label: 'Minimum', type: 'number', unit: 'mm', short: 'min' },
  { key: 'before_mm', label: 'Measured before', type: 'number', unit: 'mm', short: 'before', measured: true },
];
type ChecklistSeed = readonly [string, string | null, readonly object[], number | null, number | null, string | null, string, number, boolean?];
const service_items: Row[] = (
  [
    ['Engine code', null, [{ key: 'code', label: 'Code', type: 'text', placeholder: 'e.g. BXE' }], null, null, null, 'engine', 5, false],
    ['Engine oil', 'L', [{ key: 'viscosity', label: 'Viscosity', type: 'text', options: ['0W-20', '0W-30', '5W-30', '5W-40', '10W-40', '15W-40'] }, { key: 'norm', label: 'Norm', type: 'text', placeholder: 'e.g. VW 507.00' }, fBrand], 15000, 12, null, 'engine', 10],
    ['Oil filter', null, brandPart, null, null, null, 'engine', 20],
    ['Air filter', null, brandPart, 30000, 24, null, 'engine', 30],
    ['Cabin filter', null, brandPart, null, 12, null, 'cooling', 40],
    ['Fuel filter', null, brandPart, 30000, 24, null, 'engine', 50],
    ['Spark plugs', null, brandPart, 60000, 48, 'petrol', 'engine', 60],
    ['Glow plugs', null, brandPart, null, null, 'diesel', 'engine', 70],
    ['Brake fluid', 'L', [{ key: 'spec', label: 'Spec', type: 'choice', options: ['DOT 4', 'DOT 4 LV', 'DOT 5.1'] }, { key: 'water_pct', label: 'Water before', type: 'number', unit: '%', short: 'water', measured: true }], null, 24, null, 'brakes', 80],
    ['Coolant', 'L', [{ key: 'spec', label: 'Type', type: 'text', options: ['G11', 'G12', 'G12+', 'G12++', 'G13'] }, { key: 'protects_c', label: 'Protects to', type: 'number', unit: '°C', short: 'to', measured: true }], null, 60, null, 'cooling', 90],
    ['Gearbox', null, [{ key: 'type', label: 'Type', type: 'text', options: ['Manual 5-speed', 'Manual 6-speed', 'Automatic', 'DSG 6', 'DSG 7', 'CVT'] }, { key: 'code', label: 'Code', type: 'text', placeholder: 'e.g. JCR' }], null, null, null, 'gearbox', 95, false],
    ['Gearbox oil', 'L', [{ key: 'spec', label: 'Spec', type: 'text', options: ['75W-80', '75W-90', 'ATF', 'DSG'] }, fBrand], 60000, null, null, 'gearbox', 100],
    ['Gearbox filter', null, brandPart, null, null, null, 'gearbox', 105],
    ['Timing belt kit', null, brandPart, 120000, 60, null, 'engine', 110],
    ['Water pump', null, brandPart, null, null, null, 'engine', 120],
    ['Auxiliary belt', null, brandPart, null, null, null, 'engine', 130],
    ['Power steering fluid', 'L', [{ key: 'spec', label: 'Spec', type: 'text', options: ['ATF Dexron III', 'CHF 11S'] }, fBrand], null, null, null, 'other', 135],
    ['Brake pads front', null, measured('Left before'), null, null, null, 'brakes', 140],
    ['Brake pads rear', null, measured('Left before'), null, null, null, 'brakes', 150],
    ['Brake discs front', null, discFields, null, null, null, 'brakes', 160],
    ['Brake discs rear', null, discFields, null, null, null, 'brakes', 170],
    ['Wiper blades', null, brandPart, null, null, null, 'other', 180],
    ['Refrigerant', 'g', [{ key: 'type', label: 'Type', type: 'choice', options: ['R134a', 'R1234yf'] }, { key: 'leaks', label: 'Leak test', type: 'choice', options: ['No leaks', 'Leaking'], measured: true }], null, 24, null, 'cooling', 185],
    ['Battery', null, [fBrand, { key: 'ah', label: 'Capacity', type: 'number', unit: 'Ah' }, { key: 'cca', label: 'Cold cranking', type: 'number', unit: 'A' }], null, null, null, 'electrical', 190],
    [
      'Bulbs',
      null,
      [
        { key: 'low_beam', label: 'Low beam', type: 'text', options: ['H1', 'H4', 'H7', 'D1S', 'D3S'], short: 'low' },
        { key: 'high_beam', label: 'High beam', type: 'text', options: ['H1', 'H7', 'H9'], short: 'high' },
        { key: 'fog', label: 'Fog lights', type: 'text', options: ['H8', 'H11', 'HB4'], short: 'fog' },
        { key: 'indicators', label: 'Indicators', type: 'text', options: ['PY21W', 'WY21W', 'P21W'], short: 'indicators' },
      ],
      null,
      null,
      null,
      'electrical',
      200,
      false,
    ],
    [
      'Wheels',
      null,
      [
        { key: 'tyre_size', label: 'Tyre size', type: 'text', placeholder: 'e.g. 205/55 R16' },
        { key: 'pressure_front', label: 'Pressure front', type: 'number', unit: 'bar', short: 'front' },
        { key: 'pressure_rear', label: 'Pressure rear', type: 'number', unit: 'bar', short: 'rear' },
        { key: 'bolt_torque', label: 'Wheel bolts', type: 'number', unit: 'Nm', short: 'bolts' },
      ],
      null,
      null,
      null,
      'other',
      210,
      false,
    ],
  ] as ChecklistSeed[]
).map(([name, unit, fields, interval_km, interval_months, only_fuel, section, sort_order, on_services = true]) => ({
  id: id(),
  name,
  unit,
  fields,
  interval_km,
  interval_months,
  only_fuel,
  section,
  on_services,
  sort_order,
  ...stamps(200),
}));
// what's written on the cars themselves ("What this car takes"): your Astra's wheels and bulbs, the Passat's oil
const spec = (c: Row, ago: number, name: string, details: Row, extra: Row = {}): Row => ({
  id: id(),
  car_id: c.id,
  name,
  details,
  qty: null,
  unit: null,
  note: null,
  ...stamps(ago),
  ...extra,
});
const car_specs: Row[] = [
  spec(astra, 20, 'Engine code', { code: 'Z19DTL' }),
  spec(astra, 20, 'Wheels', { tyre_size: '205/55 R16', pressure_front: '2.2', pressure_rear: '2.0', bolt_torque: '110' }),
  spec(astra, 20, 'Bulbs', { low_beam: 'H7', high_beam: 'H1', indicators: 'PY21W' }),
  spec(passat, 180, 'Engine oil', { viscosity: '5W-40', norm: 'VW 505.01' }, { qty: 4.3, unit: 'L', note: 'Check the level cold' }),
  spec(passat, 180, 'Brake discs front', { brand: 'ATE', size: '288 × 25 mm', min_mm: '22' }),
];
// what each kind of service ticks
const TEMPLATES: Record<string, string[]> = {
  'Small service': ['Engine oil', 'Oil filter'],
  'Big service': ['Engine oil', 'Oil filter', 'Air filter', 'Cabin filter', 'Fuel filter', 'Spark plugs'],
  'Timing belt': ['Timing belt kit', 'Water pump', 'Auxiliary belt', 'Coolant'],
  Brakes: ['Brake pads front', 'Brake discs front', 'Brake fluid'],
  'A/C service': ['Refrigerant', 'Cabin filter'],
  'Gearbox oil': ['Gearbox oil', 'Gearbox filter'],
  Battery: ['Battery'],
};
const service_type_items: Row[] = Object.entries(TEMPLATES).flatMap(([type, names]) =>
  names.map((name) => ({
    service_type_id: service_types.find((t) => t.name === type)!.id,
    service_item_id: service_items.find((i) => i.name === name)!.id,
    created_at: day(200),
    created_by: null,
  })),
);
const brand = (name: string) => ({ id: id(), name });
const part = (values: Row): Row => ({
  id: id(),
  car_id: astra.id,
  service_id: null,
  brand_id: null,
  brand: null,
  part_number: null,
  bought_on: null,
  bought_from: null,
  price_cents: null,
  fitted_km: null,
  state: 'fitted',
  details: {},
  notes: null,
  ...stamps(30),
  ...values,
});
const car_parts: Row[] = [
  part({ id: '00000000-0000-4000-9000-000000000101', kind: 'tyres', name: 'Winter tyres', brand: brand('Nokian'), price_cents: 36000, bought_on: day(400), bought_from: 'Vulkanizer Horvat', fitted_km: 241500, service_id: car_services[1].id, details: { season: 'winter', size: '205/55 R16', load_speed: '91H', dot: '3823', count: '4', on_rims: 'yes' } }),
  part({ kind: 'tyres', name: 'Summer tyres', brand: brand('Michelin'), price_cents: 42000, bought_on: day(600), bought_from: 'Vulkanizer Horvat', fitted_km: 222000, state: 'stored', details: { season: 'summer', size: '205/55 R16', load_speed: '91V', dot: '1219', count: '4', tread_mm: '5', on_rims: 'no' }, notes: 'In the attic' }),
  part({ kind: 'battery', name: 'Battery', brand: brand('Varta'), part_number: 'E11', price_cents: 11500, bought_on: day(250), bought_from: 'Tokić', fitted_km: 230100, details: { capacity_ah: '74', cca: '680', technology: 'standard', warranty_until: '2028-03-12' } }),
  // the van's tyres (R7-3: the workshop's own vehicles keep parts too; their money goes in as entries and costs)
  part({ car_id: van.id, kind: 'tyres', name: 'All-season tyres', brand: brand('Continental'), bought_on: day(300), fitted_km: 290000, details: { season: 'all_season', size: '195/65 R15', count: '4' } }),
];

const txn = (values: Row): Row => ({
  id: id(),
  car_id: null,
  car: null,
  job_id: null,
  service_id: null,
  made_by_service_id: null,
  counterparty: null,
  currency: 'EUR',
  description: null,
  expense_category_id: null,
  expense_category: null,
  settlement_id: null,
  ...stamps(10),
  ...values,
});
const carOf = (c: Row) => ({ id: c.id, ref: c.ref, make: c.make, model: c.model, year: c.year });
const transactions: Row[] = [
  txn({ kind: 'deposit', category: 'deposit', amount_cents: 300000, from_account_id: accounts[2].id, to_account_id: WALLET, occurred_on: day(190) }),
  txn({ kind: 'income', category: 'car_sale', amount_cents: 310000, from_account_id: OUTSIDE, to_account_id: WALLET, occurred_on: day(60), car_id: cars[2].id, car: carOf(cars[2]), counterparty: 'Ana Horvat' }),
  txn({ kind: 'expense', category: 'car_purchase', amount_cents: 260000, from_account_id: WALLET, to_account_id: OUTSIDE, occurred_on: day(45), car_id: cars[1].id, car: carOf(cars[1]), description: 'Purchase' }),
  txn({ kind: 'expense', category: 'car_purchase', amount_cents: 90000, from_account_id: WALLET, to_account_id: OUTSIDE, occurred_on: day(40), car_id: cars[0].id, car: carOf(cars[0]), description: 'Purchase', counterparty: 'Auto Kuća Sjever' }),
  txn({ kind: 'expense', category: 'car_part', amount_cents: 21500, from_account_id: WALLET, to_account_id: OUTSIDE, occurred_on: day(22), car_id: cars[0].id, car: carOf(cars[0]), description: 'Front struts, pair', counterparty: 'Tokić' }),
  txn({ kind: 'expense', category: 'workshop_expense', amount_cents: 8900, from_account_id: WALLET, to_account_id: OUTSIDE, occurred_on: day(9), description: 'Electricity' }),
  txn({ kind: 'expense', category: 'car_part', amount_cents: 14000, from_account_id: WALLET, to_account_id: OUTSIDE, occurred_on: day(12), car_id: van.id, car: carOf(van), description: 'Repair: parts', counterparty: 'Tokić', service_id: car_services[4].id, made_by_service_id: car_services[4].id }),
  ...jobPurchases.map((p) => txn({ kind: 'expense', category: 'job_part', from_account_id: WALLET, to_account_id: OUTSIDE, ...p })),
  txn({ kind: 'income', category: 'job_payment', amount_cents: 14800, from_account_id: OUTSIDE, to_account_id: WALLET, occurred_on: day(188), job_id: jobs[2].id }),
];

const makes: [string, string, [string, [string, number, number, [string, string][]][]][]][] = [
  [
    'Volkswagen',
    'volkswagen.svg',
    [
      ['Golf', [['IV (1J)', 1997, 2003, [['1.9 TDI 96 kW (130 HP)', 'Diesel'], ['1.4 16V 55 kW (75 HP)', 'Petrol']]], ['V (1K)', 2003, 2008, [['1.9 TDI 77 kW (105 HP)', 'Diesel']]]]],
      ['Passat', [['B5 (3B)', 1996, 2000, [['1.9 TDI 81 kW (110 HP)', 'Diesel']]], ['B5.5 (3BG)', 2000, 2005, [['1.9 TDI 96 kW (130 HP)', 'Diesel'], ['1.8 T 110 kW (150 HP)', 'Petrol'], ['V6 2.5 TDI 120 kW (163 HP)', 'Diesel']]], ['B6 (3C)', 2005, 2010, [['2.0 TDI 103 kW (140 HP)', 'Diesel']]]]],
    ],
  ],
  ['Škoda', 'skoda.svg', [['Octavia', [['I (1U)', 1996, 2010, [['1.9 TDI 66 kW (90 HP)', 'Diesel']]], ['II (1Z)', 2004, 2013, [['1.9 TDI 77 kW (105 HP)', 'Diesel'], ['2.0 TDI 103 kW (140 HP)', 'Diesel']]]]]]],
  ['BMW', 'bmw.svg', [['3 Series', [['E46', 1998, 2006, [['320d 2.0 110 kW (150 HP)', 'Diesel']]]]]]],
  ['Opel', 'opel.svg', [['Astra', [['H', 2004, 2010, [['1.9 CDTI 88 kW (120 HP)', 'Diesel']]]]]]],
  ['Renault', 'renault.svg', [['Megane', [['II', 2002, 2009, [['1.5 dCi 78 kW (106 HP)', 'Diesel']]]]]]],
];
const car_makes: Row[] = [];
const car_models: Row[] = [];
const car_generations: Row[] = [];
for (const [name, logo, models] of makes) {
  const make = { id: id(), name, logo };
  car_makes.push(make);
  for (const [modelName, generations] of models) {
    const model = { id: id(), make_id: make.id, name: modelName };
    car_models.push(model);
    for (const [gen, from, to, engines] of generations) {
      car_generations.push({
        id: id(),
        model_id: model.id,
        name: gen,
        year_from: from,
        year_to: to,
        engines: engines.map(([engine, fuel]) => ({ id: id(), name: engine, fuel, power_kw: Number(/(\d+) kW/.exec(engine)?.[1] ?? 0) })),
      });
    }
  }
}

const activity_log: Row[] = [
  { id: id(), at: `${day(0)}T08:12:00Z`, actor_id: ME, entity_type: 'job', entity_id: jobs[0].id, action: 'created', summary: 'Job JOB-012 added: Ana Horvat, Volkswagen Passat' },
  { id: id(), at: `${day(3)}T16:40:00Z`, actor_id: PARTNER, entity_type: 'job', entity_id: jobs[1].id, action: 'status', summary: 'Job JOB-011 is done' },
  { id: id(), at: `${day(12)}T10:05:00Z`, actor_id: PARTNER, entity_type: 'tool', entity_id: tools[1].id, action: 'lent', summary: 'PD locking tool set T10050 lent to Marko' },
];

export const DEMO_TABLES: Record<string, Row[]> = {
  profiles,
  accounts,
  contacts,
  cars,
  car_summaries,
  jobs,
  work_types,
  job_lines,
  items,
  tools,
  transactions,
  car_makes,
  car_models,
  car_generations,
  activity_log,
  car_manuals: [],
  expense_categories: ['Registration / transfer', 'Technical inspection', 'Transport / towing', 'Ads', 'Insurance', 'Service & repairs', 'Tools', 'Other'].map((name, i) => ({
    id: id(),
    name,
    sort_order: (i + 1) * 10,
    ...stamps(200),
  })),
  service_types,
  car_services,
  car_parts,
  car_service_lines,
  car_specs,
  spec_lookups: [] as Row[],
  service_items,
  service_type_items,
  // 4 L of oil from workshop stock into the Astra's small service (charged to you)
  stock_movements: [
    jobOilMovement,
    {
      id: astraOilMovementId,
      seq: 1,
      item_id: items[2].id,
      item: { id: items[2].id, name: items[2].name, part_number: items[2].part_number, unit: { name: 'L', whole_only: false } },
      type: 'use_car',
      occurred_on: day(25),
      qty_delta: -4,
      value_delta_cents: -2800,
      car_id: astra.id,
      job_id: null,
      service_id: car_services[0].id,
      supplier: null,
      reason: null,
      note: null,
      transaction_id: null,
      reverses_id: null,
      ...stamps(25),
    },
  ],
  car_shares: cars.filter((c) => c.owner_kind === 'workshop').flatMap((c) => [ME, PARTNER].map((p) => ({ car_id: c.id, partner_id: p, share_bp: 5000 }))),
  job_shares: jobs.flatMap((j) => [ME, PARTNER].map((p) => ({ job_id: j.id, partner_id: p, share_bp: 5000 }))),
  settings: [{ id: true, workshop_name: 'Demo workshop', address: null, email: null, iban: null, invoice_footer: null, invoice_title: 'Invoice', last_export_at: `${day(3)}T09:00:00Z`, logo_data_url: null, phone: null, website: null, ...stamps(200) }],
};
