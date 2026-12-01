import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';

// R7-1: what the vehicles in Ours cost and what they're worth (docs/PLAN.md §14)

let memberId: string;
let asMember: Client;
let external: string;
let wallet: string;

beforeAll(async () => {
  const email = testEmail('value-member');
  memberId = await createAuthUser(email);
  const { error } = await service.from('profiles').insert({ id: memberId, display_name: 'Value Member', email, role: 'member', default_share_bp: 0 });
  if (error) throw error;
  asMember = await signIn(email);
  const { data: accounts } = await service.from('accounts').select('id, kind');
  external = accounts!.find((a) => a.kind === 'external')!.id;
  wallet = accounts!.find((a) => a.kind === 'wallet')!.id;
});

async function addCar(values: Record<string, unknown>) {
  const { data, error } = await asMember
    .from('cars')
    .insert({ ref: uniqueText('VAL'), make: 'Volkswagen', model: 'Caddy', ...values })
    .select()
    .single();
  if (error) throw error;
  return data;
}

const purchase = (carId: string, amount: number) => ({
  kind: 'expense' as const,
  category: 'car_purchase' as const,
  amount_cents: amount,
  from_account_id: wallet,
  to_account_id: external,
  car_id: carId,
  description: 'Purchase',
});

describe('price and value', () => {
  it('our vehicles keep a price paid outside the app and what they are worth', async () => {
    const van = await addCar({ for_sale: false, bought_for_cents: 500000, worth_cents: 350000 });
    expect(van).toMatchObject({ bought_for_cents: 500000, worth_cents: 350000 });
    expect(van.worth_on).toBe(new Date().toISOString().slice(0, 10));

    const mine = await addCar({ owner_kind: 'member', owner_member_id: memberId, bought_for_cents: 120000, worth_cents: 90000, worth_on: '2026-06-01' });
    expect(mine).toMatchObject({ bought_for_cents: 120000, worth_cents: 90000, worth_on: '2026-06-01' });
  });

  it('a new estimate gets today’s date unless one is given; no estimate, no date', async () => {
    const mine = await addCar({ owner_kind: 'member', owner_member_id: memberId, worth_cents: 90000, worth_on: '2026-06-01' });
    const today = new Date().toISOString().slice(0, 10);
    const { data: changed } = await asMember.from('cars').update({ worth_cents: 80000 }).eq('id', mine.id).select().single();
    expect(changed).toMatchObject({ worth_cents: 80000, worth_on: today });
    const { data: dated } = await asMember.from('cars').update({ worth_cents: 70000, worth_on: '2026-11-01' }).eq('id', mine.id).select().single();
    expect(dated?.worth_on).toBe('2026-11-01');
    const { data: cleared } = await asMember.from('cars').update({ worth_cents: null }).eq('id', mine.id).select().single();
    expect(cleared).toMatchObject({ worth_cents: null, worth_on: null });
  });

  it('cars for sale and customers’ cars have neither', async () => {
    const flip = await addCar({ bought_for_cents: 100000, worth_cents: 100000 });
    expect(flip).toMatchObject({ for_sale: true, bought_for_cents: null, worth_cents: null, worth_on: null });

    const { data: customer } = await service.from('contacts').insert({ name: uniqueText('Value customer') }).select().single();
    const theirs = await addCar({ owner_kind: 'customer', owner_contact_id: customer!.id, bought_for_cents: 100000, worth_cents: 100000 });
    expect(theirs).toMatchObject({ bought_for_cents: null, worth_cents: null });
  });

  it('a workshop vehicle is bought either through the app or outside it, never both', async () => {
    const van = await addCar({ for_sale: false, bought_for_cents: 500000 });
    // paying through the app replaces the price typed in
    const { error } = await asMember.from('transactions').insert(purchase(van.id, 450000));
    expect(error).toBeNull();
    const { data: after } = await asMember.from('cars').select('bought_for_cents').eq('id', van.id).single();
    expect(after?.bought_for_cents).toBeNull();
    // and the other way round, the money entry has to go first
    const refused = await asMember.from('cars').update({ bought_for_cents: 500000 }).eq('id', van.id);
    expect(refused.error?.code).toBe('23514');
    await asMember.from('transactions').delete().eq('car_id', van.id).eq('category', 'car_purchase');
    const { data: outside, error: outsideError } = await asMember.from('cars').update({ bought_for_cents: 500000 }).eq('id', van.id).select().single();
    expect(outsideError).toBeNull();
    expect(outside?.bought_for_cents).toBe(500000);
  });
});
