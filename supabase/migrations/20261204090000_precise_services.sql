-- v2 P1 (docs/PLAN.md §15): precise services.
--   service_items.fields          what each checklist item asks (viscosity, norm, part number, measured mm …)
--   service_items.interval_*      how often it's due (engine oil 15 000 km / 12 months …)
--   service_items.only_fuel       petrol or diesel engines only (spark plugs, glow plugs)
--   service_type_items            a kind of service's template: the items picking it ticks
--   car_service_lines.details     the item's fields as filled in; `detail` stays their summary for the history
--   car_service_lines.next_due_*  a reminder per item: the newest line of an item on a car is its reminder
--   app.applied_requests          a save sent twice (the reply got lost, P4's outbox) returns what the first one did
--   save_car_service()            takes the details, the reminders per line and a request ID
--   add_service_stock_line()      a part from stock also takes its details and reminder

-- ---------------------------------------------------------------------------
-- The checklist: fields, intervals, fuel
-- ---------------------------------------------------------------------------
alter table public.service_items
  add column fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 12),
  add column interval_km integer check (interval_km between 100 and 1000000),
  add column interval_months integer check (interval_months between 1 and 240),
  add column only_fuel text check (only_fuel in ('petrol', 'diesel'));

insert into public.service_items (name, unit, sort_order)
select v.name, v.unit, v.sort_order
from (values ('Gearbox filter', null::text, 105), ('Refrigerant', 'g', 185)) as v (name, unit, sort_order)
where not exists (select 1 from public.service_items i where lower(i.name) = lower(v.name));

-- a field: { key, label, type: text | number | choice, unit?, options?, placeholder?, short? }
--   options  suggestions (text) or the choices (choice)
--   short    what the summary puts before a number ("before 4 mm"); without it only the value and its unit
with f (brand, part_no) as (
  select '{"key": "brand", "label": "Brand", "type": "text"}'::jsonb,
         '{"key": "part_no", "label": "Part no.", "type": "text"}'::jsonb
),
seed (name, fields, interval_km, interval_months, only_fuel) as (
  select v.name, coalesce(v.fields, jsonb_build_array(f.brand, f.part_no)), v.interval_km, v.interval_months, v.only_fuel
  from f, lateral (values
    ('Engine oil', jsonb_build_array(
       '{"key": "viscosity", "label": "Viscosity", "type": "text", "options": ["0W-20", "0W-30", "5W-30", "5W-40", "10W-40", "15W-40"]}'::jsonb,
       '{"key": "norm", "label": "Norm", "type": "text", "placeholder": "e.g. VW 507.00"}'::jsonb,
       f.brand), 15000, 12, null::text),
    ('Oil filter', null::jsonb, null::integer, null::integer, null),
    ('Air filter', null, 30000, 24, null),
    ('Cabin filter', null, null, 12, null),
    ('Fuel filter', null, 30000, 24, null),
    ('Gearbox filter', null, null, null, null),
    ('Spark plugs', null, 60000, 48, 'petrol'),
    ('Glow plugs', null, null, null, 'diesel'),
    ('Timing belt kit', null, 120000, 60, null),
    ('Water pump', null, null, null, null),
    ('Auxiliary belt', null, null, null, null),
    ('Wiper blades', null, null, null, null),
    ('Brake pads front', jsonb_build_array(f.brand, f.part_no,
       '{"key": "before_mm", "label": "Left before", "type": "number", "unit": "mm", "short": "before"}'::jsonb), null, null, null),
    ('Brake pads rear', jsonb_build_array(f.brand, f.part_no,
       '{"key": "before_mm", "label": "Left before", "type": "number", "unit": "mm", "short": "before"}'::jsonb), null, null, null),
    ('Brake discs front', jsonb_build_array(f.brand, f.part_no,
       '{"key": "before_mm", "label": "Measured before", "type": "number", "unit": "mm", "short": "before"}'::jsonb), null, null, null),
    ('Brake discs rear', jsonb_build_array(f.brand, f.part_no,
       '{"key": "before_mm", "label": "Measured before", "type": "number", "unit": "mm", "short": "before"}'::jsonb), null, null, null),
    ('Brake fluid', jsonb_build_array(
       '{"key": "spec", "label": "Spec", "type": "choice", "options": ["DOT 4", "DOT 4 LV", "DOT 5.1"]}'::jsonb,
       '{"key": "water_pct", "label": "Water before", "type": "number", "unit": "%", "short": "water"}'::jsonb), null, 24, null),
    ('Coolant', jsonb_build_array(
       '{"key": "spec", "label": "Type", "type": "text", "options": ["G11", "G12", "G12+", "G12++", "G13"]}'::jsonb,
       '{"key": "protects_c", "label": "Protects to", "type": "number", "unit": "°C", "short": "to"}'::jsonb), null, 60, null),
    ('Gearbox oil', jsonb_build_array(
       '{"key": "spec", "label": "Spec", "type": "text", "options": ["75W-80", "75W-90", "ATF", "DSG"]}'::jsonb,
       f.brand), 60000, null, null),
    ('Refrigerant', jsonb_build_array(
       '{"key": "type", "label": "Type", "type": "choice", "options": ["R134a", "R1234yf"]}'::jsonb,
       '{"key": "leaks", "label": "Leak test", "type": "choice", "options": ["No leaks", "Leaking"]}'::jsonb), null, 24, null),
    ('Battery', jsonb_build_array(f.brand,
       '{"key": "ah", "label": "Capacity", "type": "number", "unit": "Ah"}'::jsonb,
       '{"key": "cca", "label": "Cold cranking", "type": "number", "unit": "A"}'::jsonb), null, null, null)
  ) as v (name, fields, interval_km, interval_months, only_fuel)
)
update public.service_items i
set fields = s.fields, interval_km = s.interval_km, interval_months = s.interval_months, only_fuel = s.only_fuel
from seed s
where lower(i.name) = lower(s.name);

