import { describe, expect, it } from 'vitest';
import { daysText, dueItems, nextDueDefaults, nextSwapDate } from './due';

const entry = (values: Partial<Parameters<typeof dueItems>[0][number]>) => ({
  id: 'e',
  car_id: 'a',
  kind: 'service',
  performed_on: '2026-01-10',
  created_at: '2026-01-10T10:00:00Z',
  valid_until: null,
  next_due_on: null,
  next_due_km: null,
  ...values,
});

describe('what is due', () => {
  const today = '2026-12-01';
  const km = new Map([
    ['a', 255000],
    ['b', null],
  ]);

  it('takes the newest entry of each kind and sorts the most urgent first', () => {
    const items = dueItems(
      [
        entry({ id: 'old-inspection', kind: 'inspection', performed_on: '2024-12-01', valid_until: '2025-12-01' }),
        entry({ id: 'inspection', kind: 'inspection', performed_on: '2025-12-20', valid_until: '2026-12-20' }),
        entry({ id: 'service', next_due_on: '2027-01-10', next_due_km: 256500 }),
        entry({ id: 'insurance', kind: 'insurance', valid_until: '2026-11-28' }),
        entry({ id: 'later', car_id: 'b', kind: 'tyres', next_due_on: '2027-04-15' }),
        entry({ id: 'nothing', car_id: 'b', kind: 'repair' }),
      ],
      km,
      today,
    );
    expect(items.map((i) => [i.entryId, i.state, i.daysLeft, i.kmLeft])).toEqual([
      ['insurance', 'overdue', -3, null],
      ['inspection', 'soon', 19, null],
      ['service', 'later', 40, 1500],
      ['later', 'later', 135, null],
    ]);
  });

  it('a mileage reached or close counts as much as a date', () => {
    const [due] = dueItems([entry({ next_due_km: 255500 })], km, today);
    expect(due).toMatchObject({ state: 'soon', kmLeft: 500, daysLeft: null });
    const [over] = dueItems([entry({ next_due_km: 254000, next_due_on: '2027-06-01' })], km, today);
    expect(over.state).toBe('overdue');
    // without a known mileage only the date counts
    expect(dueItems([entry({ car_id: 'b', next_due_km: 1 })], km, today)[0]).toMatchObject({ state: 'later', kmLeft: null });
  });

  it('says how far off it is', () => {
    expect(daysText(0)).toBe('today');
    expect(daysText(12)).toBe('in 12 days');
    expect(daysText(-3)).toBe('3 days ago');
  });
});

describe('next reminders', () => {
  it('winter tyres come off on 15 April, summer ones on 15 November', () => {
    expect(nextSwapDate('winter', '2026-11-20')).toBe('2027-04-15');
    expect(nextSwapDate('winter', '2026-03-01')).toBe('2026-04-15');
    expect(nextSwapDate('summer', '2026-04-20')).toBe('2026-11-15');
    expect(nextSwapDate('summer', '2026-12-01')).toBe('2027-11-15');
    expect(nextSwapDate('all_season', '2026-12-01')).toBeNull();
  });

  it('an item starts with the checklist’s interval, or the car’s own one from last time', () => {
    const oil = { intervalKm: 15000, intervalMonths: 12 };
    expect(nextDueDefaults({ date: '2026-12-01', km: 243500, ...oil })).toEqual({ date: '2027-12-01', km: 258500 });
    expect(nextDueDefaults({ date: '2026-12-01', km: null, ...oil })).toEqual({ date: '2027-12-01', km: null });
    // this car's own: 10 000 km and half a year
    expect(
      nextDueDefaults({ date: '2026-12-01', km: 243500, ...oil, previous: { performed_on: '2025-12-01', mileage_km: 220000, next_due_on: '2026-06-01', next_due_km: 230000 } }),
    ).toEqual({ date: '2027-06-01', km: 253500 });
    // last time only a mileage: it stays only a mileage
    expect(
      nextDueDefaults({ date: '2026-12-01', km: 243500, ...oil, previous: { performed_on: '2025-12-01', mileage_km: 220000, next_due_on: null, next_due_km: 235000 } }),
    ).toEqual({ date: null, km: 258500 });
    // a timing belt: 120 000 km or 5 years; brake fluid: 2 years only
    expect(nextDueDefaults({ date: '2026-02-28', km: 180000, intervalKm: 120000, intervalMonths: 60 })).toEqual({ date: '2031-02-28', km: 300000 });
    expect(nextDueDefaults({ date: '2026-12-01', km: 180000, intervalMonths: 24 })).toEqual({ date: '2028-12-01', km: null });
    expect(nextDueDefaults({ date: '2026-12-01', km: 180000, intervalMonths: 18 })).toEqual({ date: '2028-06-01', km: null });
    // nothing to go by
    expect(nextDueDefaults({ date: '2026-12-01', km: 180000 })).toBeNull();
  });
});

describe('a reminder per item', () => {
  const today = '2026-12-01';
  const km = new Map([['a', 250000]]);
  const line = (name: string, next_due_km: number | null, next_due_on: string | null = null) => ({ kind: 'item', name, next_due_km, next_due_on });

  it('a timing belt doesn’t replace the oil; each item’s newest line is its reminder', () => {
    const items = dueItems(
      [
        entry({ id: 'small', performed_on: '2026-06-01', lines: [line('Engine oil', 255000, '2027-06-01'), line('Oil filter', null)] }),
        entry({ id: 'belt', performed_on: '2026-09-01', lines: [line('Timing belt kit', 360000, '2031-09-01'), line('Water pump', null)] }),
        entry({ id: 'older-oil', performed_on: '2025-06-01', lines: [line('engine oil ', 240000)] }),
      ],
      km,
      today,
    );
    expect(items.map((i) => [i.entryId, i.item, i.kind, i.km, i.state])).toEqual([
      ['small', 'Engine oil', 'service', 255000, 'later'],
      ['belt', 'Timing belt kit', 'service', 360000, 'later'],
    ]);
  });

  it('a newer line without a reminder ends the item’s reminder, whatever kind of entry it came in', () => {
    const items = dueItems(
      [
        entry({ id: 'service', performed_on: '2025-01-01', lines: [line('Timing belt kit', 240000)] }),
        entry({ id: 'repair', kind: 'repair', performed_on: '2026-03-01', lines: [line('Timing belt kit', null)] }),
      ],
      km,
      today,
    );
    expect(items).toEqual([]);
  });

  it('a service’s own reminder from before counts until a newer service', () => {
    const old = entry({ id: 'old', performed_on: '2025-12-01', next_due_km: 251000 });
    expect(dueItems([old], km, today).map((i) => [i.entryId, i.item, i.state])).toEqual([['old', null, 'soon']]);
    const newer = entry({ id: 'new', performed_on: '2026-11-01', lines: [line('Engine oil', 265000)] });
    expect(dueItems([old, newer], km, today).map((i) => [i.entryId, i.item])).toEqual([['new', 'Engine oil']]);
  });
});
