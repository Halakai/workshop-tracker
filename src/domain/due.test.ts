import { describe, expect, it } from 'vitest';
import { daysText, dueItems, nextServiceDefaults, nextSwapDate } from './due';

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

  it('a service starts with 15 000 km and a year, or the car’s own interval', () => {
    expect(nextServiceDefaults({ date: '2026-12-01', km: 243500 })).toEqual({ date: '2027-12-01', km: 258500 });
    expect(nextServiceDefaults({ date: '2026-12-01', km: null })).toEqual({ date: '2027-12-01', km: null });
    expect(
      nextServiceDefaults({ date: '2026-12-01', km: 243500, previous: { performed_on: '2025-12-01', mileage_km: 220000, next_due_on: '2026-06-01', next_due_km: 230000 } }),
    ).toEqual({ date: '2027-06-01', km: 253500 });
  });
});