-- ---------------------------------------------------------------------------
-- Templates: what each kind of service ticks
-- ---------------------------------------------------------------------------
insert into public.service_types (name, sort_order)
select v.name, v.sort_order
from (values ('Brakes', 40), ('A/C service', 50), ('Gearbox oil', 60), ('Battery', 70)) as v (name, sort_order)
where not exists (select 1 from public.service_types t where lower(t.name) = lower(v.name));

create table public.service_type_items (
  service_type_id uuid not null references public.service_types (id) on delete cascade,
  service_item_id uuid not null references public.service_items (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) default auth.uid(),
  primary key (service_type_id, service_item_id)
);
create index service_type_items_item_idx on public.service_type_items (service_item_id);

insert into public.service_type_items (service_type_id, service_item_id)
select t.id, i.id
from (values
  ('small service', 'engine oil'), ('small service', 'oil filter'),
  ('big service', 'engine oil'), ('big service', 'oil filter'), ('big service', 'air filter'),
  ('big service', 'cabin filter'), ('big service', 'fuel filter'), ('big service', 'spark plugs'),
  ('timing belt', 'timing belt kit'), ('timing belt', 'water pump'), ('timing belt', 'auxiliary belt'),
  ('timing belt', 'coolant'),
  ('brakes', 'brake pads front'), ('brakes', 'brake discs front'), ('brakes', 'brake fluid'),
  ('a/c service', 'refrigerant'), ('a/c service', 'cabin filter'),
  ('gearbox oil', 'gearbox oil'), ('gearbox oil', 'gearbox filter'),
  ('battery', 'battery')
) as v (type_name, item_name)
join public.service_types t on lower(t.name) = v.type_name
join public.service_items i on lower(i.name) = v.item_name
on conflict do nothing;

alter table public.service_type_items enable row level security;
revoke all on public.service_type_items from anon, authenticated;
grant all on public.service_type_items to service_role;
grant select, insert, delete on public.service_type_items to authenticated;

create policy "members read the templates" on public.service_type_items
  for select to authenticated using ((select app.is_member()));
