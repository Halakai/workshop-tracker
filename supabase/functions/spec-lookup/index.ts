// "Find online" (docs/PLAN.md §15, P1c): looks up what a car takes on the web with Claude (web search) and writes
// what the car doesn't know yet on its sheet, marked as found online with the page it came from.
//
//   POST /spec-lookup { car_id } → 202 { id }   (signed-in member who can see the car)
//
// The search runs on after the answer (it takes a minute or two); the app follows spec_lookups.status. Only the
// car's make, model, generation, year, engine, fuel and engine code are sent: no plate, VIN or owner.
// Needs the secret ANTHROPIC_API_KEY (README). SPEC_LOOKUP_MONTHLY_LIMIT caps searches a month (default 40).
import Anthropic from 'npm:@anthropic-ai/sdk@1.11.0';
import { createAdminClient, verifyAuth } from 'npm:@supabase/server@1/core';
import { BLOCKED_DOMAINS, MODEL, REPORT_TOOL, SYSTEM, addUp, checkReport, lookupItems, readUrls, userPrompt, type LookupCar, type LookupItem, type Usage } from './lookup.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const admin = createAdminClient();
const MONTHLY_LIMIT = Number(Deno.env.get('SPEC_LOOKUP_MONTHLY_LIMIT') ?? 40);
/** A function may run for 150 s: the search stops in time to save what it has. */
const DEADLINE_MS = 135_000;
/** A search older than this that still says running was cut off. */
const STUCK_MS = 5 * 60_000;

async function requireMember(req: Request): Promise<string> {
  const { data: auth, error } = await verifyAuth(req, { auth: 'user' });
  if (error || !auth?.userClaims?.id) throw new HttpError(401, 'Not signed in');
  const { data: profile } = await admin.from('profiles').select('id, is_active').eq('id', auth.userClaims.id).maybeSingle();
  if (!profile?.is_active) throw new HttpError(403, 'Not a member of this workshop');
  return profile.id as string;
}

async function start(req: Request, userId: string): Promise<Response> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new HttpError(503, 'Find online isn’t set up yet: the API key is missing (README, “Find online”).');
  const body = (await req.json().catch(() => ({}))) as { car_id?: unknown };
  const carId = typeof body.car_id === 'string' ? body.car_id : '';

  const { data: car } = await admin.from('cars').select('id, make, model, generation, year, engine, fuel, is_private, owner_member_id').eq('id', carId).maybeSingle();
  // someone else's private car is as good as missing
  if (!car || (car.is_private && car.owner_member_id !== userId)) throw new HttpError(404, 'Car not found');

  const recent = new Date(Date.now() - STUCK_MS).toISOString();
  const { count: running } = await admin.from('spec_lookups').select('id', { count: 'exact', head: true }).eq('car_id', carId).eq('status', 'running').gte('created_at', recent);
  if (running) throw new HttpError(409, 'It’s already searching for this car.');
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  // searches that failed without costing anything (no credit, a wrong key) don't count
  const { count: thisMonth } = await admin
    .from('spec_lookups')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', month.toISOString())
    .or('status.neq.failed,cost_usd.gt.0');
  if ((thisMonth ?? 0) >= MONTHLY_LIMIT) throw new HttpError(429, `This month’s ${MONTHLY_LIMIT} searches are used up.`);

  const { data: code } = await admin.from('car_specs').select('details').eq('car_id', carId).ilike('name', 'engine code').maybeSingle();
  const engineCode = typeof (code?.details as Record<string, unknown> | null)?.code === 'string' ? String((code!.details as Record<string, unknown>).code).trim() || null : null;
  const { data: checklist, error: listError } = await admin.from('service_items').select('name, unit, fields, only_fuel').order('sort_order').order('name');
  if (listError) throw listError;
  const items = lookupItems(checklist ?? [], car.fuel);

  const { data: lookup, error } = await admin.from('spec_lookups').insert({ car_id: carId, engine_code: engineCode, model: MODEL, created_by: userId }).select('id').single();
  if (error) throw error;
  EdgeRuntime.waitUntil(run(apiKey, lookup.id, userId, car, engineCode, items));
  return Response.json({ id: lookup.id }, { status: 202 });
}

