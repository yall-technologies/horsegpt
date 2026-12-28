-- Semen orders from the mare's side to the stallion's side, from asked for to the container coming back, with the frozen stock drawn down. Additive.
-- Undo: web/supabase/undo/UNDO_20261226220300_horsegpt_semen_orders.sql
create table if not exists horsegpt.semen_orders (
  id uuid primary key default gen_random_uuid(),
  breeding_id uuid not null references horsegpt.breedings (id) on delete cascade,
  kind text not null check (kind in ('fresh_cooled', 'frozen')),
  doses int not null default 1 check (doses between 1 and 1000),
  needed_on date not null,
  ship_name text not null check (char_length(btrim(ship_name)) between 2 and 120),
  ship_address text not null check (char_length(btrim(ship_address)) between 5 and 400),
  ship_phone text check (char_length(ship_phone) <= 40),
  note text check (char_length(note) <= 600),
  state text not null default 'asked' check (state in ('asked', 'accepted', 'shipped', 'arrived', 'declined', 'cancelled')),
  answer text check (char_length(answer) <= 600),
  courier text check (char_length(courier) <= 60),
  tracking text check (char_length(tracking) <= 120),
  shipped_on date,
  arrived_on date,
  container_due_on date,
  container_back_on date,
  asked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_semen_orders_breeding on horsegpt.semen_orders (breeding_id);
create index if not exists idx_semen_orders_by on horsegpt.semen_orders (asked_by);
create index if not exists idx_semen_orders_open on horsegpt.semen_orders (needed_on) where state in ('asked', 'accepted', 'shipped');

-- Frozen doses on hand: collected, less what was shipped, used or thrown out. Null when the stallion has no collections logged.
create or replace function horsegpt.semen_stock(p_stallion uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when count(*) filter (where l.entry_kind = 'collection' and l.straws is not null) > 0
              then (coalesce(sum(l.straws) filter (where l.entry_kind = 'collection'), 0) - coalesce(sum(l.straws) filter (where l.entry_kind in ('shipped', 'used', 'discarded')), 0))::int end
    from horsegpt.stallion_semen_log l where l.animal_id = p_stallion and horsegpt.stallion_side(p_stallion);
$$;

create or replace function horsegpt.semen_order_ask(p_breeding uuid, p_kind text, p_doses int, p_needed date, p_name text, p_address text, p_phone text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings; v_owner uuid; v_id uuid; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if b.id is null or b.stallion_animal_id is null or horsegpt.breeding_party(p_breeding) is null then raise exception 'HG_NOT_FOUND: that breeding is not yours' using errcode = '42501'; end if;
  if b.booking_state is distinct from 'accepted' or b.status not in ('booked', 'bred', 'open') then raise exception 'HG_NOT_BOOKED: the booking has to be accepted first' using errcode = '22023'; end if;
  if not horsegpt.breeding_contract_done(p_breeding) then raise exception 'HG_CONTRACT: the contract has to be signed first' using errcode = '22023'; end if;
  if p_needed is null or p_needed < current_date - 1 then raise exception 'HG_DAY: pick a day that is still ahead' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = b.stallion_animal_id;
  if v_note is not null and v_owner <> v_me and horsegpt.youth_message_rule(v_me, v_owner) <> 'ok' then raise exception 'HG_YOUTH: leave the note empty; a parent can write to them' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.semen_orders o where o.asked_by = v_me and o.state in ('asked', 'accepted', 'shipped')) >= horsegpt.setting_int('semen_orders_open_max', 20) then
    raise exception 'HG_LIMIT: too many open orders' using errcode = '54000';
  end if;
  insert into horsegpt.semen_orders (breeding_id, kind, doses, needed_on, ship_name, ship_address, ship_phone, note, asked_by)
  values (p_breeding, p_kind, coalesce(p_doses, 1), p_needed, btrim(p_name), btrim(p_address), nullif(btrim(coalesce(p_phone, '')), ''), v_note, v_me) returning id into v_id;
  perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'semen_order', 'Semen order: ' || coalesce(b.mare_name, 'a mare') || ', needed ' || to_char(p_needed, 'Mon FMDD'), null, '/breeding/orders', p_breeding);
  return v_id;
end $$;

-- Moves an order on. The stallion's side accepts, declines and ships; the mare's side says it arrived and cancels before it ships. The stallion's side marks the container back once it's in their hands.
create or replace function horsegpt.semen_order_move(p_order uuid, p_to text, p_facts jsonb default '{}')
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.semen_orders; b horsegpt.breedings; v_side text; v_stock int; v_words text; v_note text := nullif(left(btrim(coalesce(p_facts ->> 'answer', '')), 600), '');
begin
  select * into o from horsegpt.semen_orders x where x.id = p_order for update;
  select * into b from horsegpt.breedings x where x.id = o.breeding_id;
  v_side := horsegpt.breeding_party(b.id);
  if o.id is null or v_side is null then raise exception 'HG_NOT_FOUND: that order is not yours' using errcode = '42501'; end if;
  if p_to is null then raise exception 'HG_BAD_ANSWER: pick what happened' using errcode = '22023'; end if;
  if (p_to in ('accepted', 'declined', 'shipped', 'container_back') and v_side <> 'stallion') or (p_to = 'cancelled' and v_side <> 'mare' and o.asked_by is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: the other side does that' using errcode = '42501';
  end if;
  if not ((p_to in ('accepted', 'declined') and o.state = 'asked') or (p_to = 'shipped' and o.state = 'accepted') or (p_to = 'arrived' and o.state = 'shipped')
       or (p_to = 'cancelled' and o.state in ('asked', 'accepted')) or (p_to = 'container_back' and o.state in ('shipped', 'arrived') and o.container_back_on is null)) then
    raise exception 'HG_DONE: that order has already moved on' using errcode = '22023';
  end if;
  if v_note is not null and o.asked_by is not null and o.asked_by <> v_me and horsegpt.youth_message_rule(v_me, o.asked_by) <> 'ok' then raise exception 'HG_YOUTH: leave the note empty; write to a parent' using errcode = '22023'; end if;
  if p_to = 'shipped' then
    if not horsegpt.breeding_contract_done(b.id) then raise exception 'HG_CONTRACT: the contract has to be signed first' using errcode = '22023'; end if;
    if o.kind = 'frozen' then
      perform 1 from horsegpt.stallion_details d where d.animal_id = b.stallion_animal_id for update;
      v_stock := horsegpt.semen_stock(b.stallion_animal_id);
      if v_stock is not null and v_stock < o.doses then raise exception 'HG_SHORT: only % doses on hand', v_stock using errcode = '22023'; end if;
      insert into horsegpt.stallion_semen_log (owner_id, animal_id, entry_kind, on_date, straws, mare_name, breeding_id, note)
      select a.owner_id, a.id, 'shipped', coalesce((p_facts ->> 'shipped_on')::date, current_date), o.doses, b.mare_name, b.id, 'From a semen order' from horsegpt.animals a where a.id = b.stallion_animal_id;
    end if;
  end if;
  update horsegpt.semen_orders set
    state = case when p_to = 'container_back' then state else p_to end,
    answer = coalesce(v_note, answer),
    courier = case when p_to = 'shipped' then nullif(left(btrim(coalesce(p_facts ->> 'courier', '')), 60), '') else courier end,
    tracking = case when p_to = 'shipped' then nullif(left(btrim(coalesce(p_facts ->> 'tracking', '')), 120), '') else tracking end,
    shipped_on = case when p_to = 'shipped' then coalesce((p_facts ->> 'shipped_on')::date, current_date) else shipped_on end,
    arrived_on = case when p_to = 'arrived' then current_date else arrived_on end,
    container_due_on = case when p_to = 'arrived' then current_date + horsegpt.setting_int('container_back_days', 7) else container_due_on end,
    container_back_on = case when p_to = 'container_back' then current_date else container_back_on end,
    updated_at = now() where id = p_order;
  v_words := case p_to when 'accepted' then 'Semen order accepted' when 'declined' then 'Semen order turned down' when 'shipped' then 'Semen shipped' when 'arrived' then 'Semen arrived' when 'cancelled' then 'Semen order cancelled' else 'Container is back' end || ': ' || coalesce(b.mare_name, 'a mare');
  if v_side = 'stallion' then perform horsegpt.notify(o.asked_by, 'messages', 'semen_order', v_words, v_note, '/breeding/orders', v_me, 'breeding', b.id);
  else perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'semen_order', v_words, null, '/breeding/orders', b.id); end if;
  return p_to;
end $$;

-- Every order I sit on either side of. The address shows to both sides only.
create or replace function horsegpt.my_semen_orders()
returns table (id uuid, breeding_id uuid, side text, stallion_animal_id uuid, stallion_name text, mare_name text, kind text, doses int, needed_on date, ship_name text, ship_address text, ship_phone text, note text, state text, answer text,
  courier text, tracking text, shipped_on date, arrived_on date, container_due_on date, container_back_on date, asker text, created_at timestamptz, stock int, note_ok boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, o.breeding_id, w.side, b.stallion_animal_id, coalesce(s.name, b.stallion_name), coalesce(m.name, b.mare_name), o.kind, o.doses, o.needed_on, o.ship_name, o.ship_address, o.ship_phone, o.note, o.state, o.answer,
         o.courier, o.tracking, o.shipped_on, o.arrived_on, o.container_due_on, o.container_back_on, horsegpt.display_name_safe(o.asked_by), o.created_at,
         case when w.side = 'stallion' and o.kind = 'frozen' then horsegpt.semen_stock(b.stallion_animal_id) end, horsegpt.breeding_note_ok(b.id)
    from horsegpt.semen_orders o join horsegpt.breedings b on b.id = o.breeding_id
    left join horsegpt.animals s on s.id = b.stallion_animal_id left join horsegpt.animals m on m.id = b.mare_animal_id
   cross join lateral (select horsegpt.breeding_party(b.id) as side) w
   where w.side is not null
   order by (o.state in ('asked', 'accepted', 'shipped')) desc, o.needed_on desc limit 300;
$$;

alter table horsegpt.semen_orders enable row level security;
alter table horsegpt.semen_orders force row level security;
create policy semen_orders_select on horsegpt.semen_orders for select to authenticated using (horsegpt.breeding_party(breeding_id) is not null);
revoke all on horsegpt.semen_orders from public, anon, authenticated;
grant select on horsegpt.semen_orders to authenticated;
grant select, insert, update, delete on horsegpt.semen_orders to service_role;
revoke all on function horsegpt.semen_stock(uuid), horsegpt.semen_order_ask(uuid, text, int, date, text, text, text, text), horsegpt.semen_order_move(uuid, text, jsonb), horsegpt.my_semen_orders() from public, anon, authenticated;
grant execute on function horsegpt.semen_stock(uuid), horsegpt.semen_order_ask(uuid, text, int, date, text, text, text, text), horsegpt.semen_order_move(uuid, text, jsonb), horsegpt.my_semen_orders() to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('semen_orders', 'id', '{id}', 'document_artifact', 'semen_order', null, null, 'asked_by', 'created_by', true, false, 'A semen order')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'semen_orders__part_of', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A semen order is part of a breeding', 'semen_orders', 'id', '{breeding_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'stallion_semen_log__part_of'
on conflict (pathway_key) do nothing;
create trigger semen_orders_node after insert or delete or update of breeding_id, asked_by on horsegpt.semen_orders for each row execute function core.sync_node_trigger();
