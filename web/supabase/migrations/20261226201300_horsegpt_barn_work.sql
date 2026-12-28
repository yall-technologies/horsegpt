-- Work at a barn: reporting a chore, moving and receiving stock, finishing repairs and field jobs, bookings, boarder requests and charges, moving horses,
-- linking ranches and splitting one.
-- Undo: supabase/undo/UNDO_20261226201300_horsegpt_barn_work.sql

-- Start or finish a chore. Finishing also ticks it on the calendar, gives a kid their points and puts a boarder's charge on the list to bill.
create or replace function horsegpt.chore_report(p_event uuid, p_occurs_at timestamptz, p_state text default 'done', p_count integer default null, p_photo text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; d horsegpt.chore_details%rowtype; v_id uuid; v_photo text := nullif(btrim(coalesce(p_photo, '')), '');
begin
  if p_state not in ('doing', 'done') then raise exception 'HG_STATE: started or done' using errcode = '22023'; end if;
  select * into e from horsegpt.calendar_events c where c.id = p_event;
  if e.id is null or e.barn_id is null or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such chore' using errcode = '42501';
  end if;
  select * into d from horsegpt.chore_details x where x.event_id = p_event;
  if v_photo is not null and v_photo not like 'barn/' || e.barn_id::text || '/%' then raise exception 'HG_PHOTO: add the photo again' using errcode = '22023'; end if;
  if p_state = 'done' and d.needs_photo and v_photo is null then raise exception 'HG_PHOTO: this chore needs a photo when it is done' using errcode = '22023'; end if;
  if p_state = 'done' then perform horsegpt.calendar_complete(p_event, p_occurs_at, 'done', null, p_note);
  elsif not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, p_occurs_at, p_occurs_at + interval '1 second') o where o.occurs_at = p_occurs_at) then
    raise exception 'HG_NO_SUCH_DATE: this chore does not fall on that date' using errcode = '22023';
  end if;
  insert into horsegpt.chore_reports (barn_id, event_id, occurs_at, user_id, state, count_done, photo_path, note, points, created_by)
  values (e.barn_id, p_event, p_occurs_at, v_me, p_state, p_count, v_photo, nullif(left(btrim(coalesce(p_note, '')), 500), ''), 
    -- The points go once for each time the chore comes up, to whoever finished it first.
    case when p_state = 'done' and d.for_kids and not exists (select 1 from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at and r.user_id <> v_me and r.points > 0) then d.points else 0 end, v_me)
  on conflict (event_id, occurs_at, user_id) do update set state = excluded.state, count_done = coalesce(excluded.count_done, chore_reports.count_done),
    photo_path = coalesce(excluded.photo_path, chore_reports.photo_path), note = coalesce(excluded.note, chore_reports.note), points = excluded.points
  returning id into v_id;
  if p_state = 'done' and d.client_user_id is not null and coalesce(d.charge_cents, 0) > 0
     and not exists (select 1 from horsegpt.barn_charges c where c.from_id = p_event and c.on_date = p_occurs_at::date) then
    insert into horsegpt.barn_charges (barn_id, client_user_id, animal_id, description, cents, on_date, from_kind, from_id, created_by)
    values (e.barn_id, d.client_user_id, d.animal_id, left(e.title, 200), d.charge_cents, p_occurs_at::date, 'chore', p_event, v_me);
  end if;
  return v_id;
end $$;
-- Put a finished chore back: its points and an unbilled charge go with it.
create or replace function horsegpt.chore_reopen(p_event uuid, p_occurs_at timestamptz) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.calendar_complete(p_event, p_occurs_at, 'reopen');
  delete from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at;
  delete from horsegpt.barn_charges c where c.from_id = p_event and c.on_date = p_occurs_at::date and c.invoice_id is null;
end $$;

