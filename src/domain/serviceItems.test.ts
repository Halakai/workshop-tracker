import { describe, expect, it } from 'vitest';
import { carTakes, cleanDetails, detailSummary, engineOf, fieldKey, fitsEngine, parseDetails, parseFields, templateItems, type ItemField } from './serviceItems';

const oil: ItemField[] = [
  { key: 'viscosity', label: 'Viscosity', type: 'text', options: ['5W-30', '5W-40'] },
  { key: 'norm', label: 'Norm', type: 'text' },
  { key: 'brand', label: 'Brand', type: 'text' },
];
const pads: ItemField[] = [
  { key: 'brand', label: 'Brand', type: 'text' },
  { key: 'part_no', label: 'Part no.', type: 'text' },
  { key: 'before_mm', label: 'Left before', type: 'number', unit: 'mm', short: 'before' },
];

describe('fields of a checklist item', () => {
  it('reads what was saved and leaves out what is broken', () => {
    expect(
      parseFields([
        { key: 'viscosity', label: 'Viscosity', type: 'text', options: ['5W-30', ' ', 3] },
        { key: 'viscosity', label: 'Again', type: 'text' },
        { key: 'spec', label: 'Spec', type: 'choice', options: [] },
        { label: 'No key' },
        { key: 'mm', label: 'Thickness', type: 'number', unit: 'mm' },
        'nonsense',
      ]),
    ).toEqual([
      { key: 'viscosity', label: 'Viscosity', type: 'text', options: ['5W-30'] },
      { key: 'mm', label: 'Thickness', type: 'number', unit: 'mm' },
    ]);
    expect(parseFields(null)).toEqual([]);
    expect(parseDetails({ a: ' x ', b: '', c: 4, d: null })).toEqual({ a: 'x', c: '4' });
  });

  it('checks numbers and leaves out empty values', () => {
    expect(cleanDetails(pads, { brand: ' TRW ', part_no: '', before_mm: '4,5' })).toEqual({ details: { brand: 'TRW', before_mm: '4.5' } });
    expect(cleanDetails(pads, { before_mm: 'thin' })).toEqual({ error: 'Left before: a number' });
  });

  it('sums the details up for the history', () => {
    expect(detailSummary(oil, { viscosity: '5W-30', norm: 'VW 507.00', brand: 'Castrol' })).toBe('5W-30 · VW 507.00 · Castrol');
    expect(detailSummary(pads, { brand: 'TRW', before_mm: '4' })).toBe('TRW · before 4 mm');
    expect(detailSummary([{ key: 'ah', label: 'Capacity', type: 'number', unit: 'Ah' }], { ah: '74' })).toBe('74 Ah');
    // a field taken off the item since still shows
    expect(detailSummary(oil, { brand: 'Motul', old: 'synthetic' })).toBe('Motul · synthetic');
    expect(detailSummary(oil, {})).toBeNull();
  });

  it('makes a key for a new field', () => {
    expect(fieldKey('Part no.', [])).toBe('part_no');
    expect(fieldKey('Part no.', ['part_no'])).toBe('part_no_2');
    expect(fieldKey('Debljina (mm)', [])).toBe('debljina_mm');
    expect(fieldKey('!!!', [])).toBe('field');
  });
});

describe('templates', () => {
  const checklist = [
    { id: 'oil', name: 'Engine oil', only_fuel: null },
    { id: 'filter', name: 'Oil filter', only_fuel: null },
    { id: 'spark', name: 'Spark plugs', only_fuel: 'petrol' },
    { id: 'glow', name: 'Glow plugs', only_fuel: 'diesel' },
  ];

  it('ticks a kind’s items in the checklist’s order, leaving out the other engine’s', () => {
    expect(templateItems(['spark', 'oil', 'glow'], checklist, 'Diesel').map((i) => i.id)).toEqual(['oil', 'glow']);
    expect(templateItems(['spark', 'oil', 'glow'], checklist, 'Benzin').map((i) => i.id)).toEqual(['oil', 'spark']);
    // unknown fuel: all of them, untick what doesn't fit
    expect(templateItems(['spark', 'oil', 'glow'], checklist, null).map((i) => i.id)).toEqual(['oil', 'spark', 'glow']);
  });

  it('knows petrol from diesel', () => {
    expect(engineOf('Dizel')).toBe('diesel');
    expect(engineOf('Petrol + LPG')).toBe('petrol');
    expect(engineOf('Electric')).toBeNull();
    expect(fitsEngine('petrol', 'Electric')).toBe(true);
    expect(fitsEngine(null, 'Diesel')).toBe(true);
  });
});

