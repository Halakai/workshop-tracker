-- v2 P1b (docs/PLAN.md §15): "What this car takes", in full.
--   service_items.section       where an item is on the car's sheet: engine, brakes, gearbox, cooling, electrical, other
--   service_items.on_services   false: only on the sheet (engine code, bulbs, wheels), not on a service's checklist
--   fields' "measured": true    a reading taken at that visit (pads before, brake fluid water …): it stays on its entry
--                               and isn't what the car takes
--   new items                   Engine code, Gearbox, Power steering fluid, Bulbs, Wheels; brake discs ask their size
--   car_specs                   what a car takes, written on the car without an entry (one row per car and item)
--   save_car_spec()             writes or replaces that row, and clears it when nothing is left

-- ---------------------------------------------------------------------------
-- The checklist: sections, sheet-only items, readings
-- ---------------------------------------------------------------------------
alter table public.service_items
  add column section text not null default 'other' check (section in ('engine', 'brakes', 'gearbox', 'cooling', 'electrical', 'other')),
  add column on_services boolean not null default true;

insert into public.service_items (name, unit, sort_order, section, on_services, fields)
select v.name, v.unit, v.sort_order, v.section, v.on_services, v.fields
from (values
  ('Engine code', null::text, 5, 'engine', false,
    '[{"key": "code", "label": "Code", "type": "text", "placeholder": "e.g. BXE"}]'::jsonb),
  ('Gearbox', null, 95, 'gearbox', false,
    '[{"key": "type", "label": "Type", "type": "text", "options": ["Manual 5-speed", "Manual 6-speed", "Automatic", "DSG 6", "DSG 7", "CVT"]},
      {"key": "code", "label": "Code", "type": "text", "placeholder": "e.g. JCR"}]'),
  ('Power steering fluid', 'L', 135, 'other', true,
    '[{"key": "spec", "label": "Spec", "type": "text", "options": ["ATF Dexron III", "CHF 11S"]},
      {"key": "brand", "label": "Brand", "type": "text"}]'),
  ('Bulbs', null, 200, 'electrical', false,
    '[{"key": "low_beam", "label": "Low beam", "type": "text", "options": ["H1", "H4", "H7", "D1S", "D3S"], "short": "low"},
      {"key": "high_beam", "label": "High beam", "type": "text", "options": ["H1", "H7", "H9"], "short": "high"},
      {"key": "fog", "label": "Fog lights", "type": "text", "options": ["H8", "H11", "HB4"], "short": "fog"},
      {"key": "indicators", "label": "Indicators", "type": "text", "options": ["PY21W", "WY21W", "P21W"], "short": "indicators"}]'),
  ('Wheels', null, 210, 'other', false,
    '[{"key": "tyre_size", "label": "Tyre size", "type": "text", "placeholder": "e.g. 205/55 R16"},
      {"key": "pressure_front", "label": "Pressure front", "type": "number", "unit": "bar", "short": "front"},
      {"key": "pressure_rear", "label": "Pressure rear", "type": "number", "unit": "bar", "short": "rear"},
      {"key": "bolt_torque", "label": "Wheel bolts", "type": "number", "unit": "Nm", "short": "bolts"}]')
) as v (name, unit, sort_order, section, on_services, fields)
where not exists (select 1 from public.service_items i where lower(i.name) = lower(v.name));

update public.service_items i
set section = v.section
from (values
  ('Engine oil', 'engine'), ('Oil filter', 'engine'), ('Air filter', 'engine'), ('Fuel filter', 'engine'),
  ('Spark plugs', 'engine'), ('Glow plugs', 'engine'), ('Timing belt kit', 'engine'), ('Water pump', 'engine'),
  ('Auxiliary belt', 'engine'),
  ('Brake fluid', 'brakes'), ('Brake pads front', 'brakes'), ('Brake pads rear', 'brakes'),
  ('Brake discs front', 'brakes'), ('Brake discs rear', 'brakes'),
  ('Gearbox oil', 'gearbox'), ('Gearbox filter', 'gearbox'),
  ('Coolant', 'cooling'), ('Refrigerant', 'cooling'), ('Cabin filter', 'cooling'),
  ('Battery', 'electrical')
) as v (name, section)
where lower(i.name) = lower(v.name);

-- readings taken at the visit
update public.service_items i
set fields = (
  select jsonb_agg(case when e.f ->> 'key' in ('before_mm', 'water_pct', 'protects_c', 'leaks') then e.f || '{"measured": true}'::jsonb else e.f end
                   order by e.ord)
  from jsonb_array_elements(i.fields) with ordinality as e (f, ord)
)
where exists (select 1 from jsonb_array_elements(i.fields) f where f ->> 'key' in ('before_mm', 'water_pct', 'protects_c', 'leaks'));

-- brake discs: their size and the minimum thickness, before the readings
update public.service_items i
set fields = (
  select jsonb_agg(x.f order by x.ord)
  from (
    select e.f, e.ord from jsonb_array_elements(i.fields) with ordinality as e (f, ord) where not coalesce((e.f ->> 'measured')::boolean, false)
    union all
    select n.f, 1000 + n.ord
    from jsonb_array_elements('[{"key": "size", "label": "Size", "type": "text", "placeholder": "e.g. 288 × 25 mm"},
                                {"key": "min_mm", "label": "Minimum", "type": "number", "unit": "mm", "short": "min"}]'::jsonb)
         with ordinality as n (f, ord)
    union all
    select e.f, 2000 + e.ord from jsonb_array_elements(i.fields) with ordinality as e (f, ord) where coalesce((e.f ->> 'measured')::boolean, false)
  ) x
)
where lower(i.name) in ('brake discs front', 'brake discs rear')
  and jsonb_array_length(i.fields) <= 10
  and not exists (select 1 from jsonb_array_elements(i.fields) f where f ->> 'key' in ('size', 'min_mm'));

-- ---------------------------------------------------------------------------
-- What a car takes, written on the car
-- ---------------------------------------------------------------------------
create table public.car_specs (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.cars (id) on delete cascade,
  -- the checklist item's name (or any part), like an entry line's name
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  -- how much it takes: 4.3 (L of oil)
  qty numeric(12, 3) check (qty > 0),
  unit text check (unit is null or char_length(unit) <= 20),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
create unique index car_specs_item_key on public.car_specs (car_id, lower(name));

create trigger car_specs_audit before insert or update on public.car_specs
  for each row execute function app.stamp_audit();

alter table public.car_specs enable row level security;
revoke all on public.car_specs from anon, authenticated;
grant all on public.car_specs to service_role;
-- written by save_car_spec()
grant select on public.car_specs to authenticated;

create policy "members read what cars take" on public.car_specs
  for select to authenticated using ((select app.is_member()) and app.car_visible(car_id));

-- p_details: field key → value (text or a number); empty values are left out. With no details, amount or note left,
-- the row goes (the car's entries show again). Returns the row's id, or null when it went.
create function public.save_car_spec(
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
  v_details jsonb;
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
  select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value) = 'string' then to_jsonb(btrim(e.value #>> '{}')) else e.value end), '{}'::jsonb)
  into v_details
  from jsonb_each(case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end) e
  where (jsonb_typeof(e.value) = 'string' and btrim(e.value #>> '{}') <> '') or jsonb_typeof(e.value) = 'number';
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
    set name = excluded.name, details = excluded.details, qty = excluded.qty, unit = excluded.unit, note = excluded.note
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.save_car_spec(uuid, text, jsonb, numeric, text, text) from public, anon;
grant execute on function public.save_car_spec(uuid, text, jsonb, numeric, text, text) to authenticated;