-- Add to, take from, or move stock. The note on every change is written by the stock table itself.
create or replace function horsegpt.stock_change(p_item uuid, p_amount numeric, p_why text, p_note text default null, p_to_site uuid default null, p_cents bigint default null, p_from text default null) returns numeric
language plpgsql set search_path to '' as $$
declare i horsegpt.inventory_items%rowtype; v_to uuid; v_left numeric;
begin
  select * into i from horsegpt.inventory_items x where x.id = p_item for update;
  if i.id is null then raise exception 'HG_NOT_ALLOWED: you need edit access to this stock' using errcode = '42501'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'HG_AMOUNT: type how much' using errcode = '22023'; end if;
  if p_why not in ('bought', 'used', 'moved', 'harvest', 'sold', 'lost') then raise exception 'HG_WHY: say what happened' using errcode = '22023'; end if;
  if p_why in ('used', 'moved', 'sold', 'lost') and p_amount > i.on_hand then raise exception 'HG_NOT_ENOUGH: there isn''t that much here' using errcode = '22023'; end if;
  perform set_config('horsegpt.stock_why', p_why, true), set_config('horsegpt.stock_note', coalesce(p_note, ''), true);
  if p_why = 'moved' then
    if p_to_site is null or p_to_site is not distinct from i.site_id then raise exception 'HG_SITE: pick another location' using errcode = '22023'; end if;
    select x.id into v_to from horsegpt.inventory_items x where x.barn_id = i.barn_id and x.site_id = p_to_site and x.kind = i.kind and lower(x.name) = lower(i.name) and x.unit is not distinct from i.unit limit 1;
    if v_to is null then
      insert into horsegpt.inventory_items (created_by, barn_id, kind, name, unit, on_hand, use_per_day, reorder_days, site_id, reorder_at, photo_path, scoop_ounces, last_price_cents, sell_cents, business)
      values ((select auth.uid()), i.barn_id, i.kind, i.name, i.unit, p_amount, null, i.reorder_days, p_to_site, null, i.photo_path, i.scoop_ounces, i.last_price_cents, i.sell_cents, i.business);
    else
      update horsegpt.inventory_items set on_hand = on_hand + p_amount where id = v_to;
    end if;
  end if;
  update horsegpt.inventory_items set on_hand = case when p_why in ('bought', 'harvest') then on_hand + p_amount else on_hand - p_amount end,
    last_bought_on = case when p_why = 'bought' then current_date else last_bought_on end,
    last_bought_from = case when p_why = 'bought' then coalesce(nullif(left(btrim(coalesce(p_from, '')), 120), ''), last_bought_from) else last_bought_from end,
    last_price_cents = case when p_why = 'bought' then coalesce(p_cents, last_price_cents) else last_price_cents end
  where id = p_item returning on_hand into v_left;
  if not found then raise exception 'HG_NOT_ALLOWED: you need edit access to this stock' using errcode = '42501'; end if;
  perform set_config('horsegpt.stock_why', '', true), set_config('horsegpt.stock_note', '', true);
  return v_left;
end $$;
-- An order arrives: each line goes into stock once.
create or replace function horsegpt.stock_order_receive(p_order uuid) returns integer
language plpgsql set search_path to '' as $$
declare o horsegpt.stock_orders%rowtype; l record; n integer := 0; v_item uuid;
begin
  select * into o from horsegpt.stock_orders x where x.id = p_order for update;
  if o.id is null then raise exception 'HG_NOT_ALLOWED: you need edit access at this barn' using errcode = '42501'; end if;
  if o.state = 'received' then raise exception 'HG_DONE: this order is already in stock' using errcode = '22023'; end if;
  for l in select * from horsegpt.stock_order_lines x where x.order_id = p_order loop
    v_item := l.item_id;
    if v_item is null then
      insert into horsegpt.inventory_items (created_by, barn_id, kind, name, unit, on_hand) values ((select auth.uid()), o.barn_id, 'other', l.name, l.unit, 0) returning id into v_item;
    end if;
    perform horsegpt.stock_change(v_item, coalesce(l.got, l.amount), 'bought', 'Order received', null, l.cost_cents, o.supplier);
    update horsegpt.stock_order_lines set got = coalesce(got, amount), item_id = v_item where id = l.id;
    n := n + 1;
  end loop;
  update horsegpt.stock_orders set state = 'received', received_on = current_date where id = p_order;
  return n;
end $$;

create or replace function horsegpt.next_day(p_from date, p_every text, p_days integer) returns date
language sql immutable set search_path to '' as $$
  select (case p_every when 'daily' then p_from + 1 when 'weekly' then p_from + 7 when 'monthly' then p_from + interval '1 month' when 'quarterly' then p_from + interval '3 months'
    when 'yearly' then p_from + interval '1 year' when 'days' then p_from + coalesce(p_days, 1) end)::date;
$$;
-- Finish a repair. One that repeats comes back with its next date.
create or replace function horsegpt.barn_repair_done(p_repair uuid, p_on date, p_cents bigint default null) returns date
language plpgsql set search_path to '' as $$
declare r horsegpt.barn_repairs%rowtype; v_next date;
begin
  select * into r from horsegpt.barn_repairs x where x.id = p_repair for update;
  if r.id is null then raise exception 'HG_NOT_FOUND: no such repair' using errcode = '42501'; end if;
  if r.state = 'done' then raise exception 'HG_DONE: this is already done' using errcode = '22023'; end if;
  update horsegpt.barn_repairs set state = 'done', done_at = now(), done_by = (select auth.uid()), cost_cents = coalesce(p_cents, cost_cents) where id = p_repair;
  if r.equipment_id is not null then update horsegpt.equipment set state = 'here' where id = r.equipment_id and state = 'repair'; end if;
  if r.repeat_every = 'none' then return null; end if;
  v_next := horsegpt.next_day(greatest(p_on, coalesce(r.due_on, p_on)), r.repeat_every, r.repeat_days);
  insert into horsegpt.barn_repairs (barn_id, place_id, equipment_id, title, details, priority, user_id, outside_pro, due_on, repeat_every, repeat_days, from_repair, created_by)
  values (r.barn_id, r.place_id, r.equipment_id, r.title, r.details, r.priority, r.user_id, r.outside_pro, v_next, r.repeat_every, r.repeat_days, r.id, (select auth.uid()));
  return v_next;
