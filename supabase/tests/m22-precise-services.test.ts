import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';
import { toPostStockMovementArgs } from '@/features/inventory/rpc';
import { buildPurchase, buildUseOnCar, type MovementInput } from '@/domain/stock';
import { parseFields } from '@/domain/serviceItems';

// v2 P1: templates per kind of service, fields per checklist item, details and a reminder per line, request IDs
// (docs/PLAN.md §15)

let ownerId: string;
let asOwner: Client;
let asAdmin: Client;
let wallet: string;
let categoryId: string;
let litres: string;
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const eo = testEmail('precise-owner');
  const ea = testEmail('precise-admin');
  ownerId = await createAuthUser(eo);
  const adminId = await createAuthUser(ea);
  const { error } = await service.from('profiles').insert([
    { id: ownerId, display_name: 'Precise Owner', email: eo, role: 'member', default_share_bp: 0 },
    { id: adminId, display_name: 'Precise Admin', email: ea, role: 'admin', default_share_bp: 0 },
  ]);
  if (error) throw error;
  asOwner = await signIn(eo);
  asAdmin = await signIn(ea);
  wallet = (await service.from('accounts').select('id').eq('kind', 'wallet').single()).data!.id;
  categoryId = (await service.from('item_categories').select('id').eq('code', 'FLD').single()).data!.id;
  litres = (await service.from('units').select('id').eq('name', 'L').single()).data!.id;
});

async function privateCar() {
  const { data, error } = await asOwner
    .from('cars')
    .insert({ ref: uniqueText('P'), make: 'Škoda', model: 'Octavia', fuel: 'Diesel', owner_kind: 'member', owner_member_id: ownerId, is_private: true })
    .select()
    .single();
  if (error) throw error;
  return data;
}

const save = (args: { id?: string; carId: string; entry: Record<string, unknown>; lines?: Record<string, unknown>[]; requestId?: string }) =>
  asOwner.rpc('save_car_service', {
    p_id: (args.id ?? null) as unknown as string,
    p_car_id: args.carId,
    p_entry: args.entry as never,
    p_lines: (args.lines ?? []) as never,
    p_request_id: (args.requestId ?? null) as unknown as string,
  });
const linesOf = async (id: string) => (await service.from('car_service_lines').select('*').eq('service_id', id).order('sort_order')).data!;

describe('the checklist and the templates', () => {
  it('items have their fields, how often they’re due and which engines', async () => {
    const { data } = await asOwner.from('service_items').select('*');
    const byName = new Map(data!.map((i) => [i.name, i]));
    const oil = byName.get('Engine oil')!;
    expect(parseFields(oil.fields).map((f) => f.key)).toEqual(['viscosity', 'norm', 'brand']);
    expect(oil).toMatchObject({ interval_km: 15000, interval_months: 12, only_fuel: null });
    expect(byName.get('Timing belt kit')).toMatchObject({ interval_km: 120000, interval_months: 60 });
    expect(byName.get('Brake fluid')).toMatchObject({ interval_km: null, interval_months: 24 });
    expect(byName.get('Spark plugs')!.only_fuel).toBe('petrol');
    expect(byName.get('Glow plugs')!.only_fuel).toBe('diesel');
    expect(parseFields(byName.get('Brake pads front')!.fields).find((f) => f.key === 'before_mm')).toMatchObject({ type: 'number', unit: 'mm' });
    expect(byName.get('Refrigerant')!.unit).toBe('g');
  });

  it('each kind of service ticks its items', async () => {
    const { data: types } = await asOwner.from('service_types').select('id, name');
    const { data: items } = await asOwner.from('service_items').select('id, name');
    const { data: links } = await asOwner.from('service_type_items').select('*');
    const ticks = (type: string) => {
      const t = types!.find((x) => x.name === type)!;
      return links!
        .filter((l) => l.service_type_id === t.id)
        .map((l) => items!.find((i) => i.id === l.service_item_id)!.name)
        .sort();
    };
    expect(ticks('Small service')).toEqual(['Engine oil', 'Oil filter']);
    expect(ticks('Timing belt')).toEqual(['Auxiliary belt', 'Coolant', 'Timing belt kit', 'Water pump']);
    expect(ticks('Brakes')).toEqual(['Brake discs front', 'Brake fluid', 'Brake pads front']);
    expect(ticks('A/C service')).toEqual(['Cabin filter', 'Refrigerant']);
  });

  it('members add to a template, only admins take out of it; a field list must be a list', async () => {
    const { data: type } = await asOwner.from('service_types').insert({ name: uniqueText('Clutch') }).select().single();
    const { data: item } = await asOwner.from('service_items').insert({ name: uniqueText('Clutch kit'), fields: [{ key: 'brand', label: 'Brand', type: 'text' }] }).select().single();
    expect((await asOwner.from('service_type_items').insert({ service_type_id: type!.id, service_item_id: item!.id })).error).toBeNull();
    expect((await asOwner.from('service_type_items').delete().eq('service_type_id', type!.id).select()).data).toEqual([]);
    expect((await asAdmin.from('service_type_items').delete().eq('service_type_id', type!.id).select()).data).toHaveLength(1);
    expect((await asAdmin.from('service_items').update({ fields: { not: 'a list' } }).eq('id', item!.id)).error?.code).toBe('23514');
    // members can't change an item's fields or interval
    expect((await asOwner.from('service_items').update({ interval_km: 1000 }).eq('id', item!.id).select()).data).toEqual([]);
  });
});