create policy "members add to a template" on public.service_type_items
  for insert to authenticated with check ((select app.is_member()));
create policy "admins take out of a template" on public.service_type_items
  for delete to authenticated using ((select app.is_admin()));

-- ---------------------------------------------------------------------------
-- Lines: details and a reminder each
-- ---------------------------------------------------------------------------
alter table public.car_service_lines
  add column details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  add column next_due_on date,
  add column next_due_km integer check (next_due_km >= 0);

-- a whole service's reminder moves to its engine oil line (cars still open; a settled car's entries stay as they are)
with oil as (
  select distinct on (l.service_id) l.id, l.service_id
  from public.car_service_lines l
  join public.car_services s on s.id = l.service_id
  join public.cars c on c.id = s.car_id
  where s.kind = 'service' and (s.next_due_on is not null or s.next_due_km is not null)
    and c.settled_at is null and l.kind = 'item' and lower(l.name) = 'engine oil'
  order by l.service_id, l.sort_order
)
update public.car_service_lines l
set next_due_on = s.next_due_on, next_due_km = s.next_due_km
from oil, public.car_services s
where l.id = oil.id and s.id = oil.service_id;

update public.car_services s
set next_due_on = null, next_due_km = null
where s.kind = 'service'
  and exists (select 1 from public.car_service_lines l
              where l.service_id = s.id and l.kind = 'item' and lower(l.name) = 'engine oil'
                and (l.next_due_on is not null or l.next_due_km is not null))
  and exists (select 1 from public.cars c where c.id = s.car_id and c.settled_at is null);