describe('what a car takes', () => {
  const fieldsOf = (name: string) => (name.toLowerCase() === 'engine oil' ? oil : []);
  const line = (name: string, values: Partial<Parameters<typeof carTakes>[0][number]['lines'][number]> = {}) => ({
    kind: 'item',
    name,
    detail: null,
    details: {},
    qty: null,
    unit: null,
    ...values,
  });

  it('takes the newest line of each item that says something', () => {
    const takes = carTakes(
      [
        {
          performed_on: '2026-11-01',
          created_at: '2026-11-01T10:00:00Z',
          mileage_km: 250000,
          lines: [line('Engine oil', { details: { viscosity: '5W-30', norm: 'VW 507.00' }, qty: 4.3, unit: 'L' }), line('Oil filter'), line('Work', { kind: 'work' })],
        },
        {
          performed_on: '2025-11-01',
          created_at: '2025-11-01T10:00:00Z',
          mileage_km: 235000,
          lines: [line('engine oil', { detail: '5W-40' }), line('Oil filter', { detail: 'MANN HU 7008 z' }), line('Air filter', { detail: 'C 30 005' })],
        },
      ],
      fieldsOf,
      ['Engine oil', 'Oil filter', 'Air filter'],
    );
    const from = { written: false, note: null, foundAt: null };
    expect(takes).toEqual([
      { name: 'Engine oil', details: { viscosity: '5W-30', norm: 'VW 507.00' }, summary: '5W-30 · VW 507.00', qty: 4.3, unit: 'L', on: '2026-11-01', km: 250000, ...from },
      // the newest oil filter said nothing, so last year's part number
      { name: 'Oil filter', details: {}, summary: 'MANN HU 7008 z', qty: null, unit: null, on: '2025-11-01', km: 235000, ...from },
      { name: 'Air filter', details: {}, summary: 'C 30 005', qty: null, unit: null, on: '2025-11-01', km: 235000, ...from },
    ]);
  });

  it('leaves out the readings of a visit', () => {
    const measured = pads.map((f) => (f.key === 'before_mm' ? { ...f, measured: true } : f));
    const takes = carTakes(
      [
        { performed_on: '2026-11-01', created_at: '2026-11-01T10:00:00Z', mileage_km: null, lines: [line('Brake pads front', { details: { before_mm: '3' }, detail: 'before 3 mm' })] },
        { performed_on: '2026-01-01', created_at: '2026-01-01T10:00:00Z', mileage_km: null, lines: [line('Brake pads front', { details: { brand: 'TRW', before_mm: '6' } })] },
      ],
      () => measured,
    );
    // the newest line only measured them: the older one says which pads it takes
    expect(takes.map((t) => [t.details, t.summary, t.on])).toEqual([[{ brand: 'TRW' }, 'TRW', '2026-01-01']]);
  });

  it('takes what was written on the car when it is newer, and keeps its note', () => {
    const entries = [
      { performed_on: '2026-11-01', created_at: '2026-11-01T10:00:00Z', mileage_km: 250000, lines: [line('Engine oil', { details: { viscosity: '5W-40' }, qty: 4.5, unit: 'L' })] },
    ];
    const written = { name: 'Engine oil', details: { viscosity: '5W-30', norm: 'VW 507.00' }, qty: '4.3', unit: 'L', note: 'Castrol only', updated_at: '2026-12-04T09:00:00Z' };
    expect(carTakes(entries, fieldsOf, [], [written])).toEqual([
      { name: 'Engine oil', details: { viscosity: '5W-30', norm: 'VW 507.00' }, summary: '5W-30 · VW 507.00', qty: 4.3, unit: 'L', on: '2026-12-04', km: null, written: true, note: 'Castrol only', foundAt: null },
    ]);
    // a newer entry says what went in; the note stays
    const older = { ...written, updated_at: '2026-10-01T09:00:00Z' };
    expect(carTakes(entries, fieldsOf, [], [older])[0]).toMatchObject({ summary: '5W-40', qty: 4.5, written: false, note: 'Castrol only' });
    // only a note
    expect(carTakes([], fieldsOf, [], [{ ...written, details: {}, qty: null }])[0]).toMatchObject({ summary: null, qty: null, note: 'Castrol only' });
  });

  it('knows what was found online and where', () => {
    const found = { name: 'Brake fluid', details: { spec: 'DOT 4' }, qty: 1, unit: 'L', note: null, updated_at: '2026-12-04T09:00:00Z', found_online: true, source_url: 'https://example.com/golf' };
    expect(carTakes([], () => [], [], [found])[0]).toMatchObject({ summary: 'DOT 4', written: true, foundAt: 'https://example.com/golf' });
    expect(carTakes([], () => [], [], [{ ...found, found_online: false }])[0].foundAt).toBeNull();
  });

  it('puts a text field’s short name before its value', () => {
    const bulbs: ItemField[] = [
      { key: 'low_beam', label: 'Low beam', type: 'text', short: 'low' },
      { key: 'high_beam', label: 'High beam', type: 'text', short: 'high' },
    ];
    expect(detailSummary(bulbs, { low_beam: 'H7', high_beam: 'H1' })).toBe('low H7 · high H1');
    expect(parseFields([{ key: 'mm', label: 'Before', type: 'number', measured: true }])).toEqual([{ key: 'mm', label: 'Before', type: 'number', measured: true }]);
  });
});
