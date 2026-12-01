-- R7-3 (docs/PLAN.md §14): a car's entries by kind — Service, Inspection (with registration), Insurance, Tyres,
-- Repair — each with its own fields and its lines (checklist items, work, fees) with prices.
--   car_services.kind           which kind of entry it is (old services are sorted in below)
--   car_service_lines           what the entry is made of: items (bought, from stock, or ones we had), work, fees
--   car_services.paid_by        on the workshop's cars: who paid. Saving the entry makes its money entries itself
--   transactions.made_by_service_id   (parts → car_part, work and fees → car_cost), replaced on every save and
--                               deleted with the entry. Costs filed under an entry by hand stay as they are.
--   service_items               the service checklist (Lists → Service checklist)
--   save_car_service()          the entry, its lines, its money and (tyres) the tyre sets in one go
--   add_service_stock_line()    a part from workshop stock on an entry (after the stock movement is posted)
-- The workshop's own vehicles (not for sale) keep parts and tyre sets like members' cars; their money goes through
-- the entries and costs, so a part's price there is only a note.

-- ---------------------------------------------------------------------------
-- Entries
-- ---------------------------------------------------------------------------
alter table public.car_services
  add column kind text not null default 'service' check (kind in ('service', 'inspection', 'insurance', 'tyres', 'repair')),
  add column paid_by uuid references public.accounts (id),
  -- inspection
  add column result text check (result in ('passed', 'failed')),
  add column defects text check (defects is null or char_length(defects) <= 2000),
  -- inspection and insurance
  add column valid_from date,
  add column valid_until date,
  -- insurance
  add column policy_number text check (policy_number is null or char_length(policy_number) <= 60),
  add column cover text check (cover in ('ao', 'kasko', 'ao_kasko')),
  -- repair: what was wrong and where
  add column problem text check (problem is null or char_length(problem) <= 2000),
  add column system text check (system in ('engine', 'gearbox', 'brakes', 'suspension', 'electrics', 'exhaust', 'cooling', 'body', 'other')),
  -- R7-4: what's due next (a service at a mileage and/or a date, the next tyre swap); inspection and insurance are
  -- due when they stop being valid. The newest entry of a kind is the car's reminder for it.
  add column next_due_on date,
  add column next_due_km integer check (next_due_km >= 0);

-- an entry says what it was through its kind, fields and lines; a type or description is no longer required
alter table public.car_services drop constraint car_services_what;

-- old services: sorted by their type
update public.car_services s
set kind = case lower(t.name)
  when 'technical inspection' then 'inspection'
  when 'tyres' then 'tyres'
  when 'repair' then 'repair'
  when 'brakes' then 'repair'
  else 'service'
end
from public.service_types t
where t.id = s.service_type_id;
update public.car_services s set system = 'brakes'
from public.service_types t where t.id = s.service_type_id and lower(t.name) = 'brakes';
-- those types are kinds now; the rest (small service, big service, timing belt …) stay as a service's type
update public.car_services s set service_type_id = null
from public.service_types t
where t.id = s.service_type_id and lower(t.name) in ('technical inspection', 'tyres', 'repair', 'brakes');
delete from public.service_types t
where lower(t.name) in ('technical inspection', 'tyres', 'repair', 'brakes')
  and not exists (select 1 from public.car_services s where s.service_type_id = t.id);

