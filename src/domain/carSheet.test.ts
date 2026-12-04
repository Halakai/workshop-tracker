import { describe, expect, it } from 'vitest';
import { alike, carSheet, lookupTopic, makeFamily, sameEngine, sameModel, sectionOf, sheetText } from './carSheet';
import type { Takes } from './serviceItems';

const car = (id: string, make: string, model: string, generation: string | null, engine: string | null, fuel: string | null = 'Diesel') => ({ id, make, model, generation, engine, fuel });
const golf = car('golf', 'Volkswagen', 'Golf', 'IV (1J)', '1.9 TDI 96 kW (130 HP)');
const passat = car('passat', 'Volkswagen', 'Passat', 'B5.5 (3BG)', '1.9 TDI 96 kW (130 HP)');
const octavia = car('octavia', 'Škoda', 'Octavia', 'I (1U)', '1.9 TDI 96 kW (130 HP)');
const golfPetrol = car('golf2', 'volkswagen', 'golf', null, '1.6 74 kW (100 HP)', 'Petrol');
const megane = car('megane', 'Renault', 'Megane', 'II', '1.9 TDI 96 kW (130 HP)');

const takes = (name: string, summary: string, on = '2026-01-01', values: Partial<Takes> = {}): Takes => ({
  name,
  details: {},
  summary,
  qty: null,
  unit: null,
  on,
  km: null,
  written: false,
  note: null,
  foundAt: null,
  ...values,
});

describe('cars alike', () => {
  it('knows engines shared by a maker’s group', () => {
    expect(makeFamily('Škoda')).toBe(makeFamily('Volkswagen'));
    expect(makeFamily('Citroën')).toBe('peugeot');
    expect(makeFamily('Tesla')).toBe('tesla');
    expect(sameEngine(golf, octavia)).toBe(true);
    expect(sameEngine(golf, megane)).toBe(false);
    expect(sameEngine({ ...golf, engine: null }, { ...octavia, engine: null })).toBe(false);
  });

  it('matches a model, a missing generation matching any', () => {
    expect(sameModel(golf, golfPetrol)).toBe(true);
    expect(sameModel(golf, { ...golf, generation: 'V (1K)' })).toBe(false);
    expect(sameModel(golf, passat)).toBe(false);
  });

  it('asks the engine for the engine’s items and the model for the rest', () => {
    expect(alike('engine', golf, passat)).toBe(true);
    expect(alike('brakes', golf, passat)).toBe(false);
    expect(alike('brakes', golf, golfPetrol)).toBe(true);
    // a gearbox goes with the engine too
    expect(alike('gearbox', golf, golfPetrol)).toBe(false);
    expect(alike('engine', golf, golf)).toBe(false);
  });

  it('knows what to look up for an item', () => {
    expect(lookupTopic('Engine oil')).toEqual({ web: 'engine oil capacity specification', manual: 'oil capacity' });
    expect(lookupTopic(' cabin filter ').manual).toBe('dust and pollen filter');
    expect(lookupTopic('Clutch kit')).toEqual({ web: 'Clutch kit', manual: 'Clutch kit' });
  });

  it('reads sections', () => {
    expect(sectionOf('brakes')).toBe('brakes');
    expect(sectionOf('nonsense')).toBe('other');
  });
});

describe('the sheet', () => {
  const items = [
    { name: 'Engine oil', section: 'engine', unit: 'L', only_fuel: null },
    { name: 'Spark plugs', section: 'engine', unit: null, only_fuel: 'petrol' },
    { name: 'Glow plugs', section: 'engine', unit: null, only_fuel: 'diesel' },
    { name: 'Brake discs front', section: 'brakes', unit: null, only_fuel: null },
    { name: 'Battery', section: 'electrical', unit: null, only_fuel: null },
  ];

  it('lists every item that fits, what the car takes, and hints from cars like it', () => {
    const sheet = carSheet({
      car: golf,
      items,
      takes: [takes('Engine oil', '5W-40 · VW 505.01', '2026-03-01', { qty: 4.3, unit: 'L' }), takes('Clutch kit', 'LuK 624 3060 00')],
      others: [
        { car: passat, takes: [takes('Glow plugs', 'Beru GN 016', '2025-01-01'), takes('Brake discs front', 'TRW DF4183')] },
        { car: octavia, takes: [takes('Glow plugs', 'Bosch 0 250 202 132', '2026-05-01')] },
        { car: golfPetrol, takes: [takes('Brake discs front', 'Brembo 09.9145.10'), takes('Spark plugs', 'NGK')] },
      ],
    });
    expect(sheet.map((s) => [s.label, s.rows.map((r) => r.name)])).toEqual([
      ['Engine', ['Engine oil', 'Glow plugs']],
      ['Brakes', ['Brake discs front']],
      ['Electrical', ['Battery']],
      ['Wheels & other', ['Clutch kit']],
    ]);
    const [engine, brakes, electrical] = sheet;
    expect(engine.rows[0]).toMatchObject({ unit: 'L', like: null, takes: { summary: '5W-40 · VW 505.01' } });
    // the newest of the cars with the same engine (a Škoda counts)
    expect(engine.rows[1].like).toMatchObject({ car: { id: 'octavia' }, takes: { summary: 'Bosch 0 250 202 132' } });
    // brakes: the same model, not the same engine
    expect(brakes.rows[0].like).toMatchObject({ car: { id: 'golf2' }, takes: { summary: 'Brembo 09.9145.10' } });
    expect(electrical.rows[0]).toMatchObject({ takes: null, like: null });
  });

  it('writes the known rows as text to send', () => {
    const sheet = carSheet({
      car: golf,
      items,
      takes: [takes('Engine oil', '5W-40', '2026-03-01', { qty: 4.3, unit: 'L', note: 'Castrol only' }), takes('Battery', 'Varta · 74 Ah')],
      others: [],
    });
    expect(sheetText('2002 Volkswagen Golf · ZG1234AB', sheet, ['Tyres: 195/65 R15'])).toBe(
      ['2002 Volkswagen Golf · ZG1234AB', '', 'Engine', 'Engine oil: 5W-40 · 4.3 L (Castrol only)', '', 'Electrical', 'Battery: Varta · 74 Ah', '', 'Tyres: 195/65 R15'].join('\n'),
    );
  });
});
