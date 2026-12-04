// The app with made-up data, for trying it out: `npm run dev`, then /app/demo.html. Nobody is signed in, nothing
// leaves this computer and nothing is saved: every call to the database is answered here. Only the manuals' index is
// real (scripts/manuals-dev.ts). Never part of the build.
import { DEMO_TABLES, DEMO_USER } from './data';
import { demoDelete, demoInsert, demoSpecLookup, demoUpdate, derived, DEMO_RPC, type Row } from './rpc';

// the sign-in is kept in memory, apart from a real one in this browser
const memory = new Map<string, string>();
const mine = (key: string) => key.startsWith('sb-');
const { getItem, setItem, removeItem } = Storage.prototype;
Storage.prototype.getItem = function (key) {
  return mine(key) ? (memory.get(key) ?? null) : getItem.call(this, key);
};
Storage.prototype.setItem = function (key, value) {
  if (mine(key)) memory.set(key, value);
  else setItem.call(this, key, value);
};
Storage.prototype.removeItem = function (key) {
  if (mine(key)) memory.delete(key);
  else removeItem.call(this, key);
};
Reflect.deleteProperty(window, 'BroadcastChannel');

const host = new URL(import.meta.env.VITE_SUPABASE_URL || 'http://localhost:54321').hostname;
const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '');
const expires = Math.floor(Date.now() / 1000) + 365 * 86_400;
memory.set(
  `sb-${host.split('.')[0]}-auth-token`,
  JSON.stringify({
    access_token: `${part({ alg: 'none' })}.${part({ sub: DEMO_USER.id, exp: expires })}.demo`,
    refresh_token: 'demo',
    token_type: 'bearer',
    expires_in: 365 * 86_400,
    expires_at: expires,
    user: { ...DEMO_USER, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }),
);

const realFetch = window.fetch.bind(window);
const answer = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

window.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.origin === window.location.origin) return realFetch(input, init);
  if (url.hostname !== host) return answer({ message: 'Not in the demo' }, 404);

  const single = (request.headers.get('accept') ?? '').includes('vnd.pgrst.object');
  const reply = (rows: Row[]) => {
    // without .select() the app asks for nothing back
    if (request.method !== 'GET' && !(request.headers.get('prefer') ?? '').includes('return=representation')) return answer(null, 204);
    if (single) return rows[0] ? answer(rows[0]) : answer({ code: 'PGRST116', message: 'none' }, 406);
    return answer(rows);
  };

  // database functions the demo knows (src/demo/rpc.ts)
  const rpc = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (rpc) {
    const run = DEMO_RPC[rpc];
    if (!run) return answer({ message: 'This is a demo: that isn’t saved.' }, 400);
    try {
      const args = request.method === 'GET' ? Object.fromEntries(url.searchParams) : ((await request.json().catch(() => ({}))) as Row);
      return answer(run(args) ?? null);
    } catch (e) {
      return answer({ code: '23514', message: (e as Error).message }, 400);
    }
  }

  // "Find online" (the spec-lookup function) answers with made-up values after a few seconds
  if (url.pathname.endsWith('/functions/v1/spec-lookup')) {
    try {
      return answer(demoSpecLookup((await request.json()) as Row), 202);
    } catch (e) {
      return answer({ error: (e as Error).message }, 400);
    }
  }

  const table = /\/rest\/v1\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (!table) return url.pathname.includes('/files/sign') ? answer({ links: {} }) : answer({ error: 'Not in the demo' }, 400);
  const matching = (all: Row[] = DEMO_TABLES[table] ?? []) => {
    let rows = all;
    for (const [column, filter] of url.searchParams) {
      if (filter.startsWith('eq.')) rows = rows.filter((r) => String(r[column]) === filter.slice(3));
      else if (filter.startsWith('gte.')) rows = rows.filter((r) => String(r[column]) >= filter.slice(4));
      else if (filter.startsWith('in.(')) rows = rows.filter((r) => filter.slice(4, -1).split(',').includes(String(r[column])));
    }
    return rows;
  };

  // changes are kept in memory: they last until the page is reloaded
  try {
    if (request.method === 'POST') {
      const body = (await request.json()) as Row | Row[];
      const added = (Array.isArray(body) ? body : [body]).map((values) => demoInsert(table, values));
      return reply(added);
    }
    if (request.method === 'PATCH') {
      const values = (await request.json()) as Row;
      return reply(matching().map((row) => demoUpdate(table, row, values)));
    }
    if (request.method === 'DELETE') return reply(demoDelete(table, matching()));
  } catch (e) {
    return answer({ code: '23514', message: (e as Error).message }, 400);
  }

  let rows = matching(derived(table));
  const limit = Number(url.searchParams.get('limit') ?? 0);
  if (limit) rows = rows.slice(0, limit);
  return reply(rows);
};

void import('../main');