-- ---------------------------------------------------------------------------
-- Requests already applied (a save sent twice does it once)
-- ---------------------------------------------------------------------------
create table app.applied_requests (
  id uuid primary key,
  user_id uuid not null,
  fn text not null,
  result jsonb,
  created_at timestamptz not null default now()
);
alter table app.applied_requests enable row level security;
revoke all on app.applied_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Saving an entry (R7-3's function, with details, reminders per line and a request ID)
--   p_lines  [{ id?, kind, name, detail, details, qty, unit, source, price_cents, next_due_on, next_due_km }]
--            a part from stock already saved: { id, source: 'stock', detail, details, next_due_on, next_due_km }
-- ---------------------------------------------------------------------------
drop function public.save_car_service(uuid, uuid, jsonb, jsonb, uuid, jsonb);

create function public.save_car_service(
  p_id uuid,
  p_car_id uuid,
  p_entry jsonb,
  p_lines jsonb default '[]'::jsonb,
  p_paid_by uuid default null,
  p_tyres jsonb default null,
  p_request_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_car public.cars%rowtype;
  v_id uuid;
  v_kind text := coalesce(p_entry ->> 'kind', 'service');
  v_line jsonb;
  v_line_id uuid;
  v_details jsonb;
  v_order integer := 0;
  v_parts bigint;
  v_costs bigint;
  v_payer_ok boolean;
  v_external uuid;
  v_category uuid;
  v_title text;
  v_date date;
  v_km integer;
  v_garage text;
  v_done jsonb;
begin
  if not (select app.is_member()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- sent before: what it did then
  if p_request_id is not null then
    select result into v_done from app.applied_requests where id = p_request_id and user_id = auth.uid();
    if found then
      return (v_done ->> 'id')::uuid;
    end if;
  end if;
  select * into v_car from public.cars where id = p_car_id;
  if not found or not app.car_visible(p_car_id) then
    raise exception 'Car not found';
  end if;
  if v_car.settled_at is not null then
    raise exception 'This car is settled; its entries can''t be changed anymore' using errcode = '23514';
  end if;
  v_date := coalesce((p_entry ->> 'performed_on')::date, current_date);
  v_km := (p_entry ->> 'mileage_km')::integer;
  v_garage := nullif(btrim(coalesce(p_entry ->> 'garage', '')), '');

  if p_id is null then
    insert into public.car_services
      (car_id, kind, performed_on, mileage_km, service_type_id, description, garage, notes, result, defects, valid_from,
       valid_until, policy_number, cover, problem, system, paid_by, next_due_on, next_due_km)
    values
      (p_car_id, v_kind, v_date, v_km, (p_entry ->> 'service_type_id')::uuid, nullif(btrim(coalesce(p_entry ->> 'description', '')), ''),
       v_garage, nullif(btrim(coalesce(p_entry ->> 'notes', '')), ''), p_entry ->> 'result',
       nullif(btrim(coalesce(p_entry ->> 'defects', '')), ''), (p_entry ->> 'valid_from')::date, (p_entry ->> 'valid_until')::date,
       nullif(btrim(coalesce(p_entry ->> 'policy_number', '')), ''), p_entry ->> 'cover',
       nullif(btrim(coalesce(p_entry ->> 'problem', '')), ''), p_entry ->> 'system',
       case when v_car.owner_kind = 'workshop' then p_paid_by end,
       (p_entry ->> 'next_due_on')::date, (p_entry ->> 'next_due_km')::integer)
    returning id into v_id;
  else
    update public.car_services
    set kind = v_kind, performed_on = v_date, mileage_km = v_km, service_type_id = (p_entry ->> 'service_type_id')::uuid,
        description = nullif(btrim(coalesce(p_entry ->> 'description', '')), ''), garage = v_garage,
        notes = nullif(btrim(coalesce(p_entry ->> 'notes', '')), ''), result = p_entry ->> 'result',
        defects = nullif(btrim(coalesce(p_entry ->> 'defects', '')), ''), valid_from = (p_entry ->> 'valid_from')::date,
        valid_until = (p_entry ->> 'valid_until')::date, policy_number = nullif(btrim(coalesce(p_entry ->> 'policy_number', '')), ''),
        cover = p_entry ->> 'cover', problem = nullif(btrim(coalesce(p_entry ->> 'problem', '')), ''), system = p_entry ->> 'system',
        paid_by = case when v_car.owner_kind = 'workshop' then p_paid_by end,
        next_due_on = (p_entry ->> 'next_due_on')::date, next_due_km = (p_entry ->> 'next_due_km')::integer
    where id = p_id and car_id = p_car_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Entry not found';
    end if;
  end if;

  -- lines: the ones sent are kept (by id) or added; the rest go. Parts from stock stay; their details and
  -- reminder can change. Details and reminders only change when they're sent: the app from before P1 (still on a
  -- phone until it updates) doesn't send them and mustn't wipe them.
  delete from public.car_service_lines l
  where l.service_id = v_id and l.source is distinct from 'stock'
    and not exists (select 1 from jsonb_array_elements(p_lines) x where x ->> 'id' = l.id::text);
  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_order := v_order + 1;
    v_details := case when jsonb_typeof(v_line -> 'details') = 'object' then jsonb_strip_nulls(v_line -> 'details') else '{}'::jsonb end;
    if v_line ->> 'source' = 'stock' then
      update public.car_service_lines
      set detail = case when v_line ? 'detail' then nullif(btrim(coalesce(v_line ->> 'detail', '')), '') else detail end,
          details = case when v_line ? 'details' then v_details else details end,
          next_due_on = case when v_line ? 'next_due_on' then (v_line ->> 'next_due_on')::date else next_due_on end,
          next_due_km = case when v_line ? 'next_due_km' then (v_line ->> 'next_due_km')::integer else next_due_km end,
          sort_order = v_order
      where id = (v_line ->> 'id')::uuid and service_id = v_id and stock_movement_id is not null;
      continue;
    end if;
    v_line_id := null;
    if v_line ->> 'id' is not null then
      update public.car_service_lines
      set kind = v_line ->> 'kind', name = btrim(v_line ->> 'name'), detail = nullif(btrim(coalesce(v_line ->> 'detail', '')), ''),
          details = case when v_line ? 'details' then v_details else details end,
          qty = (v_line ->> 'qty')::numeric, unit = nullif(btrim(coalesce(v_line ->> 'unit', '')), ''),
          source = v_line ->> 'source', price_cents = (v_line ->> 'price_cents')::bigint, sort_order = v_order,
          next_due_on = case when v_line ? 'next_due_on' then (v_line ->> 'next_due_on')::date else next_due_on end,
          next_due_km = case when v_line ? 'next_due_km' then (v_line ->> 'next_due_km')::integer else next_due_km end
      where id = (v_line ->> 'id')::uuid and service_id = v_id and stock_movement_id is null
      returning id into v_line_id;
    end if;
    if v_line_id is null then
      insert into public.car_service_lines
        (service_id, kind, name, detail, details, qty, unit, source, price_cents, sort_order, next_due_on, next_due_km)
      values (v_id, v_line ->> 'kind', btrim(v_line ->> 'name'), nullif(btrim(coalesce(v_line ->> 'detail', '')), ''), v_details,
              (v_line ->> 'qty')::numeric, nullif(btrim(coalesce(v_line ->> 'unit', '')), ''), v_line ->> 'source',
              (v_line ->> 'price_cents')::bigint, v_order, (v_line ->> 'next_due_on')::date, (v_line ->> 'next_due_km')::integer);
    end if;
  end loop;

  -- tyre sets: the one going on is fitted, the one coming off stored (or gone), new tyres become a new set
  if p_tyres is not null and v_car.owner_kind <> 'customer' then
    if p_tyres ->> 'off_id' is not null then
      update public.car_parts
      set state = coalesce(p_tyres ->> 'off_state', 'stored'),
          details = details || jsonb_strip_nulls(jsonb_build_object('stored_at', nullif(btrim(coalesce(p_tyres ->> 'stored_at', '')), ''),
                                                                    'tread_mm', nullif(btrim(coalesce(p_tyres ->> 'tread_mm', '')), '')))
      where id = (p_tyres ->> 'off_id')::uuid and car_id = p_car_id and kind = 'tyres';
    end if;
    if p_tyres ->> 'on_id' is not null then
      update public.car_parts set state = 'fitted', fitted_km = coalesce(v_km, fitted_km)
      where id = (p_tyres ->> 'on_id')::uuid and car_id = p_car_id and kind = 'tyres';
    end if;
    if p_tyres -> 'new_set' is not null and jsonb_typeof(p_tyres -> 'new_set') = 'object' then
      insert into public.car_parts (car_id, service_id, kind, name, brand_id, bought_on, bought_from, fitted_km, state, details)
      values (p_car_id, v_id, 'tyres', coalesce(nullif(btrim(p_tyres -> 'new_set' ->> 'name'), ''), 'Tyres'),
              (p_tyres -> 'new_set' ->> 'brand_id')::uuid, v_date, v_garage, v_km, 'fitted',
              coalesce(p_tyres -> 'new_set' -> 'details', '{}'::jsonb));
    end if;
  end if;

  -- the workshop's money: parts bought, and work and fees; replaced on every save
  if v_car.owner_kind = 'workshop' then
    delete from public.transactions where made_by_service_id = v_id;
    select coalesce(sum(price_cents) filter (where kind = 'item' and source = 'bought'), 0),
           coalesce(sum(price_cents) filter (where kind in ('work', 'fee')), 0)
    into v_parts, v_costs
    from public.car_service_lines where service_id = v_id;
    if v_parts + v_costs > 0 then
      select (a.kind = 'wallet' or (a.kind = 'partner' and p.is_active)) into v_payer_ok
      from public.accounts a left join public.profiles p on p.id = a.partner_id
      where a.id = p_paid_by;
      if not coalesce(v_payer_ok, false) then
        raise exception 'Who paid?' using errcode = '23514';
      end if;
      select a.id into v_external from public.accounts a where a.kind = 'external';
      v_title := case v_kind when 'service' then 'Service' when 'inspection' then 'Inspection' when 'insurance' then 'Insurance'
                             when 'tyres' then 'Tyres' else 'Repair' end;
      if v_parts > 0 then
        insert into public.transactions
          (occurred_on, amount_cents, kind, category, from_account_id, to_account_id, description, counterparty, car_id,
           service_id, made_by_service_id)
        values (v_date, v_parts, 'expense', 'car_part', p_paid_by, v_external, v_title || ': parts', v_garage, p_car_id, v_id, v_id);
      end if;
      if v_costs > 0 then
        select id into v_category from public.expense_categories
        where lower(name) = case v_kind when 'inspection' then 'technical inspection' when 'insurance' then 'insurance' else 'service & repairs' end;
        if v_category is null then
          select id into v_category from public.expense_categories where lower(name) = 'service & repairs';
        end if;
        if v_category is null then
          insert into public.expense_categories (name, sort_order) values ('Service & repairs', 25) returning id into v_category;
        end if;
        insert into public.transactions
          (occurred_on, amount_cents, kind, category, from_account_id, to_account_id, description, counterparty, car_id,
           expense_category_id, service_id, made_by_service_id)
        values (v_date, v_costs, 'expense', 'car_cost', p_paid_by, v_external, v_title, v_garage, p_car_id, v_category, v_id, v_id);
      end if;
    end if;
  end if;

  if p_request_id is not null then
    insert into app.applied_requests (id, user_id, fn, result)
    values (p_request_id, auth.uid(), 'save_car_service', jsonb_build_object('id', v_id));
  end if;
  return v_id;
end;
$$;
revoke all on function public.save_car_service(uuid, uuid, jsonb, jsonb, uuid, jsonb, uuid) from public, anon;
grant execute on function public.save_car_service(uuid, uuid, jsonb, jsonb, uuid, jsonb, uuid) to authenticated;

-- a part from workshop stock on an entry, now with its details and reminder
drop function public.add_service_stock_line(uuid, uuid, text, text);

create function public.add_service_stock_line(
  p_service_id uuid,
  p_movement_id uuid,
  p_name text,
  p_detail text default null,
  p_details jsonb default null,
  p_next_due_on date default null,
  p_next_due_km integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service public.car_services%rowtype;
  v_movement public.stock_movements%rowtype;
  v_unit text;
  v_id uuid;
begin
  if not (select app.is_member()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_service from public.car_services where id = p_service_id;
  if not found or not app.car_visible(v_service.car_id) then
    raise exception 'Entry not found';
  end if;
  select * into v_movement from public.stock_movements where id = p_movement_id;
  if not found or v_movement.car_id is distinct from v_service.car_id or v_movement.type <> 'use_car' then
    raise exception 'Those parts weren''t used on this car' using errcode = '23514';
  end if;
  if not app.car_open(v_service.car_id) then
    raise exception 'This car is settled; its entries can''t be changed anymore' using errcode = '23514';
  end if;
  -- added once: sent again (the reply got lost), it's the same line
  select id into v_id from public.car_service_lines where stock_movement_id = p_movement_id;
  if found then
    return v_id;
  end if;
  select u.name into v_unit from public.items i join public.units u on u.id = i.unit_id where i.id = v_movement.item_id;
  update public.stock_movements set service_id = p_service_id where id = p_movement_id;
  insert into public.car_service_lines (service_id, kind, name, detail, details, qty, unit, source, price_cents, stock_movement_id,
                                        sort_order, next_due_on, next_due_km)
  values (p_service_id, 'item', btrim(p_name), nullif(btrim(coalesce(p_detail, '')), ''),
          case when jsonb_typeof(p_details) = 'object' then jsonb_strip_nulls(p_details) else '{}'::jsonb end,
          -v_movement.qty_delta, v_unit, 'stock', -v_movement.value_delta_cents, p_movement_id,
          coalesce((select max(sort_order) + 1 from public.car_service_lines where service_id = p_service_id), 1),
          p_next_due_on, p_next_due_km)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.add_service_stock_line(uuid, uuid, text, text, jsonb, date, integer) from public, anon;
grant execute on function public.add_service_stock_line(uuid, uuid, text, text, jsonb, date, integer) to authenticated;
