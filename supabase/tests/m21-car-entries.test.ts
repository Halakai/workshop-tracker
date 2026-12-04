import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';
import { toPostStockMovementArgs } from '@/features/inventory/rpc';
import { buildPurchase, buildUseOnCar, type MovementInput } from '@/domain/stock';

// R7-3: a car's entries by kind, their lines, money, tyre sets and parts from stock (docs/PLAN.md §14)

let ownerId: string;
let asOwner: Client;
let asOther: Client;
let asAdmin: Client;
let wallet: string;
let categoryId: string;
let litres: string;
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const eo = testEmail('entries-owner');
  const ex = testEmail('entries-other');
  const ea = testEmail('entries-admin');
  ownerId = await createAuthUser(eo);
  const otherId = await createAuthUser(ex);
  const adminId = await createAuthUser(ea);
  const { error } = await service.from('profiles').insert([
    { id: ownerId, display_name: 'Entries Owner', email: eo, role: 'member', default_share_bp: 0 },
    { id: otherId, display_name: 'Entries Other', email: ex, role: 'member', default_share_bp: 0 },
    { id: adminId, display_name: 'Entries Admin', email: ea, role: 'admin', default_share_bp: 0 },
  ]);
  if (error) throw error;
  asOwner = await signIn(eo);
  asOther = await signIn(ex);
  asAdmin = await signIn(ea);
  wallet = (await service.from('accounts').select('id').eq('kind', 'wallet').single()).data!.id;
  categoryId = (await service.from('item_categories').select('id').eq('code', 'FLD').single()).data!.id;
  litres = (await service.from('units').select('id').eq('name', 'L').single()).data!.id;
});

async function addCar(values: Record<string, unknown>) {
  const { data, error } = await asOwner.from('cars').insert({ ref: uniqueText('E'), make: 'VW', model: 'Caddy', ...values }).select().single();
  if (error) throw error;
  return data;
}
const van = () => addCar({ for_sale: false });
const privateCar = () => addCar({ owner_kind: 'member', owner_member_id: ownerId, is_private: true });
async function customerCar() {
  const { data: c } = await service.from('contacts').insert({ name: uniqueText('Entries customer') }).select().single();
  return addCar({ owner_kind: 'customer', owner_contact_id: c!.id });
}

const save = (args: { id?: string; carId: string; entry: Record<string, unknown>; lines?: Record<string, unknown>[]; paidBy?: string | null; tyres?: Record<string, unknown> }, client: Client = asOwner) =>
  client.rpc('save_car_service', {
    p_id: (args.id ?? null) as unknown as string,
    p_car_id: args.carId,
    p_entry: args.entry as never,
    p_lines: (args.lines ?? []) as never,
    p_paid_by: (args.paidBy ?? null) as unknown as string,
    p_tyres: (args.tyres ?? null) as never,
  });

const linesOf = async (id: string) => (await service.from('car_service_lines').select('*').eq('service_id', id).order('sort_order')).data!;
const moneyOf = async (id: string) => (await service.from('transactions').select('*').eq('made_by_service_id', id).order('category')).data!;

