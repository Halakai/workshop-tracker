-- v2 P1c (docs/PLAN.md §15): "Find online" fills "What this car takes" from the web.
--   car_specs.found_online / source_url   a value the web search found, with the page it came from; a person saving
--                                         the item makes it theirs again
--   spec_lookups                          each search: who, when, how it went, what it found and what it cost
--   save_found_specs()                    the spec-lookup function's write: only items the car doesn't know yet
--                                         (nothing a person wrote, nothing an entry says) and earlier finds

-- ---------------------------------------------------------------------------
-- Found values on the car's sheet
-- ---------------------------------------------------------------------------
alter table public.car_specs
  add column found_online boolean not null default false,
  add column source_url text check (source_url is null or (char_length(source_url) <= 500 and source_url ~ '^https?://'));

-- A detail map as kept: text (trimmed) or numbers, empty values left out.
create function app.clean_spec_details(p_details jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value) = 'string' then to_jsonb(btrim(e.value #>> '{}')) else e.value end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end) e
  where (jsonb_typeof(e.value) = 'string' and btrim(e.value #>> '{}') <> '') or jsonb_typeof(e.value) = 'number';
$$;

-- a person writing an item makes it theirs: no longer "found online"
create or replace function public.save_car_spec(
  p_car_id uuid,
  p_name text,
  p_details jsonb default '{}'::jsonb,
  p_qty numeric default null,
  p_unit text default null,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_details jsonb := app.clean_spec_details(p_details);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  if not (select app.is_member()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cars where id = p_car_id) or not app.car_visible(p_car_id) then
    raise exception 'Car not found';
  end if;
  if v_name = '' then
    raise exception 'What does it take?' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_each(v_details) e where char_length(e.value #>> '{}') > 200) then
    raise exception 'At most 200 letters in a field' using errcode = '23514';
  end if;

  if v_details = '{}'::jsonb and p_qty is null and v_note is null then
    delete from public.car_specs where car_id = p_car_id and lower(name) = lower(v_name);
    return null;
  end if;

  insert into public.car_specs (car_id, name, details, qty, unit, note)
  values (p_car_id, v_name, v_details, p_qty, nullif(btrim(coalesce(p_unit, '')), ''), v_note)
  on conflict (car_id, lower(name)) do update
    set name = excluded.name, details = excluded.details, qty = excluded.qty, unit = excluded.unit, note = excluded.note,
        found_online = false, source_url = null
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The searches
-- ---------------------------------------------------------------------------
create table public.spec_lookups (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.cars (id) on delete cascade,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  -- the engine code it searched with (null: none known)
  engine_code text check (engine_code is null or char_length(engine_code) <= 40),
  model text not null,
  -- everything it found: [{ name, details, qty, unit, note, source_url, sure }], also what the car knew already
  found jsonb not null default '[]'::jsonb check (jsonb_typeof(found) = 'array'),
  -- the items it wrote on the car's sheet
  filled text[] not null default '{}',
  -- engine codes the car could have, when none was given and the answers depend on it
  codes text[] not null default '{}',
  -- what it says about the result, or why it failed
  message text check (message is null or char_length(message) <= 2000),
  input_tokens integer,
  output_tokens integer,
  searches integer,
  cost_usd numeric(8, 4),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  finished_at timestamptz
);
create index spec_lookups_car_idx on public.spec_lookups (car_id, created_at desc);
create index spec_lookups_created_idx on public.spec_lookups (created_at);

alter table public.spec_lookups enable row level security;
revoke all on public.spec_lookups from anon, authenticated;
grant all on public.spec_lookups to service_role;
-- written by the spec-lookup function only
grant select on public.spec_lookups to authenticated;

create policy "members read the searches" on public.spec_lookups
  for select to authenticated using ((select app.is_member()) and app.car_visible(car_id));

-- p_rows: [{ name, details, qty, unit, note, source_url }]. Writes each item the car doesn't know yet (nothing a
-- person wrote on the sheet, no entry line that says what it took) or found online before. Returns what it wrote.
create function public.save_found_specs(p_car_id uuid, p_user_id uuid, p_rows jsonb) returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_name text;
  v_details jsonb;
  v_qty numeric;
  v_url text;
  v_filled text[] := '{}';
begin
  for v_row in select * from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end)
  loop
    v_name := btrim(coalesce(v_row ->> 'name', ''));
    continue when v_name = '' or char_length(v_name) > 80;
    v_details := app.clean_spec_details(v_row -> 'details');
    continue when exists (select 1 from jsonb_each(v_details) e where char_length(e.value #>> '{}') > 200);
    v_qty := case when jsonb_typeof(v_row -> 'qty') = 'number' and (v_row ->> 'qty')::numeric > 0 then (v_row ->> 'qty')::numeric end;
    continue when v_details = '{}'::jsonb and v_qty is null;
    v_url := v_row ->> 'source_url';
    continue when v_url is null or char_length(v_url) > 500 or v_url !~ '^https?://';
    -- a person's own value
    continue when exists (select 1 from public.car_specs s where s.car_id = p_car_id and lower(s.name) = lower(v_name) and not s.found_online);
    -- an entry that says what it took
    continue when exists (
      select 1 from public.car_service_lines l join public.car_services e on e.id = l.service_id
      where e.car_id = p_car_id and l.kind = 'item' and lower(btrim(l.name)) = lower(v_name)
        and (l.details <> '{}'::jsonb or nullif(btrim(coalesce(l.detail, '')), '') is not null or l.qty is not null)
    );
    insert into public.car_specs (car_id, name, details, qty, unit, note, found_online, source_url, created_by)
    values (p_car_id, v_name, v_details, v_qty,
            case when v_qty is not null then nullif(left(btrim(coalesce(v_row ->> 'unit', '')), 20), '') end,
            nullif(left(btrim(coalesce(v_row ->> 'note', '')), 300), ''), true, v_url, p_user_id)
    on conflict (car_id, lower(name)) do update
      set details = excluded.details, qty = excluded.qty, unit = excluded.unit, note = excluded.note, source_url = excluded.source_url
      where public.car_specs.found_online;
    v_filled := v_filled || v_name;
  end loop;
  return v_filled;
end;
$$;
revoke all on function public.save_found_specs(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_found_specs(uuid, uuid, jsonb) to service_role;
revoke all on function app.clean_spec_details(jsonb) from public;
grant execute on function app.clean_spec_details(jsonb) to authenticated, service_role;
