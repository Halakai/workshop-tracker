import { describe, expect, it } from 'vitest';
import { REPORT_TOOL, addUp, checkReport, lookupItems, readUrls, userPrompt } from './lookup';

const checklist = [
  {
    name: 'Engine oil',
    unit: 'L',
    only_fuel: null,
    fields: [
      { key: 'viscosity', label: 'Viscosity', type: 'text', options: ['5W-30', '5W-40'] },
      { key: 'norm', label: 'Norm', type: 'text' },
    ],
  },
  { name: 'Spark plugs', unit: null, only_fuel: 'petrol', fields: [{ key: 'part_no', label: 'Part no.', type: 'text' }] },
  {
    name: 'Brake discs front',
    unit: null,
    only_fuel: null,
    fields: [
      { key: 'size', label: 'Size', type: 'text' },
      { key: 'min_mm', label: 'Minimum', type: 'number', unit: 'mm' },
      { key: 'before_mm', label: 'Measured before', type: 'number', unit: 'mm', measured: true },
    ],
  },
  { name: 'Brake fluid', unit: 'L', only_fuel: null, fields: [{ key: 'spec', label: 'Spec', type: 'choice', options: ['DOT 4', 'DOT 5.1'] }] },
  { name: 'Clutch kit', unit: null, only_fuel: null, fields: [] },
];
const items = lookupItems(checklist, 'Diesel');

describe('what to look up', () => {
  it('leaves out the other fuel’s items and the readings', () => {
    expect(items.map((i) => i.name)).toEqual(['Engine oil', 'Brake discs front', 'Brake fluid', 'Clutch kit']);
    expect(items[1].fields.map((f) => f.key)).toEqual(['size', 'min_mm']);
    expect(items[3].fields).toEqual([{ key: 'text', label: 'Brand, spec or part no.', type: 'text' }]);
  });

  it('describes the car and the items, without a plate or owner', () => {
    const prompt = userPrompt({ make: 'Volkswagen', model: 'Golf', generation: 'IV (1J)', year: 2002, engine: '1.9 TDI 96 kW (130 HP)', fuel: 'Diesel' }, 'ASZ', items);
    expect(prompt).toContain('Car: Volkswagen Golf IV (1J), 2002, engine 1.9 TDI 96 kW (130 HP), diesel, engine code ASZ.');
    expect(prompt).toContain('- Engine oil [amount in L]: viscosity (Viscosity: text, e.g. 5W-30, 5W-40); norm (Norm: text)');
    expect(prompt).toContain('spec (Spec: one of: DOT 4 / DOT 5.1)');
    expect(userPrompt({ make: 'Opel', model: 'Astra', generation: null, year: null, engine: null, fuel: null }, null, [])).toContain('Car: Opel Astra, engine code not known.');
  });

  it('asks for a strict answer', () => {
    expect(REPORT_TOOL.strict).toBe(true);
    expect(REPORT_TOOL.input_schema.required).toEqual(['items', 'engine_codes', 'note']);
  });
});

describe('checking the answer', () => {
  const seen = ['https://www.vw-club.example/golf-4-oil', 'https://parts.example.com/discs?id=1'];
  const row = (values: Record<string, unknown>) => ({ name: 'Engine oil', values: [], amount: null, note: null, source_url: 'https://vw-club.example/x', sure: true, ...values });

  it('keeps what we asked for, from pages it read', () => {
    const report = checkReport(
      {
        items: [
          row({ values: [{ key: 'viscosity', value: '5W-40' }, { key: 'norm', value: 'VW 505.01' }, { key: 'colour', value: 'gold' }], amount: 4.3, note: 'with the filter' }),
          row({ name: 'brake discs front', values: [{ key: 'size', value: '288 × 25 mm' }, { key: 'min_mm', value: '22 mm' }, { key: 'before_mm', value: '24' }], source_url: 'https://parts.example.com/discs?id=1', sure: false }),
          row({ name: 'Brake fluid', values: [{ key: 'spec', value: 'dot 4' }], amount: 1, source_url: 'https://parts.example.com/fluid' }),
        ],
        engine_codes: ['asz', 'ASZ', 'not a code!'],
        note: 'All for the ASZ engine.',
      },
      items,
      seen,
    );
    expect(report.rows).toEqual([
      { name: 'Engine oil', details: { viscosity: '5W-40', norm: 'VW 505.01' }, qty: 4.3, unit: 'L', note: 'with the filter', source_url: 'https://vw-club.example/x', sure: true },
      { name: 'Brake discs front', details: { size: '288 × 25 mm', min_mm: '22' }, qty: null, unit: null, note: null, source_url: 'https://parts.example.com/discs?id=1', sure: false },
      { name: 'Brake fluid', details: { spec: 'DOT 4' }, qty: 1, unit: 'L', note: null, source_url: 'https://parts.example.com/fluid', sure: true },
    ]);
    expect(report.codes).toEqual(['ASZ']);
    expect(report.note).toBe('All for the ASZ engine.');
  });

  it('drops made-up sources, other items, bad values and empty rows', () => {
    const report = checkReport(
      {
        items: [
          row({ values: [{ key: 'viscosity', value: '5W-40' }], source_url: 'https://never-read.example/oil' }),
          row({ values: [{ key: 'viscosity', value: '5W-40' }], source_url: 'not a url' }),
          row({ name: 'Spark plugs', values: [{ key: 'part_no', value: 'NGK' }] }),
          row({ name: 'Wipers', values: [{ key: 'text', value: 'Bosch' }] }),
          row({ name: 'Brake fluid', values: [{ key: 'spec', value: 'DOT 3' }] }),
          row({ name: 'Brake discs front', values: [{ key: 'min_mm', value: 'about twenty' }] }),
          row({ values: [], amount: -1 }),
          'nonsense',
        ],
      },
      items,
      seen,
    );
    expect(report).toEqual({ rows: [], codes: [], note: null });
    expect(checkReport(null, items, seen)).toEqual({ rows: [], codes: [], note: null });
  });

  it('keeps the first answer for an item and an amount only where the item has a unit', () => {
    const report = checkReport(
      { items: [row({ name: 'Clutch kit', values: [{ key: 'text', value: 'LuK 624 3060 00' }], amount: 1 }), row({ name: 'Clutch kit', values: [{ key: 'text', value: 'Sachs' }] })] },
      items,
      seen,
    );
    expect(report.rows).toMatchObject([{ name: 'Clutch kit', details: { text: 'LuK 624 3060 00' }, qty: null, unit: null }]);
  });
});

describe('reading the response', () => {
  it('finds the pages read', () => {
    expect(
      readUrls([
        { type: 'text', text: 'Looking' },
        { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.example/1' }, { type: 'web_search_result', url: 'https://b.example/2' }] },
        { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } },
        { type: 'web_fetch_tool_result', content: { type: 'web_fetch_result', url: 'https://c.example/3' } },
      ]),
    ).toEqual(['https://a.example/1', 'https://b.example/2', 'https://c.example/3']);
  });

  it('adds up the tokens, searches and cost', () => {
    expect(
      addUp([
        { input_tokens: 10_000, output_tokens: 2_000, cache_read_input_tokens: 50_000, server_tool_use: { web_search_requests: 3 } },
        { input_tokens: 20_000, output_tokens: 1_000, cache_creation_input_tokens: 4_000, server_tool_use: null },
      ]),
    ).toEqual({ input_tokens: 84_000, output_tokens: 3_000, searches: 3, cost_usd: 0.25 });
  });
});