-- ---------------------------------------------------------------------------
-- Lines
-- ---------------------------------------------------------------------------
create table public.car_service_lines (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.car_services (id) on delete cascade,
  kind text not null check (kind in ('item', 'work', 'fee')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- brand, spec, part number: "5W-30 Castrol", "Mann W712"
  detail text check (detail is null or char_length(detail) <= 200),
  qty numeric(12, 3) check (qty > 0),
  unit text check (unit is null or char_length(unit) <= 20),
  -- items: bought, from workshop stock, or something we had
  source text check (source in ('bought', 'stock', 'had')),
  price_cents bigint check (price_cents >= 0),
  stock_movement_id uuid unique references public.stock_movements (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint car_service_lines_source check ((kind = 'item') = (source is not null)),
  constraint car_service_lines_stock check ((source = 'stock') = (stock_movement_id is not null))
);
create index car_service_lines_service_idx on public.car_service_lines (service_id);

create trigger car_service_lines_audit before insert or update on public.car_service_lines
  for each row execute function app.stamp_audit();

-- the work price typed on old services becomes a work line
insert into public.car_service_lines (service_id, kind, name, price_cents, created_by)
select s.id, 'work', case when s.garage is not null then 'Work (' || left(s.garage, 100) || ')' else 'Work' end, s.labor_cents, s.created_by
from public.car_services s
where s.labor_cents is not null;
update public.car_services set labor_cents = null where labor_cents is not null;

-- ---------------------------------------------------------------------------
-- Money made by an entry (the workshop's cars)
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column made_by_service_id uuid references public.car_services (id) on delete cascade;
create index transactions_made_by_service_idx on public.transactions (made_by_service_id) where made_by_service_id is not null;

insert into public.expense_categories (name, sort_order)
select 'Service & repairs', 25
where not exists (select 1 from public.expense_categories where lower(name) = 'service & repairs');

-- ---------------------------------------------------------------------------
-- The service checklist
-- ---------------------------------------------------------------------------
create table public.service_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  -- what it's counted in, e.g. L for oil
  unit text check (unit is null or char_length(unit) <= 20),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
create unique index service_items_name_key on public.service_items (lower(name));

create trigger service_items_audit before insert or update on public.service_items
  for each row execute function app.stamp_audit();

insert into public.service_items (name, unit, sort_order) values
  ('Engine oil', 'L', 10),
  ('Oil filter', null, 20),
  ('Air filter', null, 30),
  ('Cabin filter', null, 40),
  ('Fuel filter', null, 50),
  ('Spark plugs', null, 60),
  ('Glow plugs', null, 70),
  ('Brake fluid', 'L', 80),
  ('Coolant', 'L', 90),
  ('Gearbox oil', 'L', 100),
  ('Timing belt kit', null, 110),
  ('Water pump', null, 120),
  ('Auxiliary belt', null, 130),
  ('Brake pads front', null, 140),
  ('Brake pads rear', null, 150),
  ('Brake discs front', null, 160),
  ('Brake discs rear', null, 170),
  ('Wiper blades', null, 180),
  ('Battery', null, 190);

-- ---------------------------------------------------------------------------
-- Parts and tyre sets also on the workshop's own vehicles
-- ---------------------------------------------------------------------------
create or replace function app.car_parts_rules() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.car_id is distinct from old.car_id then
    raise exception 'A part stays on its car' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.cars c
    where c.id = new.car_id and (c.owner_kind = 'member' or (c.owner_kind = 'workshop' and not c.for_sale))
  ) then
    raise exception 'Parts are kept on our own cars and vehicles (on cars for sale they are costs, on customers'' cars job lines)'
      using errcode = '23514';
  end if;
  if new.service_id is not null and not exists (select 1 from public.car_services s where s.id = new.service_id and s.car_id = new.car_id) then
    raise exception 'The service belongs to another car' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Saving an entry
--   p_entry  { kind, performed_on, mileage_km, service_type_id, description, garage, notes, result, defects,
--              valid_from, valid_until, policy_number, cover, problem, system }
--   p_lines  [{ id?, kind, name, detail, qty, unit, source, price_cents }] (parts from stock are added separately)
--   p_tyres  { on_id, off_id, off_state, stored_at, tread_mm, new_set: { name, brand_id, details } } (new entries)
-- ---------------------------------------------------------------------------
create function public.save_car_service(
  p_id uuid,
  p_car_id uuid,
  p_entry jsonb,
  p_lines jsonb default '[]'::jsonb,
  p_paid_by uuid default null,
  p_tyres jsonb default null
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
begin
  if not (select app.is_member()) then
    raise exception 'Not allowed' using errcode = '42501';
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

  -- lines: the ones sent are kept (by id) or added; the rest go. Parts from stock are left alone.
  delete from public.car_service_lines l
  where l.service_id = v_id and l.source is distinct from 'stock'
    and not exists (select 1 from jsonb_array_elements(p_lines) x where x ->> 'id' = l.id::text);
  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_order := v_order + 1;
    continue when v_line ->> 'source' = 'stock';
    v_line_id := null;
    if v_line ->> 'id' is not null then
      update public.car_service_lines
      set kind = v_line ->> 'kind', name = btrim(v_line ->> 'name'), detail = nullif(btrim(coalesce(v_line ->> 'detail', '')), ''),
          qty = (v_line ->> 'qty')::numeric, unit = nullif(btrim(coalesce(v_line ->> 'unit', '')), ''),
          source = v_line ->> 'source', price_cents = (v_line ->> 'price_cents')::bigint, sort_order = v_order
      where id = (v_line ->> 'id')::uuid and service_id = v_id and stock_movement_id is null
      returning id into v_line_id;
    end if;
    if v_line_id is null then
      insert into public.car_service_lines (service_id, kind, name, detail, qty, unit, source, price_cents, sort_order)
      values (v_id, v_line ->> 'kind', btrim(v_line ->> 'name'), nullif(btrim(coalesce(v_line ->> 'detail', '')), ''),
              (v_line ->> 'qty')::numeric, nullif(btrim(coalesce(v_line ->> 'unit', '')), ''), v_line ->> 'source',
              (v_line ->> 'price_cents')::bigint, v_order);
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
  return v_id;
end;
$$;
revoke all on function public.save_car_service(uuid, uuid, jsonb, jsonb, uuid, jsonb) from public, anon;
grant execute on function public.save_car_service(uuid, uuid, jsonb, jsonb, uuid, jsonb) to authenticated;

-- a part from workshop stock on an entry: the movement (already posted for the car) goes under the entry with a line
create function public.add_service_stock_line(p_service_id uuid, p_movement_id uuid, p_name text, p_detail text default null)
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
  select u.name into v_unit from public.items i join public.units u on u.id = i.unit_id where i.id = v_movement.item_id;
  update public.stock_movements set service_id = p_service_id where id = p_movement_id;
  insert into public.car_service_lines (service_id, kind, name, detail, qty, unit, source, price_cents, stock_movement_id,
                                        sort_order)
  values (p_service_id, 'item', btrim(p_name), nullif(btrim(coalesce(p_detail, '')), ''), -v_movement.qty_delta, v_unit, 'stock',
          -v_movement.value_delta_cents, p_movement_id,
          coalesce((select max(sort_order) + 1 from public.car_service_lines where service_id = p_service_id), 1))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.add_service_stock_line(uuid, uuid, text, text) from public, anon;
grant execute on function public.add_service_stock_line(uuid, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges + RLS
-- ---------------------------------------------------------------------------
create function app.service_visible(p_service_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.car_services s where s.id = p_service_id and app.car_visible(s.car_id));
$$;
revoke all on function app.service_visible(uuid) from public;
grant execute on function app.service_visible(uuid) to authenticated, service_role;

alter table public.car_service_lines enable row level security;
alter table public.service_items enable row level security;
revoke all on public.car_service_lines, public.service_items from anon, authenticated;
grant all on public.car_service_lines, public.service_items to service_role;
-- lines are written by the functions above; a part from stock can be taken out of its entry
grant select, delete on public.car_service_lines to authenticated;
grant select, insert, update, delete on public.service_items to authenticated;

create policy "members read entry lines" on public.car_service_lines
  for select to authenticated using ((select app.is_member()) and app.service_visible(service_id));
create policy "members take stock out of an entry" on public.car_service_lines
  for delete to authenticated
  using ((select app.is_member()) and source = 'stock' and app.service_visible(service_id)
         and app.car_open((select s.car_id from public.car_services s where s.id = service_id)));

create policy "members read the checklist" on public.service_items
  for select to authenticated using ((select app.is_member()));
create policy "members add to the checklist" on public.service_items
  for insert to authenticated with check ((select app.is_member()));
create policy "admins edit the checklist" on public.service_items
  for update to authenticated using ((select app.is_admin())) with check ((select app.is_admin()));
create policy "admins delete from the checklist" on public.service_items
  for delete to authenticated using ((select app.is_admin()));

-- an entry of a settled car stays as it is (its money is part of the settlement)
create function app.car_services_settled() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.cars c where c.id = old.car_id and c.settled_at is not null) then
    raise exception 'This car is settled; its entries can''t be changed anymore' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger car_services_settled before update or delete on public.car_services
  for each row execute function app.car_services_settled();