describe('entries', () => {
  it('an inspection on the workshop’s vehicle makes its own money entry, replaced on every save', async () => {
    const car = await van();
    const fees = [
      { kind: 'fee', name: 'Technical inspection', price_cents: 3000 },
      { kind: 'fee', name: 'Road fee', price_cents: 12000 },
    ];
    // money needs a payer
    expect((await save({ carId: car.id, entry: { kind: 'inspection', performed_on: today }, lines: fees })).error?.message).toMatch(/Who paid/);

    const { data: id, error } = await save({
      carId: car.id,
      entry: { kind: 'inspection', performed_on: today, garage: 'STP Jankomir', result: 'passed', valid_until: '2027-12-01' },
      lines: fees,
      paidBy: wallet,
    });
    expect(error).toBeNull();
    const { data: entry } = await service.from('car_services').select('*').eq('id', id!).single();
    expect(entry).toMatchObject({ kind: 'inspection', result: 'passed', valid_until: '2027-12-01', garage: 'STP Jankomir', paid_by: wallet });
    let money = await moneyOf(id!);
    expect(money).toHaveLength(1);
    expect(money[0]).toMatchObject({ category: 'car_cost', amount_cents: 15000, from_account_id: wallet, car_id: car.id, service_id: id, counterparty: 'STP Jankomir' });
    const { data: cat } = await service.from('expense_categories').select('name').eq('id', money[0].expense_category_id!).single();
    expect(cat!.name.toLowerCase()).toBe('technical inspection');

    // change a price: the lines keep their ids, the money follows
    const lines = await linesOf(id!);
    const { error: again } = await save({
      id: id!,
      carId: car.id,
      entry: { kind: 'inspection', performed_on: today, garage: 'STP Jankomir', result: 'passed' },
      lines: [{ ...fees[0], id: lines[0].id, price_cents: 3200 }],
      paidBy: wallet,
    });
    expect(again).toBeNull();
    const after = await linesOf(id!);
    expect(after.map((l) => [l.id, l.price_cents])).toEqual([[lines[0].id, 3200]]);
    money = await moneyOf(id!);
    expect(money.map((m) => m.amount_cents)).toEqual([3200]);
  });

  it('a repair splits parts bought from work; deleting it takes its money, a cost filed by hand stays', async () => {
    const car = await van();
    const { data: id } = await save({
      carId: car.id,
      entry: { kind: 'repair', performed_on: today, problem: 'Clutch slips', system: 'gearbox', garage: 'Auto Kovač' },
      lines: [
        { kind: 'item', name: 'Clutch kit', detail: 'LuK', source: 'bought', price_cents: 25000 },
        { kind: 'item', name: 'Bolts', source: 'had' },
        { kind: 'work', name: 'Work (Auto Kovač)', price_cents: 18000 },
      ],
      paidBy: wallet,
    });
    const money = await moneyOf(id!);
    expect(money.map((m) => [m.category, m.amount_cents])).toEqual([
      ['car_cost', 18000],
      ['car_part', 25000],
    ]);
    const { data: hand } = await asOwner
      .from('transactions')
      .insert({ car_id: car.id, category: 'car_part', kind: 'expense', amount_cents: 900, from_account_id: wallet, to_account_id: money[0].to_account_id, service_id: id, description: 'Clips' })
      .select()
      .single();
    expect((await asOwner.from('car_services').delete().eq('id', id!)).error).toBeNull();
    expect(await moneyOf(id!)).toEqual([]);
    const { data: kept } = await service.from('transactions').select('service_id').eq('id', hand!.id).single();
    expect(kept).toEqual({ service_id: null });
  });

  it('on members’ and customers’ cars the prices are only records', async () => {
    for (const car of [await privateCar(), await customerCar()]) {
      const { data: id, error } = await save({
        carId: car.id,
        entry: { kind: 'service', performed_on: today, garage: 'Auto Kovač' },
        lines: [
          { kind: 'item', name: 'Oil filter', source: 'bought', price_cents: 900 },
          { kind: 'work', name: 'Work', price_cents: 4000 },
        ],
        paidBy: wallet,
      });
      expect(error).toBeNull();
      expect(await moneyOf(id!)).toEqual([]);
      expect((await linesOf(id!)).map((l) => l.price_cents)).toEqual([900, 4000]);
      const { data: entry } = await service.from('car_services').select('paid_by').eq('id', id!).single();
      expect(entry).toEqual({ paid_by: null });
    }
  });

  it('keep what’s due next (R7-4)', async () => {
    const car = await privateCar();
    const { data: id } = await save({ carId: car.id, entry: { kind: 'service', performed_on: today, mileage_km: 243500, next_due_on: '2027-12-01', next_due_km: 258500 } });
    const { data: entry } = await service.from('car_services').select('next_due_on, next_due_km').eq('id', id!).single();
    expect(entry).toEqual({ next_due_on: '2027-12-01', next_due_km: 258500 });
    await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today } });
    expect((await service.from('car_services').select('next_due_on, next_due_km').eq('id', id!).single()).data).toEqual({ next_due_on: null, next_due_km: null });
  });

  it('a settled car’s entries stay as they are', async () => {
    const car = await addCar({});
    const { data: id } = await save({ carId: car.id, entry: { kind: 'service', performed_on: today } });
    await service.from('cars').update({ settled_at: new Date().toISOString() }).eq('id', car.id);
    expect((await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today } })).error?.code).toBe('23514');
    expect((await asOwner.from('car_services').delete().eq('id', id!)).error?.code).toBe('23514');
  });

  it('a private car’s entries and lines stay with its owner', async () => {
    const car = await privateCar();
    const { data: id } = await save({ carId: car.id, entry: { kind: 'insurance', performed_on: today, cover: 'ao' }, lines: [{ kind: 'fee', name: 'AO insurance', price_cents: 29000 }] });
    expect((await asOther.from('car_service_lines').select('id').eq('service_id', id!)).data).toEqual([]);
    expect((await save({ id: id!, carId: car.id, entry: { kind: 'insurance' } }, asOther)).error?.message).toMatch(/Car not found/);
  });
});