end $$;
-- Finish a field job. Bales go into stock.
create or replace function horsegpt.field_job_done(p_job uuid, p_bales numeric default null, p_item uuid default null) returns void
language plpgsql set search_path to '' as $$
declare j horsegpt.field_jobs%rowtype;
begin
  select * into j from horsegpt.field_jobs x where x.id = p_job for update;
  if j.id is null then raise exception 'HG_NOT_ALLOWED: you need edit access at this barn' using errcode = '42501'; end if;
  if j.done_at is not null then raise exception 'HG_DONE: this is already done' using errcode = '22023'; end if;
  update horsegpt.field_jobs set done_at = now(), done_by = (select auth.uid()), bales = coalesce(p_bales, bales), stock_item_id = coalesce(p_item, stock_item_id) where id = p_job;
  if coalesce(p_bales, 0) > 0 and p_item is not null then perform horsegpt.stock_change(p_item, p_bales, 'harvest', 'Baled at home'); end if;
end $$;

-- Areas anybody on the barn can book, and a booking that can't overlap another.
create or replace function horsegpt.barn_bookable(p_barn uuid) returns table (id uuid, name text, kind text)
language sql stable security definer set search_path to '' as $$
  select p.id, p.name, coalesce(p.kind_key, p.kind) from horsegpt.barn_places p where p.barn_id = p_barn and p.bookable and horsegpt.barn_can(p_barn, 'any') order by p.sort, p.name;
$$;
create or replace function horsegpt.barn_bookings_on(p_barn uuid, p_from timestamptz, p_to timestamptz) returns table (id uuid, place_id uuid, starts_at timestamptz, ends_at timestamptz, note text, who text, mine boolean)
language sql stable security definer set search_path to '' as $$
  select b.id, b.place_id, b.starts_at, b.ends_at, b.note, a.first_name || ' ' || left(a.last_name, 1) || '.', b.user_id = (select auth.uid())
    from horsegpt.area_bookings b join horsegpt.accounts a on a.user_id = b.user_id
   where b.barn_id = p_barn and b.starts_at < p_to and b.ends_at > p_from and horsegpt.barn_can(p_barn, 'any') order by b.starts_at;
$$;
create or replace function horsegpt.area_book(p_place uuid, p_starts timestamptz, p_ends timestamptz, p_note text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare p horsegpt.barn_places%rowtype; v_id uuid; v_max integer := horsegpt.setting_int('barn_booking_hours_max');
begin
  perform horsegpt.barn_switch('barn_bookings');
  select * into p from horsegpt.barn_places x where x.id = p_place for update;
  if p.id is null or not p.bookable or not horsegpt.barn_can(p.barn_id, 'any') then raise exception 'HG_NOT_ALLOWED: that area can''t be booked' using errcode = '42501'; end if;
  if p_ends <= p_starts then raise exception 'HG_TIME: the end has to be after the start' using errcode = '22023'; end if;
  if p_ends < now() then raise exception 'HG_TIME: pick a time that hasn''t passed' using errcode = '22023'; end if;
  if v_max > 0 and p_ends - p_starts > make_interval(hours => v_max) then raise exception 'HG_LONG: one booking can be % hours', v_max using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.area_bookings b where b.place_id = p_place and b.starts_at < p_ends and b.ends_at > p_starts) then
    raise exception 'HG_TAKEN: somebody already has it then. Pick another time' using errcode = '22023';
  end if;
  insert into horsegpt.area_bookings (barn_id, place_id, starts_at, ends_at, note) values (p.barn_id, p_place, p_starts, p_ends, nullif(left(btrim(coalesce(p_note, '')), 200), '')) returning id into v_id;
  return v_id;
end $$;

