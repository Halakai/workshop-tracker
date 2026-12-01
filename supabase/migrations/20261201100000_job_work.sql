-- R7-2 (docs/PLAN.md §14): work items in jobs, ticks, parts that belong to a work item.
--   job_lines kind 'work'  the work we do, each with its price: fixed (qty × line total) or hourly
--                          (qty = hours, unit 'h', hourly_rate_cents, the line total = hours × rate)
--   work_types             the work we've done before, remembered by name (type-ahead; admins rename, merge, delete)
--   done_at / done_by      the tick: a work line is done, a part (stock or bought) is fitted. Other lines have none.
--   work_line_id           the work a part belongs to: ticking the work ticks its parts, and a work whose parts are
--                          all ticked is done
--   Job status follows the ticks: when every work line and part is ticked an open job is done; when something isn't
--   any more, a done job is open again. Paid jobs are left alone. Setting a job to done by hand ticks everything.
-- The single labor price goes: each job's labor price becomes a work line, so totals and invoices stay the same.

-- ---------------------------------------------------------------------------
-- The work list
-- ---------------------------------------------------------------------------
create table public.work_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200 and name = btrim(name)),
  -- what kind of work it is (the same kinds as a car's entries); the last one used
  kind text check (kind in ('service', 'inspection', 'insurance', 'tyres', 'repair')),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
create unique index work_types_name_key on public.work_types (lower(name));

create trigger work_types_audit before insert or update on public.work_types
  for each row execute function app.stamp_audit();

alter table public.work_types enable row level security;
revoke all on public.work_types from anon, authenticated;
grant all on public.work_types to service_role;
grant select, delete on public.work_types to authenticated;
grant update (kind) on public.work_types to authenticated;

create policy "members read work types" on public.work_types
  for select to authenticated using ((select app.is_member()));
-- the kind is remembered from the lines; members may change it
create policy "members change the kind of work" on public.work_types
  for update to authenticated using ((select app.is_member())) with check ((select app.is_member()));
-- lines keep their text; they only lose the link
create policy "admins delete work types" on public.work_types
  for delete to authenticated using ((select app.is_admin()));

-- ---------------------------------------------------------------------------
-- Work lines and ticks
-- ---------------------------------------------------------------------------
alter table public.job_lines
  drop constraint job_lines_kind_check,
  add constraint job_lines_kind_check check (kind in ('stock', 'bought', 'other', 'work')),
  add column work_type_id uuid references public.work_types (id) on delete set null,
  add column work_kind text check (work_kind in ('service', 'inspection', 'insurance', 'tyres', 'repair')),
  add column hourly_rate_cents bigint check (hourly_rate_cents >= 0),
  add column work_line_id uuid references public.job_lines (id) on delete set null,
  add column done_at timestamptz,
  add column done_by uuid references public.profiles (id),
  add constraint job_lines_work_only check (kind = 'work' or (work_type_id is null and work_kind is null and hourly_rate_cents is null)),
  add constraint job_lines_parts_of_work check (work_line_id is null or kind in ('stock', 'bought')),
  add constraint job_lines_ticks check (done_at is null or kind <> 'other');
create index job_lines_work_line_idx on public.job_lines (work_line_id) where work_line_id is not null;

-- ---------------------------------------------------------------------------
-- What there was: the labor price becomes a work line; on done and paid jobs everything is ticked
-- (before the triggers below, so old texts don't fill the work list and statuses stay as they are)
-- ---------------------------------------------------------------------------
insert into public.job_lines (job_id, kind, description, qty, sale_price_cents, sort_order, done_at, created_by)
select j.id, 'work',
       -- the first line of the job's text (or all of it when the first line is empty)
       left(coalesce(nullif(btrim(split_part(j.description, E'\n', 1)), ''), btrim(j.description)), 200),
       1, j.labor_price_cents, -1,
       case when j.status in ('done', 'paid') then coalesce(j.done_on::timestamptz, j.updated_at) end,
       j.created_by
from public.jobs j
where j.labor_price_cents > 0;

update public.jobs set labor_price_cents = 0 where labor_price_cents > 0;

update public.job_lines l
set done_at = coalesce(j.done_on::timestamptz, j.updated_at)
from public.jobs j
where j.id = l.job_id and j.status in ('done', 'paid') and l.kind in ('stock', 'bought') and l.done_at is null;

-- ---------------------------------------------------------------------------
-- Rules on a line: the work list, hourly prices, a part's work, ticks that follow
-- ---------------------------------------------------------------------------
create function app.job_lines_work_rules() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_work public.job_lines%rowtype;
  v_type uuid;
begin
  if new.kind = 'work' then
    -- remembered by name (when added or renamed; a merge on the list moves lines on its own); the kind used last
    -- time is the work's kind
    new.description := btrim(new.description);
    -- (not when a deleted entry sets work_type_id to null: deleting it from the list must stick)
    if tg_op = 'INSERT' or new.description is distinct from old.description then
      insert into public.work_types (name, kind) values (left(new.description, 200), new.work_kind)
      on conflict (lower(name)) do update set kind = coalesce(excluded.kind, public.work_types.kind)
      returning id into v_type;
      new.work_type_id := v_type;
    elsif new.work_kind is distinct from old.work_kind and new.work_kind is not null then
      update public.work_types set kind = new.work_kind where id = new.work_type_id;
    end if;
    if new.hourly_rate_cents is not null then
      new.unit := 'h';
      new.sale_price_cents := round(new.qty * new.hourly_rate_cents)::bigint;
    elsif new.unit = 'h' then
      new.unit := null;
    end if;
  end if;

  if new.work_line_id is not null and (tg_op = 'INSERT' or new.work_line_id is distinct from old.work_line_id) then
    select * into v_work from public.job_lines where id = new.work_line_id;
    if not found or v_work.job_id <> new.job_id or v_work.kind <> 'work' then
      raise exception 'A part can only belong to a work item of the same job' using errcode = '23514';
    end if;
    -- a part of work that is done is fitted
    if v_work.done_at is not null and new.done_at is null then
      new.done_at := v_work.done_at;
      new.done_by := v_work.done_by;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function app.job_lines_work_rules() from public;

-- after job_lines_audit (triggers run by name)
create trigger job_lines_work_rules before insert or update on public.job_lines
  for each row execute function app.job_lines_work_rules();

-- the job's status follows the ticks
create function app.job_status_from_ticks(p_job_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.jobs%rowtype;
  v_total integer;
  v_open integer;
begin
  select * into v_job from public.jobs where id = p_job_id;
  if not found or v_job.settled_at is not null or v_job.status = 'paid' then
    return;
  end if;
  select count(*) filter (where kind <> 'other'), count(*) filter (where kind <> 'other' and done_at is null)
  into v_total, v_open
  from public.job_lines where job_id = p_job_id;
  if v_total > 0 and v_open = 0 and v_job.status = 'open' then
    update public.jobs set status = 'done', done_on = coalesce(done_on, current_date) where id = p_job_id;
  elsif v_open > 0 and v_job.status = 'done' then
    update public.jobs set status = 'open', done_on = null where id = p_job_id;
  end if;
end;
$$;
revoke all on function app.job_status_from_ticks(uuid) from public;

create function app.job_lines_status() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.job_status_from_ticks(case when tg_op = 'DELETE' then old.job_id else new.job_id end);
  return null;
end;
$$;
revoke all on function app.job_lines_status() from public;

create trigger job_lines_status after insert or delete or update of done_at on public.job_lines
  for each row execute function app.job_lines_status();

-- a part leaving its work (deleted, or put under another work) can leave only fitted parts: the work is done then
create function app.job_work_follows_parts() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.work_line_id is null or (tg_op = 'UPDATE' and new.work_line_id is not distinct from old.work_line_id) then
    return null;
  end if;
  update public.job_lines w
  set done_at = now(), done_by = auth.uid()
  where w.id = old.work_line_id and w.done_at is null
    and exists (select 1 from public.job_lines p where p.work_line_id = w.id)
    and not exists (select 1 from public.job_lines p where p.work_line_id = w.id and p.done_at is null);
  return null;
end;
$$;
revoke all on function app.job_work_follows_parts() from public;

-- after job_lines_status (triggers run by name): ticking the work then moves the job on again
create trigger job_lines_work_follows_parts after delete or update of work_line_id on public.job_lines
  for each row execute function app.job_work_follows_parts();

-- setting a job to done by hand ticks what isn't ticked yet
create function app.jobs_done_ticks() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_lines
  set done_at = now(), done_by = auth.uid()
  where job_id = new.id and kind <> 'other' and done_at is null;
  return null;
end;
$$;
revoke all on function app.jobs_done_ticks() from public;

create trigger jobs_done_ticks after update of status on public.jobs
  for each row when (new.status = 'done' and old.status = 'open')
  execute function app.jobs_done_ticks();

-- ---------------------------------------------------------------------------
-- Ticking: a work ticks its parts; a part's work is done when all its parts are
-- ---------------------------------------------------------------------------
create function public.set_job_line_done(p_line_id uuid, p_done boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line public.job_lines%rowtype;
  v_at timestamptz := case when p_done then now() end;
  v_by uuid := case when p_done then auth.uid() end;
begin
  if not (select app.is_member()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_line from public.job_lines where id = p_line_id;
  if not found then
    raise exception 'Line not found';
  end if;
  if not app.job_open(v_line.job_id) then
    raise exception 'This job is settled; it can''t be changed anymore';
  end if;
  if v_line.kind = 'other' then
    raise exception 'Only work and parts are ticked' using errcode = '23514';
  end if;

  if v_line.kind = 'work' then
    -- one statement, so the job's status sees the work and its parts together
    update public.job_lines
    set done_at = case when p_done then coalesce(done_at, v_at) end, done_by = case when p_done then coalesce(done_by, v_by) end
    where id = p_line_id or work_line_id = p_line_id;
    return;
  end if;

  update public.job_lines
  set done_at = case when p_done then coalesce(done_at, v_at) end, done_by = case when p_done then coalesce(done_by, v_by) end
  where id = p_line_id;
  if v_line.work_line_id is not null then
    update public.job_lines w
    set done_at = case
          when not exists (select 1 from public.job_lines p where p.work_line_id = w.id and p.done_at is null) then coalesce(w.done_at, now())
        end,
        done_by = case
          when not exists (select 1 from public.job_lines p where p.work_line_id = w.id and p.done_at is null) then coalesce(w.done_by, auth.uid())
        end
    where w.id = v_line.work_line_id;
  end if;
end;
$$;
revoke all on function public.set_job_line_done(uuid, boolean) from public, anon;
grant execute on function public.set_job_line_done(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Rename or merge a work (admins): renaming to a name already on the list merges the two
-- ---------------------------------------------------------------------------
create function public.rename_work_type(p_id uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new text := btrim(coalesce(p_name, ''));
  v_other uuid;
begin
  if not (select app.is_admin()) then
    raise exception 'Only an admin can rename work' using errcode = '42501';
  end if;
  if char_length(v_new) not between 1 and 200 then
    raise exception 'Give the work a name';
  end if;
  select id into v_other from public.work_types where lower(name) = lower(v_new) and id <> p_id;
  if v_other is not null then
    update public.job_lines set work_type_id = v_other where work_type_id = p_id;
    delete from public.work_types where id = p_id;
  else
    update public.work_types set name = v_new where id = p_id;
  end if;
end;
$$;
revoke all on function public.rename_work_type(uuid, text) from public, anon;
grant execute on function public.rename_work_type(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Writing lines: work lines directly (like other lines); a part's work can be chosen; ticks only by the function
-- ---------------------------------------------------------------------------
grant insert (work_kind, hourly_rate_cents, work_line_id) on public.job_lines to authenticated;
grant update (work_kind, hourly_rate_cents, work_line_id) on public.job_lines to authenticated;

drop policy "members add other lines" on public.job_lines;
drop policy "members delete other lines" on public.job_lines;
create policy "members add other and work lines" on public.job_lines
  for insert to authenticated with check ((select app.is_member()) and kind in ('other', 'work') and app.job_open(job_id));
create policy "members delete other and work lines" on public.job_lines
  for delete to authenticated using ((select app.is_member()) and kind in ('other', 'work') and app.job_open(job_id));

-- ---------------------------------------------------------------------------
-- The hourly rate a new work starts with
-- ---------------------------------------------------------------------------
alter table public.settings add column hourly_rate_cents bigint check (hourly_rate_cents >= 0);
grant update (hourly_rate_cents) on public.settings to authenticated;

-- ---------------------------------------------------------------------------
-- The customer's key page shows the ticks
-- ---------------------------------------------------------------------------
create or replace function app.key_job_view(p_job_id uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', 'job',
    'job_id', j.id,
    'workshop', (
      select jsonb_build_object('name', s.workshop_name, 'address', s.address, 'phone', s.phone, 'email', s.email,
                                'logo', s.logo_data_url)
      from public.settings s
    ),
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object('name', c.name, 'phone', c.phone, 'call', c.call, 'whatsapp', c.whatsapp,
                                          'viber', c.viber) order by c.sort_order, c.created_at)
      from public.website_contacts c
    ), '[]'::jsonb),
    'job', jsonb_build_object(
      'ref', j.ref,
      'description', j.description,
      'status', j.status,
      'received_on', j.created_at::date,
      'done_on', j.done_on,
      'car_make', j.car_make,
      'car_model', j.car_model,
      'car_plate', j.car_plate,
      'labor_cents', j.labor_price_cents,
      'invoice_number', j.invoice_number,
      'invoice_date', j.invoice_date,
      'has_invoice', exists (
        select 1 from public.attachments a where a.entity_type = 'job' and a.entity_id = j.id and a.kind = 'invoice'
      ),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object('description', l.description, 'qty', l.qty, 'unit', l.unit,
                                            'price_cents', l.sale_price_cents, 'kind', l.kind,
                                            'done', l.done_at is not null)
                         order by (l.kind <> 'work'), l.sort_order, l.created_at, l.id)
        from public.job_lines l
        where l.job_id = j.id
      ), '[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(jsonb_build_object('date', t.occurred_on, 'amount_cents', t.amount_cents)
                         order by t.occurred_on, t.created_at)
        from public.transactions t
        where t.job_id = j.id and t.category = 'job_payment'
      ), '[]'::jsonb)
    ),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'favorite', a.is_cover) order by a.created_at, a.id)
      from public.attachments a
      where a.entity_type = 'job' and a.entity_id = j.id and a.kind = 'photo' and a.on_website
    ), '[]'::jsonb)
  )
  from public.jobs j
  where j.id = p_job_id;
$$;
