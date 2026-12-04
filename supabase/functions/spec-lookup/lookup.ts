// "Find online" (docs/PLAN.md §15, P1c): what the web search asks Claude about a car, and how its answer is checked
// before anything goes on the car's sheet. No I/O here: index.ts does the calls, lookup.test.ts tests this.

export const MODEL = 'claude-opus-5-5';

/** Sites whose terms forbid using their data, or that we keep away from (docs/PLAN.md §12). */
export const BLOCKED_DOMAINS = ['ultimatespecs.com', 'lemon-manuals.la'];

export interface LookupCar {
  make: string;
  model: string;
  generation: string | null;
  year: number | null;
  engine: string | null;
  fuel: string | null;
}

export interface LookupField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'choice';
  unit?: string;
  options?: string[];
}

export interface LookupItem {
  name: string;
  unit: string | null;
  fields: LookupField[];
}

/** A part the checklist has no fields for: one box (like the app's form). */
const TEXT_FIELD: LookupField = { key: 'text', label: 'Brand, spec or part no.', type: 'text' };

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function engineOf(fuel: string | null): 'petrol' | 'diesel' | null {
  if (!fuel) return null;
  if (/diesel|dizel/i.test(fuel)) return 'diesel';
  if (/petrol|benzin|gasoline|lpg|cng|hybrid|hibrid/i.test(fuel)) return 'petrol';
  return null;
}

/** The checklist as stored → what to look up: items that fit the car's fuel, each with its fields minus readings. */
export function lookupItems(rows: readonly { name: string; unit: string | null; fields: unknown; only_fuel: string | null }[], fuel: string | null): LookupItem[] {
  const engine = engineOf(fuel);
  return rows
    .filter((r) => !r.only_fuel || !engine || r.only_fuel === engine)
    .map((r) => {
      const fields: LookupField[] = [];
      for (const f of Array.isArray(r.fields) ? r.fields : []) {
        if (!f || typeof f !== 'object') continue;
        const o = f as Record<string, unknown>;
        const key = str(o.key);
        const label = str(o.label);
        if (!key || !label || o.measured === true || fields.some((x) => x.key === key)) continue;
        const type = o.type === 'number' || o.type === 'choice' ? o.type : 'text';
        const options = Array.isArray(o.options) ? o.options.map(str).filter((x): x is string => Boolean(x)) : [];
        if (type === 'choice' && options.length === 0) continue;
        fields.push({ key, label, type, ...(str(o.unit) && { unit: str(o.unit)! }), ...(options.length > 0 && { options }) });
      }
      return { name: r.name, unit: r.unit, fields: fields.length ? fields : [TEXT_FIELD] };
    });
}

export const SYSTEM = `You look up what a car takes for a small car workshop: oils and fluids with their specs and amounts, filters, \
plugs, belts, brake parts and sizes, bulbs, wheels, battery.

Search the web and read the pages that answer. Prefer the car maker's own data (owner's manual, workshop manual, \
service data), parts catalogues and oil makers' vehicle lookups; use forums only to confirm. Report a value only when \
a page you read gives it for this car: the same model, generation, years and engine, and the engine code when one is \
given. Don't guess and don't fill a value from a different engine or model.

When a value depends on something you weren't given (engine code, year, gearbox, emissions standard, with or without \
DPF), set sure to false and say in the item's note what it depends on. When sources disagree, give the maker's value, \
set sure to false and say so. Amounts are fill capacities (engine oil: with the filter change). For part numbers give \
the original (OE) number with the car maker as the brand, or a well-known aftermarket number when a parts catalogue \
lists it for this exact engine.

When you're done, call report_specs once with everything you found. Leave out items you found nothing for. If the \
engine code wasn't given and answers depend on it, list the engine codes this car could have in engine_codes.`;

/** "Volkswagen Golf IV (1J), 2002, engine 1.9 TDI 96 kW (130 HP), diesel, engine code ASZ" and the items to find. */
export function userPrompt(car: LookupCar, engineCode: string | null, items: readonly LookupItem[]): string {
  const name = [car.make, car.model, car.generation].filter(Boolean).join(' ');
  const about = [name, car.year && String(car.year), car.engine && `engine ${car.engine}`, car.fuel?.toLowerCase(), engineCode ? `engine code ${engineCode}` : 'engine code not known']
    .filter(Boolean)
    .join(', ');
  const lines = items.map((i) => {
    const fields = i.fields
      .map((f) => {
        const kind = f.type === 'number' ? `number${f.unit ? ` in ${f.unit}` : ''}` : f.type === 'choice' ? `one of: ${f.options!.join(' / ')}` : `text${f.options?.length ? `, e.g. ${f.options.slice(0, 4).join(', ')}` : ''}`;
        return `${f.key} (${f.label}: ${kind})`;
      })
      .join('; ');
    return `- ${i.name}${i.unit ? ` [amount in ${i.unit}]` : ''}: ${fields}`;
  });
  return `Car: ${about}.\n\nFind what it takes. Items, with the keys to fill in values:\n${lines.join('\n')}`;
}

const nullable = (type: string, description?: string) => ({ anyOf: [{ type }, { type: 'null' }], ...(description && { description }) });