describe('tyre sets', () => {
  it('a swap fits the stored set and stores the one coming off; new tyres become the fitted set', async () => {
    const car = await van();
    const add = async (name: string, state: string) =>
      (await asOwner.from('car_parts').insert({ car_id: car.id, kind: 'tyres', name, state }).select().single()).data!;
    const summer = await add('Summer tyres', 'fitted');
    const winter = await add('Winter tyres', 'stored');
    const { error } = await save({
      carId: car.id,
      entry: { kind: 'tyres', performed_on: today, mileage_km: 301000 },
      lines: [{ kind: 'work', name: 'Seasonal swap', price_cents: 2000 }],
      paidBy: wallet,
      tyres: { on_id: winter.id, off_id: summer.id, off_state: 'stored', stored_at: 'Attic', tread_mm: '5' },
    });
    expect(error).toBeNull();
    const { data: sets } = await service.from('car_parts').select('id, state, fitted_km, details').eq('car_id', car.id);
    expect(sets!.find((s) => s.id === winter.id)).toMatchObject({ state: 'fitted', fitted_km: 301000 });
    expect(sets!.find((s) => s.id === summer.id)).toMatchObject({ state: 'stored', details: { stored_at: 'Attic', tread_mm: '5' } });

    const { data: id } = await save({
      carId: car.id,
      entry: { kind: 'tyres', performed_on: today, garage: 'Vulkanizer' },
      lines: [{ kind: 'item', name: 'New tyres', source: 'bought', price_cents: 40000 }],
      paidBy: wallet,
      tyres: { off_id: winter.id, off_state: 'gone', new_set: { name: 'Winter tyres', details: { season: 'winter', size: '205/55 R16' } } },
    });
    const { data: fresh } = await service.from('car_parts').select('*').eq('service_id', id!).single();
    expect(fresh).toMatchObject({ kind: 'tyres', state: 'fitted', name: 'Winter tyres', bought_from: 'Vulkanizer', price_cents: null, details: { season: 'winter', size: '205/55 R16' } });
    expect((await service.from('car_parts').select('state').eq('id', winter.id).single()).data).toEqual({ state: 'gone' });
    expect((await moneyOf(id!)).map((m) => [m.category, m.amount_cents])).toEqual([['car_part', 40000]]);
  });

  it('cars for sale keep no parts', async () => {
    const flip = await addCar({});
    expect((await asOwner.from('car_parts').insert({ car_id: flip.id, kind: 'tyres', name: 'Tyres' })).error?.message).toMatch(/our own cars/);
  });
});

describe('parts from stock', () => {
  async function post(itemId: string, input: MovementInput) {
    const { data } = await service.from('items').select('version').eq('id', itemId).single();
    return asOwner.rpc('post_stock_movement', toPostStockMovementArgs(itemId, data!.version, input));
  }

  it('go into an entry as a line with what they cost, and can be taken out again', async () => {
    const { data: item } = await asOwner.from('items').insert({ name: 'Oil 5W-30', category_id: categoryId, unit_id: litres, part_number: uniqueText('OIL') }).select().single();
    await post(item!.id, buildPurchase({ qty: 10000, totalCost: 8000, paidBy: wallet, occurredOn: today }));
    const car = await privateCar();
    const { data: id } = await save({ carId: car.id, entry: { kind: 'service', performed_on: today } });
    const { data: stock } = await service.from('items').select('qty_on_hand, stock_value_cents').eq('id', item!.id).single();
    const { data: movementId, error } = await post(item!.id, buildUseOnCar({ stock: { qty: Number(stock!.qty_on_hand) * 1000, value: stock!.stock_value_cents }, qty: 4500, carId: car.id, occurredOn: today }));
    expect(error).toBeNull();

    const other = await privateCar();
    const { data: elsewhere } = await save({ carId: other.id, entry: { kind: 'service', performed_on: today } });
    expect((await asOwner.rpc('add_service_stock_line', { p_service_id: elsewhere!, p_movement_id: movementId!, p_name: 'Engine oil' })).error?.code).toBe('23514');

    const { data: lineId, error: lineError } = await asOwner.rpc('add_service_stock_line', { p_service_id: id!, p_movement_id: movementId!, p_name: 'Engine oil', p_detail: '5W-30' });
    expect(lineError).toBeNull();
    const { data: line } = await service.from('car_service_lines').select('*').eq('id', lineId!).single();
    expect(line).toMatchObject({ kind: 'item', source: 'stock', name: 'Engine oil', qty: 4.5, unit: 'L', price_cents: 3600, stock_movement_id: movementId });
    expect((await service.from('stock_movements').select('service_id').eq('id', movementId!).single()).data).toEqual({ service_id: id });

    // saving the entry again keeps them
    await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today }, lines: [{ id: lineId, source: 'stock' }] });
    expect((await linesOf(id!)).map((l) => l.id)).toEqual([lineId]);
    // and they can be taken out of it
    expect((await asOwner.from('car_service_lines').delete().eq('id', lineId!).select('id')).data).toHaveLength(1);
  });
});

describe('the service checklist', () => {
  it('starts with the usual items; members add, admins delete', async () => {
    const { data } = await asOwner.from('service_items').select('name').order('sort_order');
    expect(data!.map((i) => i.name)).toEqual(expect.arrayContaining(['Engine oil', 'Oil filter', 'Timing belt kit', 'Brake pads front']));
    const { data: added, error } = await asOwner.from('service_items').insert({ name: uniqueText('DPF cleaning') }).select().single();
    expect(error).toBeNull();
    expect((await asOwner.from('service_items').delete().eq('id', added!.id).select()).data).toEqual([]);
    expect((await asAdmin.from('service_items').delete().eq('id', added!.id).select()).data).toHaveLength(1);
  });

  it('inspection, tyres and repair are kinds now, not service types', async () => {
    const { data } = await service.from('service_types').select('name');
    const names = data!.map((t) => t.name.toLowerCase());
    // (Brakes came back in v2 P1 as a kind of service that ticks the pads, discs and fluid)
    for (const gone of ['technical inspection', 'tyres', 'repair']) expect(names).not.toContain(gone);
    expect(names).toContain('small service');
  });
});