/** The search, then its result on the sheet and in spec_lookups; a failure is written there too. */
async function run(apiKey: string, lookupId: string, userId: string, car: LookupCar & { id: string }, engineCode: string | null, items: LookupItem[]) {
  const usages: Usage[] = [];
  try {
    const { input, urls } = await search(apiKey, car, engineCode, items, usages);
    const report = checkReport(input, items, urls);
    // what it's sure of goes on the sheet (where the car doesn't know it yet); the rest shows as "online says"
    const { data: filled, error } = await admin.rpc('save_found_specs', { p_car_id: car.id, p_user_id: userId, p_rows: report.rows.filter((r) => r.sure) });
    if (error) throw error;
    await admin
      .from('spec_lookups')
      .update({ status: 'done', found: report.rows, filled: filled ?? [], codes: report.codes, message: report.note, finished_at: new Date().toISOString(), ...addUp(usages) })
      .eq('id', lookupId);
  } catch (e) {
    console.error(e);
    await admin
      .from('spec_lookups')
      .update({ status: 'failed', message: failure(e).slice(0, 2000), finished_at: new Date().toISOString(), ...addUp(usages) })
      .eq('id', lookupId);
  }
}

/** A sentence for the card from what went wrong (an API error's JSON is no help there). */
function failure(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'The API key isn’t accepted. Check ANTHROPIC_API_KEY in Supabase.';
  if (e instanceof Anthropic.RateLimitError) return 'Too many searches right now. Try again in a minute.';
  if (e instanceof Anthropic.APIError) {
    const text = (e.error as { error?: { message?: string } } | undefined)?.error?.message ?? '';
    if (/credit balance/i.test(text)) return 'The Claude account has no credit left: add some at console.anthropic.com → Plans & Billing, then try again.';
    if (e.status === 529 || (e.status ?? 0) >= 500) return 'Claude is busy right now. Try again in a few minutes.';
    return text || `The search failed (${e.status ?? 'no answer'}).`;
  }
  return e instanceof Error ? e.message : 'The search failed.';
}

async function search(apiKey: string, car: LookupCar, engineCode: string | null, items: LookupItem[], usages: Usage[]) {
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: userPrompt(car, engineCode, items) }];
  const urls: string[] = [];
  const started = Date.now();
  for (let turn = 0; turn < 8; turn++) {
    const left = DEADLINE_MS - (Date.now() - started);
    if (left < 10_000) throw new Error('The search took too long. Try again, or add the engine code.');
    const res = await client.beta.messages.create(
      {
        model: MODEL,
        max_tokens: 16000,
        // if the model declines, the API runs the same request on its default fallback model
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: SYSTEM,
        tools: [
          { type: 'web_search_20260209', name: 'web_search', max_uses: 8, blocked_domains: BLOCKED_DOMAINS },
          { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 4, max_content_tokens: 8000, blocked_domains: BLOCKED_DOMAINS },
          REPORT_TOOL as unknown as Anthropic.Beta.BetaTool,
        ],
        messages,
      },
      { timeout: left },
    );
    usages.push(res.usage as Usage);
    urls.push(...readUrls(res.content));
    if (res.stop_reason === 'refusal') throw new Error('The search was declined.');
    const report = res.content.find((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use' && b.name === REPORT_TOOL.name);
    if (report) return { input: report.input, urls };
    if (res.stop_reason === 'max_tokens') throw new Error('The answer was too long.');
    messages.push({ role: 'assistant', content: res.content });
    // a long server-tool turn pauses: sending it back continues it; a turn that ended without reporting is asked to
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Call report_specs now with what you found (an empty list if nothing).' });
  }
  throw new Error('The search didn’t finish.');
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function route(req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Use POST');
    const userId = await requireMember(req);
    return await start(req, userId);
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'Unexpected error' }, { status: 500 });
  }
}

export default {
  async fetch(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const res = await route(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  },
};
