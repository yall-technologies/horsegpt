-- One notice to everyone entered, a copy to the parent of a child, and a day's summary for the office. In the app only.
-- Additive. Undo: supabase/undo/UNDO_20261226203600_horsegpt_event_notices.sql
create table if not exists horsegpt.event_blasts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  audience text not null default 'entered' check (audience in ('entered', 'not_checked_in', 'owing', 'staff')),
  body text not null check (char_length(btrim(body)) between 2 and 300),
  sent_to integer not null default 0,
  parent_copies integer not null default 0,
  sent_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists event_blasts_event_idx on horsegpt.event_blasts (event_id, created_at desc);
comment on table horsegpt.event_blasts is 'Notices the show office sent to its riders or staff, and how many got them.';
alter table horsegpt.event_blasts enable row level security;
alter table horsegpt.event_blasts force row level security;
create policy event_blasts_read on horsegpt.event_blasts for select to authenticated using ((select auth.uid()) is not null and horsegpt.can_staff_event(event_id));
revoke all on horsegpt.event_blasts from public, anon, authenticated;
grant select on horsegpt.event_blasts to authenticated;
grant select, insert, update, delete on horsegpt.event_blasts to service_role;

create or replace function horsegpt.event_blast(p_event uuid, p_class uuid, p_audience text, p_body text)
returns integer language plpgsql security definer set search_path = '' as $$
declare e record; r record; v_id uuid; v_n int := 0; v_copies int := 0; v_body text := btrim(p_body);
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if not horsegpt.flag_on('producer_blasts') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  select x.name, x.slug into e from horsegpt.events x where x.id = p_event for update;
  if p_class is not null and not exists (select 1 from horsegpt.classes c where c.id = p_class and c.event_id = p_event) then raise exception 'HG_BAD_CLASS' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_blasts b where b.event_id = p_event and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('producer_blasts_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('producer_blasts_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.event_blasts (event_id, class_id, audience, body) values (p_event, p_class, p_audience, v_body) returning id into v_id;
  for r in
    select u.uid, horsegpt.is_minor_account(u.uid) minor from (
      select distinct n.entrant_id uid from horsegpt.entries n where p_audience <> 'staff' and n.event_id = p_event and (p_class is null or n.class_id = p_class) and n.status not in ('scratched', 'cancelled')
         and (p_audience <> 'not_checked_in' or n.checked_in_at is null) and (p_audience <> 'owing' or (select o.total_cents > o.paid_cents from horsegpt.event_owed_by(p_event, n.entrant_id) o))
      union select p.owner_id from horsegpt.entries n join horsegpt.profiles p on p.id = n.rider_profile_id where p_audience in ('entered', 'not_checked_in') and n.event_id = p_event and (p_class is null or n.class_id = p_class) and n.status not in ('scratched', 'cancelled')
         and (p_audience <> 'not_checked_in' or n.checked_in_at is null) -- the rider too, when somebody else sent the entry
      union select s.user_id from horsegpt.event_staff s where p_audience = 'staff' and s.event_id = p_event) u
     where u.uid is not null and u.uid <> (select auth.uid())
  loop
    if horsegpt.notify(r.uid, 'events', 'event_notice', 'From the office: ' || e.name, v_body, '/events/' || e.slug, null, 'event', p_event) is not null then v_n := v_n + 1; end if;
    if r.minor then -- what goes to a child also goes to every linked parent
      perform horsegpt.notify(lp.user_id, 'events', 'event_notice_parent', 'Sent to ' || horsegpt.display_name(r.uid) || ' by the office: ' || e.name, v_body, '/events/' || e.slug, null, 'event', p_event)
         from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
        where lm.user_id = r.uid and g.approved_at is not null and g.ended_at is null and horsegpt.account_active(lp.user_id);
      if found then v_copies := v_copies + 1; end if;
    end if;
  end loop;
  update horsegpt.event_blasts b set sent_to = v_n, parent_copies = v_copies where b.id = v_id;
  return v_n;
end $$;

-- What needs the office today, across every event they run.
create or replace function horsegpt.producer_today()
returns table (event_id uuid, event_name text, slug text, starts_on date, status text, entries integer, new_entries integer, scratched integer, waiting integer, not_checked_in integer, taken_cents bigint, due_cents bigint, closes_at timestamptz, classes_to_draw integer, classes_to_close integer, sponsor_asks integer, spots_open integer, unpaid_people integer)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.slug, e.starts_on, e.status, n.live, n.fresh, n.scr, n.wait, n.nochk,
         (coalesce((select sum(l.amount_cents) from horsegpt.office_ledger l where l.event_id = e.id and l.kind in ('cash_in', 'check_in', 'card_external')), 0) + coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = e.id and p.status = 'paid'), 0))::bigint,
         coalesce(n.fees, 0)::bigint, e.entries_close_at,
         (select count(*)::int from horsegpt.classes c where c.event_id = e.id and c.status in ('open', 'closed') and exists (select 1 from horsegpt.entries x where x.class_id = c.id and x.status not in ('scratched', 'cancelled'))),
         (select count(*)::int from horsegpt.classes c where c.event_id = e.id and c.status in ('running', 'results_in')),
         (select count(*)::int from horsegpt.sponsor_asks a join horsegpt.sponsor_slots s on s.id = a.slot_id where s.event_id = e.id and a.status = 'open'),
         (select count(*)::int from horsegpt.sponsor_slots s where s.event_id = e.id and s.status = 'open'),
         case when coalesce(e.ends_on, e.starts_on) <= current_date then (select count(*)::int from horsegpt.payouts_due(e.id) d where d.due_cents > 0) else 0 end
    from horsegpt.events e
    cross join lateral (select count(*) filter (where x.status not in ('scratched', 'cancelled'))::int live, count(*) filter (where x.created_at > now() - interval '1 day' and x.status not in ('scratched', 'cancelled'))::int fresh, count(*) filter (where x.status = 'scratched')::int scr,
        count(*) filter (where x.status = 'pending')::int wait, count(*) filter (where x.status in ('pending', 'entered', 'paid'))::int nochk, sum(x.fee_cents) filter (where x.status not in ('scratched', 'cancelled')) fees from horsegpt.entries x where x.event_id = e.id) n
   where horsegpt.is_member() and (e.owner_id = (select auth.uid()) or exists (select 1 from horsegpt.event_staff s where s.event_id = e.id and s.user_id = (select auth.uid()) and s.role in ('secretary', 'scorer')))
     and e.status not in ('cancelled', 'final') and coalesce(e.ends_on, e.starts_on) >= current_date - 30
   order by e.starts_on limit 20;
$$;
revoke all on function horsegpt.event_blast(uuid, uuid, text, text), horsegpt.producer_today() from public, anon, authenticated;
grant execute on function horsegpt.event_blast(uuid, uuid, text, text), horsegpt.producer_today() to authenticated;
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('event_blasts', 'id', '{id}', 'event_show', 'event_blast', null, null, 'sent_by', 'belongs_to', true, true, 'A notice the office sent, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_blasts_node after delete on horsegpt.event_blasts for each row execute function core.sync_node_trigger();