-- A boarder asks; the barn answers. A yes puts a chore on the calendar, and a price goes on the list to bill when the chore is done.
create or replace function horsegpt.boarder_ask(p_barn uuid, p_kind text, p_animal uuid default null, p_on date default null, p_details text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; m record;
begin
  perform horsegpt.barn_switch('barn_requests');
  if not horsegpt.barn_can(p_barn, 'any') then raise exception 'HG_NOT_ALLOWED: only people at this barn can ask' using errcode = '42501'; end if;
  if p_animal is not null and not (horsegpt.barn_can(p_barn, 'team') or horsegpt.barn_horse_mine(p_barn, p_animal)) then raise exception 'HG_NOT_ALLOWED: pick one of your own horses' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('barn-ask:' || p_barn::text || ':' || v_me::text, 0));
  if (select count(*) from horsegpt.boarder_requests r where r.barn_id = p_barn and r.client_user_id = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('barn_asks_a_day') then
    raise exception 'HG_ENOUGH: that is a lot of requests for one day. Send the rest tomorrow, or talk to the barn' using errcode = '22023';
  end if;
  insert into horsegpt.boarder_requests (barn_id, client_user_id, animal_id, kind_key, wanted_on, details, created_by)
  values (p_barn, v_me, p_animal, p_kind, p_on, nullif(left(btrim(coalesce(p_details, '')), 1000), ''), v_me) returning id into v_id;
  for m in select p.owner_id as who from horsegpt.profiles p where p.id = p_barn
           union select b.user_id from horsegpt.barn_members b where b.barn_id = p_barn and b.role = 'manager' and b.accepted_at is not null and b.removed_at is null loop
    perform horsegpt.notify(m.who, 'care', 'boarder_ask', 'A boarder asked for something', null, '/barn/requests?barn=' || p_barn, v_me, 'barn', p_barn);
  end loop;
  return v_id;
end $$;
create or replace function horsegpt.boarder_answer(p_request uuid, p_do text, p_tz text default 'UTC', p_cents bigint default null, p_answer text default null, p_assignee uuid default null) returns text
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.boarder_requests%rowtype; v_event uuid; v_title text; v_day date;
begin
  select * into r from horsegpt.boarder_requests x where x.id = p_request for update;
  if r.id is null then raise exception 'HG_NOT_FOUND: no such request' using errcode = '42501'; end if;
  if p_do = 'take_back' and r.client_user_id = v_me and r.state = 'asked' then
    update horsegpt.boarder_requests set state = 'dropped' where id = p_request; return 'dropped';
  end if;
  if not horsegpt.barn_can(r.barn_id, 'edit') or r.state <> 'asked' or p_do not in ('yes', 'no') then raise exception 'HG_NOT_ALLOWED: that can''t be done to this request now' using errcode = '42501'; end if;
  if p_cents is not null and p_cents > 0 and not horsegpt.barn_can(r.barn_id, 'money') then raise exception 'HG_NOT_ALLOWED: a price needs money access' using errcode = '42501'; end if;
  if p_do = 'yes' then
    v_day := coalesce(r.wanted_on, (now() at time zone p_tz)::date);
    v_title := left(coalesce((select coalesce(a.barn_name, a.name) || ': ' from horsegpt.animals a where a.id = r.animal_id), '') || coalesce(r.details, replace(r.kind_key, '_', ' ')), 200);
    insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, tz, assignees, visibility, repeat_freq, repeat_interval)
    values (v_me, r.barn_id, 'barn', 'chore', v_title, v_day::timestamp at time zone p_tz, true, p_tz, case when p_assignee is null then '{}'::uuid[] else array[p_assignee] end, 'shared', 'none', 1) returning id into v_event;
    insert into horsegpt.chore_details (barn_id, event_id, client_user_id, animal_id, charge_cents, created_by)
    values (r.barn_id, v_event, r.client_user_id, case when horsegpt.animal_in_barn(r.animal_id, r.barn_id) then r.animal_id end, nullif(p_cents, 0), v_me);
  end if;
  update horsegpt.boarder_requests set state = p_do, price_cents = p_cents, answer = nullif(left(btrim(coalesce(p_answer, '')), 500), ''), event_id = v_event where id = p_request;
  perform horsegpt.notify(r.client_user_id, 'care', 'boarder_answer', case p_do when 'yes' then 'The barn said yes to your request' else 'The barn can''t do your request' end, p_answer, '/barn/requests?barn=' || r.barn_id, v_me, 'barn', r.barn_id);
  return p_do;
end $$;
-- What a chore or a request costs, and who pays: for people with money access, and a boarder's own requests for that boarder.
create or replace function horsegpt.barn_prices(p_barn uuid) returns table (kind text, id uuid, client_user_id uuid, cents bigint)
language sql stable security definer set search_path to '' as $$
  select 'chore', d.event_id, d.client_user_id, d.charge_cents from horsegpt.chore_details d
   where d.barn_id = p_barn and (d.client_user_id is not null or d.charge_cents is not null) and horsegpt.barn_can(p_barn, 'money') and horsegpt.barn_event_open(d.event_id)
  union all
  select 'request', r.id, r.client_user_id, r.price_cents from horsegpt.boarder_requests r
   where r.barn_id = p_barn and r.price_cents is not null and horsegpt.is_member() and (r.client_user_id = (select auth.uid()) or horsegpt.barn_can(p_barn, 'money'));
$$;
-- Put a boarder's open charges on their draft invoice for the month, and make one if there is none.
create or replace function horsegpt.barn_charges_bill(p_barn uuid, p_client uuid, p_month date, p_due_days integer default 15) returns integer
language plpgsql security definer set search_path to '' as $$
declare v_start date := date_trunc('month', p_month)::date; v_end date := (date_trunc('month', p_month) + interval '1 month' - interval '1 day')::date; v_inv uuid; n integer;
begin
  if not horsegpt.barn_can(p_barn, 'money') then raise exception 'HG_NOT_ALLOWED: billing needs money access' using errcode = '42501'; end if;
  perform 1 from horsegpt.barn_charges c where c.barn_id = p_barn and c.client_user_id = p_client and c.invoice_id is null for update;
  if not found then raise exception 'HG_NOTHING: there is nothing to bill' using errcode = '22023'; end if;
  select i.id into v_inv from horsegpt.client_invoices i where i.barn_id = p_barn and i.client_user_id = p_client and i.status = 'draft' order by i.period_start desc nulls last limit 1;
  if v_inv is null then
    insert into horsegpt.client_invoices (barn_id, client_user_id, period_start, period_end, due_on, created_by)
    values (p_barn, p_client, v_start, v_end, v_end + greatest(0, coalesce(p_due_days, 15)), (select auth.uid())) returning id into v_inv;
  end if;
  insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind)
  select v_inv, c.animal_id, left(c.description || ' (' || c.on_date || ')', 200), 1, c.cents, 'other' from horsegpt.barn_charges c
   where c.barn_id = p_barn and c.client_user_id = p_client and c.invoice_id is null order by c.on_date;
  get diagnostics n = row_count;
  update horsegpt.barn_charges set invoice_id = v_inv where barn_id = p_barn and client_user_id = p_client and invoice_id is null;
  return n;
