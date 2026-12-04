import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';

// v2 P1c: "Find online": the searches and what they write on a car's sheet (docs/PLAN.md §15)

let ownerId: string;
let asOwner: Client;
let asOther: Client;

beforeAll(async () => {
  const eo = testEmail('lookup-owner');
  const ex = testEmail('lookup-other');
  ownerId = await createAuthUser(eo);
  const otherId = await createAuthUser(ex);
  const { error } = await service.from('profiles').insert([
    { id: ownerId, display_name: 'Lookup Owner', email: eo, role: 'member', default_share_bp: 0 },
    { id: otherId, display_name: 'Lookup Other', email: ex, role: 'member', default_share_bp: 0 },
  ]);
  if (error) throw error;
  asOwner = await signIn(eo);
  asOther = await signIn(ex);
});

async function car(isPrivate = false) {
  const { data, error } = await asOwner
    .from('cars')
    .insert({ ref: uniqueText('L'), make: 'Volkswagen', model: 'Golf', fuel: 'Diesel', owner_kind: 'member', owner_member_id: ownerId, is_private: isPrivate })
    .select()
    .single();
  if (error) throw error;
  return data;
}

const found = (name: string, details: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ name, details, qty: null, unit: null, note: null, source_url: 'https://example.com/golf', ...extra });
const saveFound = (carId: string, rows: unknown[]) => service.rpc('save_found_specs', { p_car_id: carId, p_user_id: ownerId, p_rows: rows as never });
const specsOf = async (carId: string) => (await service.from('car_specs').select('*').eq('car_id', carId).order('name')).data!;

describe('what a search writes', () => {
  it('fills only what the car doesn’t know yet, marked as found online', async () => {
    const c = await car();
    // a person wrote the battery; a service says which oil filter it took
    await asOwner.rpc('save_car_spec', { p_car_id: c.id, p_name: 'Battery', p_details: { ah: '74' } as never });
    const { error: entryError } = await asOwner.rpc('save_car_service', {
      p_id: null as unknown as string,
      p_car_id: c.id,
      p_entry: { kind: 'service', performed_on: '2026-11-01' } as never,
      p_lines: [
        { kind: 'item', name: 'Oil filter', details: { part_no: 'HU 719/7x' }, source: 'had' },
        { kind: 'item', name: 'Air filter', source: 'had' },
      ] as never,
    });
    expect(entryError).toBeNull();

    const { data: filled, error } = await saveFound(c.id, [
      found('Engine oil', { viscosity: ' 5W-40 ', empty: '' }, { qty: 4.3, unit: 'L', note: 'with the filter' }),
      found('Battery', { ah: '72' }),
      found('oil filter', { part_no: 'OC 264' }),
      // an entry line that says nothing doesn't count
      found('Air filter', { part_no: 'C 30 005' }),
      found('Coolant', {}, { source_url: 'not a link' }),
      found('Nothing', {}),
    ]);
    expect(error).toBeNull();
    expect(filled).toEqual(['Engine oil', 'Air filter']);
    const specs = await specsOf(c.id);
    expect(specs.map((s) => [s.name, s.details, s.qty === null ? null : Number(s.qty), s.unit, s.note, s.found_online, s.source_url, s.created_by])).toEqual([
      ['Air filter', { part_no: 'C 30 005' }, null, null, null, true, 'https://example.com/golf', ownerId],
      ['Battery', { ah: '74' }, null, null, null, false, null, ownerId],
      ['Engine oil', { viscosity: '5W-40' }, 4.3, 'L', 'with the filter', true, 'https://example.com/golf', ownerId],
    ]);
  });

  it('replaces an earlier find, and a person saving it makes it theirs', async () => {
    const c = await car();
    await saveFound(c.id, [found('Coolant', { spec: 'G12' })]);
    expect((await saveFound(c.id, [found('Coolant', { spec: 'G13' }, { source_url: 'https://example.org/b' })])).data).toEqual(['Coolant']);
    expect((await specsOf(c.id)).map((s) => [s.details, s.source_url])).toEqual([[{ spec: 'G13' }, 'https://example.org/b']]);
    await asOwner.rpc('save_car_spec', { p_car_id: c.id, p_name: 'Coolant', p_details: { spec: 'G12++' } as never });
    expect((await specsOf(c.id)).map((s) => [s.details, s.found_online, s.source_url])).toEqual([[{ spec: 'G12++' }, false, null]]);
    // and the next search leaves it alone
    expect((await saveFound(c.id, [found('Coolant', { spec: 'G13' })])).data).toEqual([]);
  });

  it('is only for the function', async () => {
    const c = await car();
    expect((await asOwner.rpc('save_found_specs', { p_car_id: c.id, p_user_id: ownerId, p_rows: [] as never })).error).not.toBeNull();
  });
});

describe('the searches', () => {
  it('are read by members who can see the car, and written by the function only', async () => {
    const mine = await car(true);
    const shared = await car();
    // one at a time: rows with different columns in one insert get nulls for the missing ones
    expect((await service.from('spec_lookups').insert({ car_id: mine.id, model: 'claude-opus-5-5', created_by: ownerId })).error).toBeNull();
    const done = { car_id: shared.id, model: 'claude-opus-5-5', status: 'done', found: [{ name: 'Coolant' }], filled: ['Coolant'], cost_usd: 0.42, created_by: ownerId };
    expect((await service.from('spec_lookups').insert(done)).error).toBeNull();
    expect((await asOwner.from('spec_lookups').select('status').eq('car_id', mine.id)).data).toEqual([{ status: 'running' }]);
    expect((await asOther.from('spec_lookups').select('status').eq('car_id', mine.id)).data).toEqual([]);
    expect((await asOther.from('spec_lookups').select('status, filled').eq('car_id', shared.id)).data).toEqual([{ status: 'done', filled: ['Coolant'] }]);
    expect((await asOwner.from('spec_lookups').insert({ car_id: shared.id, model: 'x' })).error).not.toBeNull();
    expect((await asOwner.from('spec_lookups').update({ status: 'failed' }).eq('car_id', shared.id).select()).data ?? []).toEqual([]);
    expect((await service.from('spec_lookups').insert({ car_id: shared.id, model: 'x', status: 'lost' })).error?.code).toBe('23514');
  });
});
