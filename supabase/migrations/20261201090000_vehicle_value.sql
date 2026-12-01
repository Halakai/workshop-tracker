-- R7-1 (docs/PLAN.md §14): what the vehicles in Ours cost and what they're worth.
--   bought_for_cents  a price paid outside the app: members' cars (always the owner's money) and the workshop's own
--                     vehicles bought "not through the app". Only a record: no money moves. A workshop vehicle has
--                     either this or a purchase money entry, never both.
--   worth_cents       what the vehicle is worth now (an estimate), worth_on the day it was set.
-- Customers' cars and cars for sale have neither.

alter table public.cars
  add column bought_for_cents bigint check (bought_for_cents >= 0),
  add column worth_cents bigint check (worth_cents >= 0),
  add column worth_on date;

create function app.cars_value_rules() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_kind = 'customer' or (new.owner_kind = 'workshop' and new.for_sale) then
    new.bought_for_cents := null;
    new.worth_cents := null;
  end if;
  -- the day of the estimate: what was sent with it, else today
  if new.worth_cents is null then
    new.worth_on := null;
  elsif tg_op = 'INSERT' then
    new.worth_on := coalesce(new.worth_on, current_date);
  elsif new.worth_cents is distinct from old.worth_cents and new.worth_on is not distinct from old.worth_on then
    new.worth_on := current_date;
  end if;
  if new.bought_for_cents is not null and tg_op = 'UPDATE'
     and exists (select 1 from public.transactions t where t.car_id = new.id and t.category = 'car_purchase') then
    raise exception 'This vehicle''s purchase was paid through the app; remove that money entry first' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- after cars_owner_rules (triggers run by name), so for_sale is already settled
create trigger cars_value_rules before insert or update on public.cars
  for each row execute function app.cars_value_rules();

-- a purchase paid through the app replaces a price typed in as "not through the app"
create function app.purchase_replaces_bought_for() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cars set bought_for_cents = null where id = new.car_id and bought_for_cents is not null;
  return null;
end;
$$;

create trigger transactions_purchase_replaces_bought_for after insert on public.transactions
  for each row when (new.category = 'car_purchase' and new.car_id is not null)
  execute function app.purchase_replaces_bought_for();