end $$;

-- Link a ranch under another. The other owner has to say yes, unless both belong to the same person.
create or replace function horsegpt.barn_link_ask(p_barn uuid, p_child uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_child_owner uuid; v_state text; v_wait interval := make_interval(days => horsegpt.setting_int('barn_link_again_days'));
begin
  perform horsegpt.barn_switch('barn_sub_ranches');
  if not horsegpt._barn_access(v_me, p_barn, 'owner') then raise exception 'HG_OWNER_ONLY: only the ranch owner can link another ranch' using errcode = '42501'; end if;
  select p.owner_id into v_child_owner from horsegpt.profiles p where p.id = p_child and p.kind in ('farm', 'business') and p.hidden_at is null and p.visibility <> 'private' or p.id = p_child and p.owner_id = v_me;
  if v_child_owner is null or horsegpt.blocked_either(v_child_owner) then raise exception 'HG_NOT_FOUND: that ranch can''t be linked' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.barn_links l where l.barn_id = p_child and l.child_barn = p_barn and l.state <> 'refused') then raise exception 'HG_LOOP: that ranch is already the main one of these two' using errcode = '22023'; end if;
  if v_child_owner <> v_me and exists (select 1 from horsegpt.barn_links l where l.barn_id = p_barn and l.child_barn = p_child and l.state = 'refused' and l.answered_at > now() - v_wait) then
    raise exception 'HG_WAIT: they said no a short while ago. Ask again later' using errcode = '22023';
  end if;
  v_state := case when v_child_owner = v_me then 'linked' else 'asked' end;
  insert into horsegpt.barn_links (barn_id, child_barn, state, answered_at, created_by) values (p_barn, p_child, v_state, case when v_state = 'linked' then now() end, v_me)
  on conflict (barn_id, child_barn) do update set state = case when barn_links.state = 'linked' then 'linked' else excluded.state end;
  -- One notice in that time, however often it is asked or taken back.
  if v_state = 'asked' and not exists (select 1 from horsegpt.notifications n where n.user_id = v_child_owner and n.kind = 'ranch_link' and n.ref_id = p_barn and n.created_at > now() - v_wait) then perform horsegpt.notify(v_child_owner, 'care', 'ranch_link', 'A ranch wants to link with yours', 'Each ranch keeps its own owner. Your teams would see each other''s areas.', '/barn/locations?barn=' || p_child, v_me, 'barn', p_barn); end if;
  return v_state;
end $$;
create or replace function horsegpt.barn_link_answer(p_link uuid, p_yes boolean) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update horsegpt.barn_links l set state = case when p_yes then 'linked' else 'refused' end, answered_at = now()
   where l.id = p_link and l.state = 'asked' and horsegpt.barn_can(l.child_barn, 'owner');
  if not found then raise exception 'HG_NOT_ALLOWED: only the owner of that ranch can answer' using errcode = '42501'; end if;
end $$;
create or replace function horsegpt.barn_linked(p_barn uuid) returns table (link_id uuid, barn_id uuid, name text, side text, state text, can_answer boolean, areas jsonb)
language plpgsql stable security definer set search_path to '' as $$
#variable_conflict use_column
begin
  if not horsegpt.barn_can(p_barn, 'team') or not exists (select 1 from horsegpt.feature_flags f where f.key = 'barn_sub_ranches' and f.enabled) then return; end if;
  return query
  select l.id, o.id, o.name, case when l.barn_id = p_barn then 'under' else 'main' end, l.state, l.child_barn = p_barn and l.state = 'asked' and horsegpt.barn_can(p_barn, 'owner'),
    case when l.state = 'linked' then (select coalesce(jsonb_agg(jsonb_build_object('name', pl.name, 'kind', coalesce(pl.kind_key, pl.kind), 'acres', pl.acres, 'site', s.name) order by s.sort, pl.name), '[]')
      from horsegpt.barn_places pl left join horsegpt.barn_sites s on s.id = pl.site_id where pl.barn_id = o.id) else '[]'::jsonb end
    from horsegpt.barn_links l join horsegpt.profiles o on o.id = case when l.barn_id = p_barn then l.child_barn else l.barn_id end
   where p_barn in (l.barn_id, l.child_barn) and l.state <> 'refused' order by o.name;
end $$;

-- What a split would move, and the split itself. Only the true owner; history goes with each area.
create or replace function horsegpt.barn_split_look(p_barn uuid, p_sites uuid[]) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not exists (select 1 from horsegpt.profiles p where p.id = p_barn and p.owner_id = (select auth.uid())) then raise exception 'HG_OWNER_ONLY: only the ranch owner can split it' using errcode = '42501'; end if;
  return jsonb_build_object(
    'locations', (select count(*) from horsegpt.barn_sites s where s.barn_id = p_barn and s.id = any (p_sites)),
    'areas', (select count(*) from horsegpt.barn_places p where p.barn_id = p_barn and p.site_id = any (p_sites)),
    'horses', (select count(distinct a.animal_id) from horsegpt.place_assignments a join horsegpt.barn_places p on p.id = a.place_id where p.barn_id = p_barn and p.site_id = any (p_sites) and a.starts_on <= current_date and (a.ends_on is null or a.ends_on >= current_date)),
    'stock', (select count(*) from horsegpt.inventory_items i where i.barn_id = p_barn and i.site_id = any (p_sites)),
    'equipment', (select count(*) from horsegpt.equipment e where e.barn_id = p_barn and e.site_id = any (p_sites)),
    'repairs', (select count(*) from horsegpt.barn_repairs r join horsegpt.barn_places p on p.id = r.place_id where p.barn_id = p_barn and p.site_id = any (p_sites)),
    'turnout', (select count(*) from horsegpt.turnout_groups g join horsegpt.barn_places p on p.id = g.place_id where p.barn_id = p_barn and p.site_id = any (p_sites)));