describe('saving an entry', () => {
  it('keeps each line’s details and its own reminder', async () => {
    const car = await privateCar();
    const { data: id, error } = await save({
      carId: car.id,
      entry: { kind: 'service', performed_on: today, mileage_km: 180000 },
      lines: [
        { kind: 'item', name: 'Engine oil', detail: '5W-30 · VW 507.00', details: { viscosity: '5W-30', norm: 'VW 507.00', brand: null }, qty: 4.3, unit: 'L', source: 'bought', price_cents: 4000, next_due_km: 195000, next_due_on: '2027-12-04' },
        { kind: 'item', name: 'Oil filter', detail: 'MANN · HU 7008 z', details: { brand: 'MANN', part_no: 'HU 7008 z' }, source: 'bought', price_cents: 1200 },
      ],
    });
    expect(error).toBeNull();
    const lines = await linesOf(id!);
    expect(lines.map((l) => [l.name, l.details, l.next_due_km, l.next_due_on])).toEqual([
      ['Engine oil', { viscosity: '5W-30', norm: 'VW 507.00' }, 195000, '2027-12-04'],
      ['Oil filter', { brand: 'MANN', part_no: 'HU 7008 z' }, null, null],
    ]);

    // the app from before (no details or reminders sent) leaves them as they are
    await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today }, lines: lines.map((l) => ({ id: l.id, kind: l.kind, name: l.name, detail: l.detail, qty: l.qty, unit: l.unit, source: l.source, price_cents: l.price_cents })) });
    expect((await linesOf(id!)).map((l) => [l.details, l.next_due_km])).toEqual([
      [{ viscosity: '5W-30', norm: 'VW 507.00' }, 195000],
      [{ brand: 'MANN', part_no: 'HU 7008 z' }, null],
    ]);
    // sent, they change
    const [oil] = await linesOf(id!);
    await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today }, lines: [{ id: oil.id, kind: 'item', name: 'Engine oil', source: 'bought', details: {}, next_due_km: null, next_due_on: null }] });
    expect((await linesOf(id!)).map((l) => [l.name, l.details, l.next_due_km])).toEqual([['Engine oil', {}, null]]);
  });

  it('the same request twice makes one entry', async () => {
    const car = await privateCar();
    const requestId = crypto.randomUUID();
    const entry = { kind: 'service', performed_on: today };
    const lines = [{ kind: 'item', name: 'Engine oil', source: 'had' }];
    const first = await save({ carId: car.id, entry, lines, requestId });
    const again = await save({ carId: car.id, entry, lines, requestId });
    expect(first.error).toBeNull();
    expect(again).toMatchObject({ data: first.data, error: null });
    expect((await service.from('car_services').select('id').eq('car_id', car.id)).data).toHaveLength(1);
    // another request is another entry
    expect((await save({ carId: car.id, entry, lines, requestId: crypto.randomUUID() })).data).not.toBe(first.data);
    // a failed save doesn't use up its request ID
    const failed = crypto.randomUUID();
    expect((await save({ carId: crypto.randomUUID(), entry, requestId: failed })).error).not.toBeNull();
    expect((await save({ carId: car.id, entry, requestId: failed })).error).toBeNull();
  });
});

describe('parts from stock', () => {
  async function post(itemId: string, input: MovementInput) {
    const { data } = await service.from('items').select('version').eq('id', itemId).single();
    return asOwner.rpc('post_stock_movement', toPostStockMovementArgs(itemId, data!.version, input));
  }

  it('take their details and reminder, and adding the same one twice is one line', async () => {
    const { data: item } = await asOwner.from('items').insert({ name: 'Oil 5W-30', category_id: categoryId, unit_id: litres, part_number: uniqueText('OIL') }).select().single();
    await post(item!.id, buildPurchase({ qty: 10000, totalCost: 8000, paidBy: wallet, occurredOn: today }));
    const car = await privateCar();
    const { data: id } = await save({ carId: car.id, entry: { kind: 'service', performed_on: today } });
    const { data: stock } = await service.from('items').select('qty_on_hand, stock_value_cents').eq('id', item!.id).single();
    const { data: movementId } = await post(item!.id, buildUseOnCar({ stock: { qty: Number(stock!.qty_on_hand) * 1000, value: stock!.stock_value_cents }, qty: 4300, carId: car.id, occurredOn: today }));
    const add = () =>
      asOwner.rpc('add_service_stock_line', {
        p_service_id: id!,
        p_movement_id: movementId!,
        p_name: 'Engine oil',
        p_detail: '5W-30 · VW 507.00',
        p_details: { viscosity: '5W-30', norm: 'VW 507.00' },
        p_next_due_km: 195000,
        p_next_due_on: '2027-12-04',
      });
    const { data: lineId, error } = await add();
    expect(error).toBeNull();
    expect((await add()).data).toBe(lineId);
    const lines = await linesOf(id!);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ source: 'stock', qty: 4.3, details: { viscosity: '5W-30', norm: 'VW 507.00' }, next_due_km: 195000, next_due_on: '2027-12-04' });

    // saving the entry can change a stock line's details and reminder, not its amount
    await save({ id: id!, carId: car.id, entry: { kind: 'service', performed_on: today }, lines: [{ id: lineId, source: 'stock', detail: '5W-30 · Castrol', details: { viscosity: '5W-30', brand: 'Castrol' }, next_due_km: 190000, next_due_on: null, qty: 99 }] });
    expect((await linesOf(id!))[0]).toMatchObject({ qty: 4.3, detail: '5W-30 · Castrol', details: { viscosity: '5W-30', brand: 'Castrol' }, next_due_km: 190000, next_due_on: null });
  });
});
