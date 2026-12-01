import { describe, expect, it } from 'vitest';
import { addYears, entryKind, entryTitle, entryTotal, pricesByName } from './carEntries';

describe('entries', () => {
  it('name each kind', () => {
    expect(entryKind('tyres').label).toBe('Tyres');
    expect(entryKind('nonsense').value).toBe('service');
  });

  it('get a title that says what they were', () => {
    expect(entryTitle({ kind: 'service', description: 'Oil and filters\nall good', type: { name: 'Small service' } })).toBe('Small service: Oil and filters');
    expect(entryTitle({ kind: 'service', description: null, type: null })).toBe('Service');
    expect(entryTitle({ kind: 'inspection', description: null, result: 'failed' })).toBe('Inspection · failed');
    expect(entryTitle({ kind: 'insurance', description: null, cover: 'ao_kasko' })).toBe('Insurance · AO + Kasko');
    expect(entryTitle({ kind: 'tyres', description: null }, ['Seasonal swap', 'Balancing'])).toBe('Tyres: Seasonal swap, Balancing');
    expect(entryTitle({ kind: 'repair', description: 'New clutch', problem: 'Clutch slips' })).toBe('Repair: Clutch slips');
    expect(entryTitle({ kind: 'repair', description: null, system: 'electrics' })).toBe('Repair: Electrics');
  });

  it('a year later is the same day, or the last of February', () => {
    expect(addYears('2026-12-01')).toBe('2027-12-01');
    expect(addYears('2028-02-29')).toBe('2029-02-28');
  });
});

describe('what an entry cost', () => {
  const lines = [
    { source: 'bought', price_cents: 1500 },
    { source: null, price_cents: 4000 },
    { source: 'stock', price_cents: 3200 },
    { source: 'had', price_cents: null },
  ];

  it('on the workshop’s cars: the money filed under it and stock', () => {
    expect(entryTotal({ workshop: true, lines, costs: [1500, 4000], stock: [3200], parts: [] })).toBe(8700);
  });

  it('on other cars: its lines, stock and parts filed under it (stock lines counted once)', () => {
    expect(entryTotal({ workshop: false, lines, costs: [], stock: [3200], parts: [9000, null] })).toBe(17700);
  });
});

describe('prices from earlier entries', () => {
  it('last, lowest and highest per name, any case', () => {
    const p = pricesByName([
      { name: 'Technical inspection', price_cents: 2800, created_at: '2025-11-01T10:00:00Z' },
      { name: 'technical inspection ', price_cents: 3000, created_at: '2026-11-01T10:00:00Z' },
      { name: 'Road fee', price_cents: 12000, created_at: '2026-11-01T10:00:00Z' },
      { name: 'Road fee', price_cents: null, created_at: '2026-12-01T10:00:00Z' },
    ]);
    expect(p.get('technical inspection')).toEqual({ last: 3000, min: 2800, max: 3000, times: 2 });
    expect(p.get('road fee')).toEqual({ last: 12000, min: 12000, max: 12000, times: 1 });
  });
});