end $$;
create or replace function horsegpt.barn_split_do(p_barn uuid, p_name text, p_sites uuid[]) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_new uuid; v_places uuid[]; v_horses uuid[]; v_name text := btrim(coalesce(p_name, '')); v_old horsegpt.profiles%rowtype;
begin
  perform horsegpt.barn_switch('barn_split');
  select * into v_old from horsegpt.profiles p where p.id = p_barn and p.owner_id = v_me for update;
  if v_old.id is null then raise exception 'HG_OWNER_ONLY: only the ranch owner can split it' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'HG_NAME: give the new ranch a name' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.barn_sites s where s.barn_id = p_barn and s.id = any (p_sites)) then raise exception 'HG_SITE: pick at least one location to move' using errcode = '22023'; end if;
  insert into horsegpt.profiles (kind, slug, name, owner_id, visibility, city, state)
  values ('farm', left(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')), 50) || '-' || substr(gen_random_uuid()::text, 1, 8), v_name, v_me, v_old.visibility, v_old.city, v_old.state) returning id into v_new;
  insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses, horse_ids, acts_for_owner, invited_by, invited_at, accepted_at, health_areas)
  select v_new, m.user_id, m.role, m.can_see_health, m.can_see_money, m.can_edit, m.all_horses, m.horse_ids, m.acts_for_owner, m.invited_by, m.invited_at, m.accepted_at, m.health_areas
    from horsegpt.barn_members m where m.barn_id = p_barn and m.accepted_at is not null and m.removed_at is null and m.role <> 'client';
  select coalesce(array_agg(p.id), '{}') into v_places from horsegpt.barn_places p where p.barn_id = p_barn and p.site_id = any (p_sites);
  select coalesce(array_agg(distinct a.animal_id), '{}') into v_horses from horsegpt.place_assignments a where a.place_id = any (v_places) and a.starts_on <= current_date and (a.ends_on is null or a.ends_on >= current_date);
  insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses, horse_ids, invited_by, invited_at, accepted_at, health_areas)
  select v_new, m.user_id, m.role, m.can_see_health, m.can_see_money, m.can_edit, m.all_horses, m.horse_ids, m.invited_by, m.invited_at, m.accepted_at, m.health_areas
    from horsegpt.barn_members m where m.barn_id = p_barn and m.role = 'client' and m.accepted_at is not null and m.removed_at is null
     and exists (select 1 from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = any (v_horses) and m.user_id in (h.client_user_id, h.billpayer_user_id));
  insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id, billpayer_user_id, added_by, started_on)
  select v_new, h.animal_id, h.client_user_id, h.billpayer_user_id, v_me, current_date from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = any (v_horses) and h.ended_on is null
  on conflict (barn_id, animal_id) do nothing;
  insert into horsegpt.barn_horses (barn_id, animal_id, added_by, started_on)
  select v_new, a.id, v_me, current_date from horsegpt.animals a where a.id = any (v_horses) and a.farm_id = p_barn on conflict (barn_id, animal_id) do nothing;
  -- Nothing that stays at the old ranch still lists them: not a stall they also had, nor a turnout group. This comes before the horses move, because a horse's stall can only be changed at a barn it is at.
  update horsegpt.place_assignments set ends_on = greatest(starts_on, current_date) where barn_id = p_barn and animal_id = any (v_horses) and ends_on is null and not (place_id = any (v_places));
  update horsegpt.turnout_groups set animal_ids = array(select x from unnest(animal_ids) x where not (x = any (v_horses))) where barn_id = p_barn and animal_ids && v_horses and (place_id is null or not (place_id = any (v_places)));
  -- A horse whose home page is the old ranch now has the new one, or it would be at both.
  update horsegpt.animals set farm_id = v_new where id = any (v_horses) and farm_id = p_barn;
  perform set_config('horsegpt.barn_split', 'on', true);
  update horsegpt.barn_sites set barn_id = v_new where barn_id = p_barn and id = any (p_sites);
  update horsegpt.barn_places set barn_id = v_new where id = any (v_places);
  update horsegpt.inventory_items set barn_id = v_new where barn_id = p_barn and site_id = any (p_sites);
  update horsegpt.equipment set barn_id = v_new where barn_id = p_barn and site_id = any (p_sites);
  update horsegpt.barn_pins set barn_id = v_new, place_id = case when place_id = any (v_places) then place_id end where barn_id = p_barn and (site_id = any (p_sites) or place_id = any (v_places));
  update horsegpt.barn_pin_codes c set barn_id = v_new where c.pin_id in (select p.id from horsegpt.barn_pins p where p.barn_id = v_new);
  update horsegpt.barn_code_looks c set barn_id = v_new where c.pin_id in (select p.id from horsegpt.barn_pins p where p.barn_id = v_new);
  update horsegpt.barn_files set barn_id = v_new, place_id = case when place_id = any (v_places) then place_id end where barn_id = p_barn and (site_id = any (p_sites) or place_id = any (v_places));
  update horsegpt.barn_repairs r set barn_id = v_new, equipment_id = (select e.id from horsegpt.equipment e where e.id = r.equipment_id and e.barn_id = v_new) where r.place_id = any (v_places);
  update horsegpt.field_jobs j set barn_id = v_new, equipment_id = (select e.id from horsegpt.equipment e where e.id = j.equipment_id and e.barn_id = v_new),
    stock_item_id = (select i.id from horsegpt.inventory_items i where i.id = j.stock_item_id and i.barn_id = v_new) where j.place_id = any (v_places);
  update horsegpt.area_bookings set barn_id = v_new where place_id = any (v_places);
  update horsegpt.stock_moves m set barn_id = v_new where m.item_id in (select i.id from horsegpt.inventory_items i where i.barn_id = v_new);
  update horsegpt.place_assignments set barn_id = v_new where place_id = any (v_places) and animal_id = any (v_horses);
  update horsegpt.turnout_groups set barn_id = v_new, animal_ids = array(select x from unnest(animal_ids) x where x = any (v_horses)) where place_id = any (v_places);
  update horsegpt.turnout_ticks t set barn_id = v_new where t.group_id in (select g.id from horsegpt.turnout_groups g where g.barn_id = v_new);
  -- What the barn wrote about each horse goes with it. A keep-apart pair goes when both horses do.
  update horsegpt.barn_horse_cards set barn_id = v_new where barn_id = p_barn and animal_id = any (v_horses);
  update horsegpt.barn_horse_jobs set barn_id = v_new where barn_id = p_barn and animal_id = any (v_horses);
  update horsegpt.barn_job_ticks t set barn_id = v_new where t.barn_id = p_barn and t.job_id in (select j.id from horsegpt.barn_horse_jobs j where j.barn_id = v_new);
  update horsegpt.barn_keep_apart set barn_id = v_new where barn_id = p_barn and animal_a = any (v_horses) and animal_b = any (v_horses);
  perform set_config('horsegpt.barn_split', '', true);
  update horsegpt.barn_horses set ended_on = current_date where barn_id = p_barn and animal_id = any (v_horses) and ended_on is null;
  insert into horsegpt.barn_rules (barn_id, operation_key, created_by) select v_new, r.operation_key, v_me from horsegpt.barn_rules r where r.barn_id = p_barn;
  insert into horsegpt.barn_links (barn_id, child_barn, state, answered_at, created_by) values (p_barn, v_new, 'linked', now(), v_me);
  return v_new;
