import { describe, expect, it } from 'vitest';
import { formatHours, groupLines, hourlyPrice, jobProgress, priceOf, titleFromWork, workKindLabel, workStats } from './work';

const line = (values: Partial<Parameters<typeof workStats>[0][number]>) => ({
  work_type_id: 'brakes',
  qty: 1,
  hourly_rate_cents: null,
  sale_price_cents: 4000,
  created_at: '2026-11-01T09:00:00Z',
  ...values,
});

describe('work prices', () => {
  it('hours × rate, rounded to cents', () => {
    expect(hourlyPrice(1500, 2500)).toBe(3750);
    expect(hourlyPrice(333, 2000)).toBe(666);
    expect(hourlyPrice(0, 2000)).toBe(0);
  });

  it('reads how a line was priced', () => {
    expect(priceOf({ qty: '1.000', hourly_rate_cents: null, sale_price_cents: 4000 })).toEqual({ mode: 'fixed', hoursMilli: null, rateCents: null, priceCents: 4000 });
    expect(priceOf({ qty: '2.500', hourly_rate_cents: 2000, sale_price_cents: 5000 })).toEqual({ mode: 'hourly', hoursMilli: 2500, rateCents: 2000, priceCents: 5000 });
  });

  it('remembers the last price and the lowest and highest asked, per work', () => {
    const stats = workStats([
      line({ sale_price_cents: 3000, created_at: '2026-10-01T09:00:00Z' }),
      line({ qty: '2', hourly_rate_cents: 2500, sale_price_cents: 5000, created_at: '2026-11-20T09:00:00Z' }),
      line({ sale_price_cents: 4500, created_at: '2026-11-10T09:00:00Z' }),
      line({ work_type_id: 'oil', sale_price_cents: 2000 }),
      line({ work_type_id: null, sale_price_cents: 99999 }),
    ]);
    expect(stats.get('brakes')).toEqual({
      times: 3,
      last: { mode: 'hourly', hoursMilli: 2000, rateCents: 2500, priceCents: 5000 },
      minPrice: 3000,
      maxPrice: 5000,
      minRate: 2500,
      maxRate: 2500,
    });
    expect(stats.get('oil')).toMatchObject({ times: 1, minRate: null, maxRate: null, last: { mode: 'fixed', priceCents: 2000 } });
    expect(stats.size).toBe(2);
  });

  it('writes hours plainly', () => {
    expect(formatHours(1000)).toBe('1 h');
    expect(formatHours(1500)).toBe('1.5 h');
    expect(formatHours(250)).toBe('0.25 h');
  });

  it('names the kinds', () => {
    expect(workKindLabel('tyres')).toBe('Tyres');
    expect(workKindLabel(null)).toBeNull();
  });
});

describe('ticks', () => {
  const l = (id: string, kind: string, done = false, work: string | null = null) => ({ id, kind, done_at: done ? '2026-12-01T10:00:00Z' : null, work_line_id: work });

  it('counts work and parts, not other lines', () => {
    expect(jobProgress([l('w', 'work', true), l('p', 'stock'), l('b', 'bought', true), l('o', 'other')])).toEqual({ done: 2, total: 3 });
    expect(jobProgress([l('o', 'other')])).toEqual({ done: 0, total: 0 });
  });

  it('puts each part under its work, then the loose parts, then the rest', () => {
    const lines = [l('p1', 'stock', false, 'w2'), l('w1', 'work'), l('o', 'other'), l('w2', 'work'), l('p2', 'bought'), l('p3', 'bought', false, 'gone')];
    const g = groupLines(lines);
    expect(g.work.map((w) => [w.line.id, w.parts.map((p) => p.id)])).toEqual([
      ['w1', []],
      ['w2', ['p1']],
    ]);
    expect(g.parts.map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(g.other.map((o) => o.id)).toEqual(['o']);
  });
});

describe('job title', () => {
  it('is made from the work when none is typed', () => {
    expect(titleFromWork([])).toBe('');
    expect(titleFromWork(['Small service'])).toBe('Small service');
    expect(titleFromWork(['Small service', 'Brake pads front'])).toBe('Small service, Brake pads front');
    expect(titleFromWork(['A', 'B', 'C', 'D'])).toBe('A, B +2');
  });
});
