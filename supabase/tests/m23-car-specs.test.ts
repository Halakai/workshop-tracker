import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';
import { parseFields } from '@/domain/serviceItems';

// v2 P1b: "What this car takes" in full: sections, sheet-only items, readings, and what's written on a car
// (docs/PLAN.md §15)

let ownerId: string;
let asOwner: Client;
let asOther: Client;

beforeAll(async () => {
  const eo = testEmail('specs-owner');
  const ex = testEmail('specs-other');
  ownerId = await createAuthUser(eo);
  const otherId = await createAuthUser(ex);
  const { error } = await service.from('profiles').insert([
    { id: ownerId, display_name: 'Specs Owner', email: eo, role: 'member', default_share_bp: 0 },
    { id: otherId, display_name: 'Specs Other', email: ex, role: 'member', default_share_bp: 0 },
  ]);
  if (error) throw error;
  asOwner = await signIn(eo);
  asOther = await signIn(ex);
});

async function car(isPrivate: boolean) {
  const { data, error } = await asOwner
    .from('cars')
    .insert({ ref: uniqueText('S'), make: 'Volkswagen', model: 'Golf', fuel: 'Diesel', owner_kind: 'member', owner_member_id: ownerId, is_private: isPrivate })
    .select()
    .single();
  if (error) throw error;
  return data;
}

const write = (as: Client, carId: string, name: string, values: { details?: Record<string, unknown>; qty?: number | null; unit?: string | null; note?: string | null } = {}) =>
  as.rpc('save_car_spec', {
    p_car_id: carId,
    p_name: name,
    p_details: (values.details ?? {}) as never,
    p_qty: (values.qty ?? null) as unknown as number,
    p_unit: (values.unit ?? null) as unknown as string,
    p_note: (values.note ?? null) as unknown as string,
  });

describe('the checklist on the car sheet', () => {
  it('puts items in sections and keeps some off the services', async () => {
    const { data } = await asOwner.from('service_items').select('*');
    const byName = new Map(data!.map((i) => [i.name, i]));
    expect(byName.get('Engine oil')).toMatchObject({ section: 'engine', on_services: true });
    expect(byName.get('Brake fluid')).toMatchObject({ section: 'brakes' });
    expect(byName.get('Refrigerant')).toMatchObject({ section: 'cooling' });
    for (const name of ['Engine code', 'Gearbox', 'Bulbs', 'Wheels']) expect(byName.get(name)).toMatchObject({ on_services: false });
    expect(byName.get('Power steering fluid')).toMatchObject({ unit: 'L', on_services: true });
  });

  it('marks the readings of a visit and asks discs for their size', async () => {
    const { data } = await asOwner.from('service_items').select('name, fields').in('name', ['Brake pads front', 'Brake discs front', 'Brake fluid', 'Coolant', 'Engine oil']);
    const fields = new Map(data!.map((i) => [i.name, parseFields(i.fields)]));
    expect(fields.get('Brake pads front')!.find((f) => f.key === 'before_mm')).toMatchObject({ measured: true });
    expect(fields.get('Brake fluid')!.find((f) => f.key === 'water_pct')).toMatchObject({ measured: true });
    expect(fields.get('Coolant')!.find((f) => f.key === 'protects_c')).toMatchObject({ measured: true });
    expect(fields.get('Engine oil')!.some((f) => f.measured)).toBe(false);
    // the size and minimum come before the reading
    expect(fields.get('Brake discs front')!.map((f) => f.key)).toEqual(['brand', 'part_no', 'size', 'min_mm', 'before_mm']);
  });
});

describe('what a car takes, written on the car', () => {
  it('writes, replaces and clears an item', async () => {
    const c = await car(false);
    const first = await write(asOwner, c.id, 'Engine oil', { details: { viscosity: ' 5W-30 ', norm: '', ah: 4 }, qty: 4.3, unit: 'L', note: ' Castrol only ' });
    expect(first.error).toBeNull();
    let { data: rows } = await asOwner.from('car_specs').select('*').eq('car_id', c.id);
    expect(rows!.map((r) => [r.name, r.details, Number(r.qty), r.unit, r.note, r.created_by])).toEqual([['Engine oil', { viscosity: '5W-30', ah: 4 }, 4.3, 'L', 'Castrol only', ownerId]]);
    // the same item again (any case) replaces it
    const second = await write(asOwner, c.id, 'engine oil', { details: { viscosity: '5W-40' } });
    expect(second.data).toBe(first.data);
    ({ data: rows } = await asOwner.from('car_specs').select('*').eq('car_id', c.id));
    expect(rows!.map((r) => [r.name, r.details, r.qty, r.note])).toEqual([['engine oil', { viscosity: '5W-40' }, null, null]]);
    // nothing left: it goes
    expect((await write(asOwner, c.id, 'Engine oil')).data).toBeNull();
    expect((await asOwner.from('car_specs').select('*').eq('car_id', c.id)).data).toEqual([]);
  });

  it('can only be written through the function', async () => {
    const c = await car(false);
    expect((await asOwner.from('car_specs').insert({ car_id: c.id, name: 'Battery' })).error).not.toBeNull();
    expect((await write(asOwner, c.id, '  ', { note: 'x' })).error?.code).toBe('23514');
    expect((await write(asOwner, c.id, 'Battery', { details: { brand: 'x'.repeat(201) } })).error?.code).toBe('23514');
  });

  it('stays private with a private car', async () => {
    const mine = await car(true);
    expect((await write(asOwner, mine.id, 'Wheels', { details: { tyre_size: '205/55 R16' } })).error).toBeNull();
    // another member neither sees nor writes it
    expect((await asOther.from('car_specs').select('*').eq('car_id', mine.id)).data).toEqual([]);
    expect((await write(asOther, mine.id, 'Wheels', { details: { tyre_size: '195/65 R15' } })).error?.message).toContain('Car not found');
    // a car everyone sees: everyone can write it
    const shared = await car(false);
    expect((await write(asOther, shared.id, 'Wheels', { details: { tyre_size: '195/65 R15' } })).error).toBeNull();
    expect((await asOwner.from('car_specs').select('name').eq('car_id', shared.id)).data).toEqual([{ name: 'Wheels' }]);
  });

  it('goes with its car', async () => {
    const c = await car(false);
    await write(asOwner, c.id, 'Battery', { details: { ah: '74' } });
    expect((await service.from('cars').delete().eq('id', c.id)).error).toBeNull();
    expect((await service.from('car_specs').select('id').eq('car_id', c.id)).data).toEqual([]);
  });
});