end $$;

-- Move horses to another ranch you run. Only a horse's own owner can put it at a barn, so each horse must be yours.
create or replace function horsegpt.barn_horses_move(p_from uuid, p_to uuid, p_animals uuid[], p_place uuid default null) returns integer
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); n integer := 0; v uuid;
begin
  if p_from = p_to or not horsegpt.barn_can(p_from, 'manage') or not horsegpt.barn_can(p_to, 'manage') then raise exception 'HG_NOT_ALLOWED: you need to run both ranches' using errcode = '42501'; end if;
  if p_place is not null and not exists (select 1 from horsegpt.barn_places p where p.id = p_place and p.barn_id = p_to) then raise exception 'HG_PLACE: that place is not at the new ranch' using errcode = '22023'; end if;
  foreach v in array p_animals loop
    if not exists (select 1 from horsegpt.animals a where a.id = v and a.owner_id = v_me) then raise exception 'HG_OWNER_ONLY: only a horse''s owner can move it to another ranch' using errcode = '42501'; end if;
    update horsegpt.place_assignments set ends_on = greatest(starts_on, current_date) where barn_id = p_from and animal_id = v and ends_on is null;
    update horsegpt.barn_horses set ended_on = current_date where barn_id = p_from and animal_id = v and ended_on is null;
    update horsegpt.turnout_groups set animal_ids = array_remove(animal_ids, v) where barn_id = p_from and v = any (animal_ids);
    update horsegpt.animals set farm_id = p_to where id = v and farm_id = p_from;
    insert into horsegpt.barn_horses (barn_id, animal_id, added_by, started_on) values (p_to, v, v_me, current_date)
    on conflict (barn_id, animal_id) do update set ended_on = null, started_on = current_date;
    insert into horsegpt.barn_horse_cards (barn_id, animal_id, turnout_gear, handling, created_by) select p_to, v, c.turnout_gear, c.handling, v_me from horsegpt.barn_horse_cards c where c.barn_id = p_from and c.animal_id = v
    on conflict (barn_id, animal_id) do nothing;
    if p_place is not null then insert into horsegpt.place_assignments (place_id, barn_id, animal_id, starts_on, created_by) values (p_place, p_to, v, current_date, v_me); end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- One box that finds horses, areas, pins, stock, tools, repairs, chores and people at a barn. Team only.