/** The tool Claude hands its answer to: we read its input and never run anything. */
export const REPORT_TOOL = {
  name: 'report_specs',
  description: 'Report what the car takes, once, when the search is done.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['items', 'engine_codes', 'note'],
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'values', 'amount', 'note', 'source_url', 'sure'],
          properties: {
            name: { type: 'string', description: 'The item exactly as listed' },
            values: {
              type: 'array',
              description: 'Field values by the keys listed for the item',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['key', 'value'],
                properties: { key: { type: 'string' }, value: { type: 'string' } },
              },
            },
            amount: nullable('number', 'How much it takes, in the unit listed for the item; null when it has none'),
            note: nullable('string', 'What the value depends on, or that sources disagree'),
            source_url: { type: 'string', description: 'The page that gives it' },
            sure: { type: 'boolean', description: 'False when it depends on something not given, or sources disagree' },
          },
        },
      },
      engine_codes: { type: 'array', items: { type: 'string' }, description: 'Engine codes this car could have, when none was given' },
      note: nullable('string', 'Anything the workshop should know about these results'),
    },
  },
} as const;

export interface FoundRow {
  name: string;
  details: Record<string, string>;
  qty: number | null;
  unit: string | null;
  note: string | null;
  source_url: string;
  sure: boolean;
}

export interface Report {
  rows: FoundRow[];
  codes: string[];
  note: string | null;
}

const NUMBER = /^-?\d+(?:[.,]\d+)?$/;
const hostOf = (url: string): string | null => {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname.replace(/^www\./, '').toLowerCase() : null;
  } catch {
    return null;
  }
};
const cut = (s: string | null, n: number) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Claude's answer, checked: only items we asked for, only their fields, numbers as numbers, choices from the list,
 * and only from a site the search actually read (a made-up address is dropped with its value).
 */
export function checkReport(input: unknown, items: readonly LookupItem[], seenUrls: Iterable<string>): Report {
  const seen = new Set([...seenUrls].map(hostOf).filter((h): h is string => Boolean(h)));
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rows: FoundRow[] = [];
  for (const raw of Array.isArray(o.items) ? o.items : []) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const item = items.find((i) => i.name.toLowerCase() === str(r.name)?.toLowerCase());
    if (!item || rows.some((x) => x.name === item.name)) continue;
    const url = str(r.source_url);
    const host = url && hostOf(url);
    if (!url || !host || url.length > 500 || !seen.has(host)) continue;
    const details: Record<string, string> = {};
    for (const v of Array.isArray(r.values) ? r.values : []) {
      const key = str((v as Record<string, unknown>)?.key);
      let value = str((v as Record<string, unknown>)?.value);
      const field = item.fields.find((f) => f.key === key);
      if (!field || !value || value.length > 200 || details[field.key]) continue;
      if (field.type === 'number') {
        const n = value.replace(/\s/g, '').replace(new RegExp(`${(field.unit ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '');
        if (!NUMBER.test(n)) continue;
        value = String(Number(n.replace(',', '.')));
      } else if (field.type === 'choice') {
        const option = field.options!.find((x) => x.toLowerCase() === value!.toLowerCase());
        if (!option) continue;
        value = option;
      }
      details[field.key] = value;
    }
    const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0 && r.amount < 10_000 && item.unit ? Math.round(r.amount * 1000) / 1000 : null;
    if (!Object.keys(details).length && amount === null) continue;
    rows.push({ name: item.name, details, qty: amount, unit: amount !== null ? item.unit : null, note: cut(str(r.note), 300), source_url: url, sure: r.sure === true });
  }
  const codes = [...new Set((Array.isArray(o.engine_codes) ? o.engine_codes : []).map((c) => str(c)?.toUpperCase()).filter((c): c is string => Boolean(c && /^[A-Z0-9-]{2,10}$/.test(c))))].slice(0, 12);
  return { rows, codes, note: cut(str(o.note), 2000) };
}

/** The pages a response read: web search results and fetched pages. */
export function readUrls(content: readonly unknown[]): string[] {
  const urls: string[] = [];
  for (const b of content) {
    const block = b as { type?: string; content?: unknown };
    if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const r of block.content as { url?: unknown }[]) if (typeof r.url === 'string') urls.push(r.url);
    } else if (block.type === 'web_fetch_tool_result') {
      const c = block.content as { type?: string; url?: unknown };
      if (c?.type === 'web_fetch_result' && typeof c.url === 'string') urls.push(c.url);
    }
  }
  return urls;
}

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null; web_fetch_requests?: number | null } | null;
}

/** Usage added up over a search's turns, and what it cost at Opus 5.5's list prices (USD). */
export function addUp(usages: readonly Usage[]) {
  let input = 0;
  let output = 0;
  let searches = 0;
  let cost = 0;
  for (const u of usages) {
    const write = u.cache_creation_input_tokens ?? 0;
    const read = u.cache_read_input_tokens ?? 0;
    input += u.input_tokens + write + read;
    output += u.output_tokens;
    const s = u.server_tool_use?.web_search_requests ?? 0;
    searches += s;
    // $4 / $20 per million tokens, cache writes 1.25×, reads 0.1×, $10 per 1 000 searches; fetching is free
    cost += (u.input_tokens * 4 + write * 5 + read * 0.4 + u.output_tokens * 20) / 1_000_000 + s * 0.01;
  }
  return { input_tokens: input, output_tokens: output, searches, cost_usd: Math.round(cost * 10_000) / 10_000 };
}