create or replace function horsegpt.barn_find(p_barn uuid, p_words text) returns table (kind text, id uuid, name text, more text)
language plpgsql stable security definer set search_path to '' as $$
#variable_conflict use_column
declare w text := lower(btrim(coalesce(p_words, '')));
begin
  if char_length(w) < 2 or not horsegpt.barn_can(p_barn, 'team') then return; end if;
  return query select * from (
    select 'horse'::text, a.id, coalesce(a.barn_name, a.name)::text, a.name::text from horsegpt.animals a where horsegpt.animal_in_barn(a.id, p_barn) and horsegpt.can_see_horse(a.id) and (position(w in lower(a.name)) > 0 or position(w in lower(coalesce(a.barn_name, ''))) > 0)
    union all select 'area', p.id, p.name, coalesce(p.kind_key, p.kind) from horsegpt.barn_places p where p.barn_id = p_barn and (position(w in lower(p.name)) > 0 or position(w in lower(coalesce(p.notes, ''))) > 0)
    union all select 'pin', p.id, p.name, p.note from horsegpt.barn_pins p where p.barn_id = p_barn and (position(w in lower(p.name)) > 0 or position(w in replace(p.kind_key, '_', ' ')) > 0 or position(w in lower(coalesce(p.note, ''))) > 0)
    union all select 'stock', i.id, i.name, trim_scale(i.on_hand)::text || ' ' || coalesce(i.unit, '') from horsegpt.inventory_items i where i.barn_id = p_barn and position(w in lower(i.name)) > 0
    union all select 'tool', e.id, e.name, coalesce(e.kind_key, e.kind) from horsegpt.equipment e where e.barn_id = p_barn and (position(w in lower(e.name)) > 0 or position(w in lower(coalesce(e.serial, ''))) > 0)
    union all select 'repair', r.id, r.title, r.state from horsegpt.barn_repairs r where r.barn_id = p_barn and position(w in lower(r.title)) > 0
    union all select 'chore', c.id, c.title, null from horsegpt.calendar_events c where c.barn_id = p_barn and c.kind = 'chore' and c.visibility = 'shared'
      and horsegpt.event_can(c.created_by, c.barn_id, c.animal_id, c.area_code, c.assignees, c.visibility, false) and position(w in lower(c.title)) > 0
    union all select 'person', t.user_id, t.display_name, t.role from horsegpt.barn_team(p_barn) t where position(w in lower(t.display_name)) > 0) f
  limit horsegpt.setting_int('barn_search_max');
end $$;

revoke all on function horsegpt.chore_report(uuid, timestamptz, text, integer, text, text),
  horsegpt.chore_reopen(uuid, timestamptz),
  horsegpt.stock_change(uuid, numeric, text, text, uuid, bigint, text),
  horsegpt.stock_order_receive(uuid),
  horsegpt.next_day(date, text, integer),
  horsegpt.barn_repair_done(uuid, date, bigint),
  horsegpt.field_job_done(uuid, numeric, uuid),
  horsegpt.barn_bookable(uuid),
  horsegpt.barn_bookings_on(uuid, timestamptz, timestamptz),
  horsegpt.area_book(uuid, timestamptz, timestamptz, text),
  horsegpt.boarder_ask(uuid, text, uuid, date, text),
  horsegpt.boarder_answer(uuid, text, text, bigint, text, uuid),
  horsegpt.barn_charges_bill(uuid, uuid, date, integer),
  horsegpt.barn_prices(uuid),
  horsegpt.barn_link_ask(uuid, uuid),
  horsegpt.barn_link_answer(uuid, boolean),
  horsegpt.barn_linked(uuid),
  horsegpt.barn_split_look(uuid, uuid[]),
  horsegpt.barn_split_do(uuid, text, uuid[]),
  horsegpt.barn_horses_move(uuid, uuid, uuid[], uuid),
  horsegpt.barn_find(uuid, text) from public, anon;
grant execute on function horsegpt.chore_report(uuid, timestamptz, text, integer, text, text),
  horsegpt.chore_reopen(uuid, timestamptz),
  horsegpt.stock_change(uuid, numeric, text, text, uuid, bigint, text),
  horsegpt.stock_order_receive(uuid),
  horsegpt.next_day(date, text, integer),
  horsegpt.barn_repair_done(uuid, date, bigint),
  horsegpt.field_job_done(uuid, numeric, uuid),
  horsegpt.barn_bookable(uuid),
  horsegpt.barn_bookings_on(uuid, timestamptz, timestamptz),
  horsegpt.area_book(uuid, timestamptz, timestamptz, text),
  horsegpt.boarder_ask(uuid, text, uuid, date, text),
  horsegpt.boarder_answer(uuid, text, text, bigint, text, uuid),
  horsegpt.barn_charges_bill(uuid, uuid, date, integer),
  horsegpt.barn_prices(uuid),
  horsegpt.barn_link_ask(uuid, uuid),
  horsegpt.barn_link_answer(uuid, boolean),
  horsegpt.barn_linked(uuid),
  horsegpt.barn_split_look(uuid, uuid[]),
  horsegpt.barn_split_do(uuid, text, uuid[]),
  horsegpt.barn_horses_move(uuid, uuid, uuid[], uuid),
  horsegpt.barn_find(uuid, text) to authenticated, service_role;
