-- Connecting a teen's account to a parent's: the teen asks, the adult says yes, and our team checks it. Starts OFF, because a linked parent
-- reads the teen's messages, and because a teen with a linked parent can write with adults they follow. No link counts until approved_at is set,
-- exactly as before, so every rule for minors stays as strict as it was. A block between the two ends an open ask (20261226212700).
-- Undo: web/supabase/undo/UNDO_20261226212500_horsegpt_parent_links.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('parent_asks_per_day', '3'::jsonb, false, true, 'How many times a day one teen can ask an adult to connect as their parent.', 'integer', 1, 20, null, false, 'Parent asks a day', 'Accounts', 'asks'),
  ('parent_links_max', '4'::jsonb, false, true, 'The most parents and guardians one teen can have, counting the ones still waiting.', 'integer', 1, 10, null, false, 'Parents for one teen', 'Accounts', 'people'),
  ('parent_links_staff_check', 'true'::jsonb, false, true, 'On: our team checks every parent before the link counts. Off: the adult''s own yes is enough.', 'boolean', null, null, null, false, 'Team checks each parent', 'Accounts', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'accounts-signin', s.category, s.value_kind, jsonb_strip_nulls(jsonb_build_object('min', s.min_value, 'max', s.max_value)), s.unit, s.label, s.description, case s.key when 'parent_links_staff_check' then 'high' else 'medium' end
  from horsegpt.system_settings s where s.key in ('parent_asks_per_day', 'parent_links_max', 'parent_links_staff_check')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('parent_links', false, false, 'Teens with their own account can ask an adult to connect as their parent. Off: nobody can ask or say yes; parents already connected stay.')
on conflict (key) do nothing;

alter table horsegpt_lockbox.guardian_links add column if not exists accepted_at timestamptz;  -- the adult's yes
alter table horsegpt_lockbox.guardian_links add column if not exists checked_by uuid references auth.users (id) on delete set null;
alter table horsegpt_lockbox.guardian_links add column if not exists block_seen_at timestamptz;  -- our team looked at a block and left them connected
create index if not exists guardian_links_checked_by_idx on horsegpt_lockbox.guardian_links (checked_by);
create unique index if not exists guardian_links_one_open on horsegpt_lockbox.guardian_links (guardian_link, minor_link) where ended_at is null and minor_link is not null;

create or replace function horsegpt._parent_links_on()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('parent_links') then raise exception 'HG_OFF: connecting a parent is not open yet' using errcode = '42501'; end if;
end $$;

-- A teen asks one adult. The answer is the same for a wrong name, a minor and somebody blocked, so it tells nothing about them.
create or replace function horsegpt.parent_ask(p_handle text, p_guardian boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_adult uuid; v_adult_link uuid;
begin
  perform horsegpt._parent_links_on();
  if not horsegpt.is_minor_account(v_me) then raise exception 'HG_NOT_MINOR: this is for riders under 18' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('parent_ask:' || v_me::text, 0));
  if (select count(*) from horsegpt_lockbox.guardian_links g where g.minor_link = v_link and g.created_at > now() - interval '1 day') >= horsegpt.setting_int('parent_asks_per_day', 3) then
    raise exception 'HG_ASK_LIMIT: try again tomorrow' using errcode = '54000';
  end if;
  if (select count(*) from horsegpt_lockbox.guardian_links g where g.minor_link = v_link and g.ended_at is null) >= horsegpt.setting_int('parent_links_max', 4) then
    raise exception 'HG_PARENT_MAX: that is the most parents one account can have' using errcode = '54000';
  end if;
  v_adult := horsegpt.member_by_handle(p_handle);
  if v_adult is null or v_adult = v_me or horsegpt.is_minor_account(v_adult) or horsegpt.blocked_either(v_adult) then
    raise exception 'HG_NOT_FOUND: no adult member has that name' using errcode = '22023';
  end if;
  select l.link_id into v_adult_link from horsegpt_lockbox.links l where l.user_id = v_adult;
  begin
    insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship) values (v_adult_link, v_link, case when p_guardian then 'legal_guardian' else 'parent' end);
  exception when unique_violation then raise exception 'HG_ALREADY: you already asked them' using errcode = '23505';
  end;
  perform horsegpt.notify(v_adult, 'safety', 'parent_ask', horsegpt.safe_name(v_me) || ' says you are their parent or guardian', 'Open My kids to answer.', '/parent', v_me, 'member', v_me);
end $$;

-- Whether one of two members has blocked the other.
create or replace function horsegpt._pair_blocked(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a));
$$;

-- Both sides of every link that isn't over: whose parent, and how far it has got. A parent's full name shows only once they are connected.
create or replace function horsegpt.my_parent_links()
returns table (id uuid, name text, handle text, i_am_parent boolean, relationship text, state text, asked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.id, case when me.link = g.minor_link and g.approved_at is not null then a.first_name || ' ' || a.last_name else horsegpt.safe_name(a.user_id) end, a.public_handle, g.guardian_link = me.link, g.relationship,
         case when g.approved_at is not null then 'linked' when g.accepted_at is not null then 'checking' else 'asked' end, g.created_at
    from (select horsegpt_lockbox.my_link() as link) me
    join horsegpt_lockbox.guardian_links g on me.link in (g.guardian_link, g.minor_link) and g.minor_link is not null and g.ended_at is null
    join horsegpt_lockbox.links l on l.link_id = case when g.guardian_link = me.link then g.minor_link else g.guardian_link end
    join horsegpt.accounts a on a.user_id = l.user_id
   where horsegpt.is_member() and a.status = 'active' and horsegpt.is_minor_account(horsegpt.user_of_link(g.minor_link))
   order by g.created_at desc;
$$;

create or replace function horsegpt._parent_link_done(p_id uuid, p_by uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_teen uuid; v_adult uuid;
begin
  update horsegpt_lockbox.guardian_links g set approved_at = now(), checked_by = p_by where g.id = p_id and g.approved_at is null and g.accepted_at is not null and g.ended_at is null
    returning horsegpt.user_of_link(g.minor_link), horsegpt.user_of_link(g.guardian_link) into v_teen, v_adult;
  if v_teen is null then raise exception 'HG_NOT_FOUND: nothing to approve' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_adult) or not horsegpt.is_minor_account(v_teen) then raise exception 'HG_NOT_FOUND: nothing to approve' using errcode = '22023'; end if;
  if horsegpt._pair_blocked(v_teen, v_adult) then raise exception 'HG_BLOCKED: one of them blocked the other' using errcode = '42501'; end if;
  perform horsegpt.notify(v_teen, 'safety', 'parent_linked', 'Your parent or guardian is connected', 'They can see your messages, follows and activity.', '/settings/parent');
  perform horsegpt.notify(v_adult, 'safety', 'parent_linked', 'You are connected to ' || horsegpt.safe_name(v_teen), 'Open My kids to see their messages and activity.', '/parent');
end $$;

-- The adult answers. A yes needs them to say they are the parent or guardian and 18 or older; then our team checks it, unless Admin turned that off.
create or replace function horsegpt.parent_answer(p_id uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_teen uuid; r record;
begin
  perform horsegpt._parent_links_on();
  if horsegpt.is_minor_account((select auth.uid())) then raise exception 'HG_ADULT_ONLY: a parent or guardian is 18 or older' using errcode = '42501'; end if;
  update horsegpt_lockbox.guardian_links g
     set accepted_at = case when p_yes then now() end, ended_at = case when p_yes then null else now() end, end_reason = case when p_yes then null else 'removed' end
   where g.id = p_id and g.guardian_link = horsegpt_lockbox.my_link() and g.minor_link is not null and g.accepted_at is null and g.approved_at is null and g.ended_at is null
   returning horsegpt.user_of_link(g.minor_link) into v_teen;
  if v_teen is null then raise exception 'HG_NOT_FOUND: that ask is gone' using errcode = '22023'; end if;
  if not coalesce(p_yes, false) then return 'declined'; end if;
  if (select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'parent_links_staff_check') is false then
    perform horsegpt._parent_link_done(p_id, null);
    return 'linked';
  end if;
  for r in select ad.user_id from horsegpt.admins ad loop
    perform horsegpt.notify(r.user_id, 'safety', 'parent_check', 'A parent is waiting to be checked', null, '/admin/parents', null, 'member', v_teen);
  end loop;
  return 'checking';
end $$;

-- Ending it. A teen can take back an ask before it counts. An adult can step away any time. A teen who wants a linked parent off asks our team.
create or replace function horsegpt.parent_link_end(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  update horsegpt_lockbox.guardian_links g set ended_at = now(), end_reason = 'removed'
   where g.id = p_id and g.minor_link is not null and g.ended_at is null and (g.guardian_link = v_link or (g.minor_link = v_link and g.approved_at is null));
  if not found then raise exception 'HG_NOT_FOUND: ask our team to change this' using errcode = '42501'; end if;
end $$;

-- What our team has to look at: parents to check, and connected pairs where one has since blocked the other.
create or replace function horsegpt.admin_parent_checks()
returns table (id uuid, teen text, teen_no bigint, adult text, adult_no bigint, adult_since timestamptz, same_last_name boolean, relationship text, invited_by_them boolean, kids integer, reports bigint, asked_at timestamptz, accepted_at timestamptz, connected boolean, blocked_by text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  return query select g.id, t.first_name || ' ' || t.last_name, t.member_no, p.first_name || ' ' || p.last_name, p.member_no, p.created_at, lower(t.last_name) = lower(p.last_name), g.relationship,
         coalesce(t.invited_by = p.user_id, false),
         (select count(*)::int from horsegpt_lockbox.guardian_links o where o.guardian_link = g.guardian_link and o.ended_at is null and o.approved_at is not null),
         (select count(*) from horsegpt.reports x where x.target_owner = p.user_id), g.created_at, g.accepted_at, g.approved_at is not null, b.who
    from horsegpt_lockbox.guardian_links g
    join horsegpt.accounts t on t.user_id = horsegpt.user_of_link(g.minor_link) join horsegpt.accounts p on p.user_id = horsegpt.user_of_link(g.guardian_link)
    left join lateral (select case when count(*) > 1 then 'both' when bool_or(k.blocker = t.user_id) then 'teen' when count(*) = 1 then 'adult' end as who, max(k.created_at) as at
                         from horsegpt.blocks k where (k.blocker = t.user_id and k.blocked = p.user_id) or (k.blocker = p.user_id and k.blocked = t.user_id)) b on true
   where g.minor_link is not null and g.ended_at is null
     and ((g.approved_at is null and g.accepted_at is not null) or (g.approved_at is not null and b.at > coalesce(g.block_seen_at, '-infinity')))
   order by g.approved_at is null, g.accepted_at;
end $$;

-- Our team's answer. For a pair still waiting: connect or refuse. For a connected pair with a block: leave connected, or end it.
create or replace function horsegpt.admin_parent_check(p_id uuid, p_yes boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_adult uuid; v_teen uuid; v_on boolean; v_over boolean;
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'HG_REASON: say how you checked' using errcode = '22023'; end if;
  if p_yes is null then raise exception 'HG_BAD_VALUE: yes or no' using errcode = '22023'; end if;
  select horsegpt.user_of_link(g.guardian_link), horsegpt.user_of_link(g.minor_link), g.approved_at is not null, g.ended_at is not null into v_adult, v_teen, v_on, v_over
    from horsegpt_lockbox.guardian_links g where g.id = p_id and g.minor_link is not null and g.accepted_at is not null for update;
  if not found then raise exception 'HG_NOT_FOUND: nothing to check' using errcode = '22023'; end if;
  if (select auth.uid()) in (v_adult, v_teen) then raise exception 'HG_OWN_ITEM: somebody else has to check this one' using errcode = '42501'; end if;
  if not v_on and p_yes and horsegpt._pair_blocked(v_teen, v_adult) then raise exception 'HG_BLOCKED: one of them blocked the other' using errcode = '42501'; end if;
  if v_over or (v_on and not horsegpt._pair_blocked(v_teen, v_adult)) then raise exception 'HG_NOT_FOUND: nothing to check' using errcode = '22023'; end if;
  if v_on and p_yes then
    update horsegpt_lockbox.guardian_links g set block_seen_at = now() where g.id = p_id;
  elsif p_yes then
    perform horsegpt._parent_link_done(p_id, (select auth.uid()));
  else
    update horsegpt_lockbox.guardian_links g set ended_at = now(), end_reason = 'admin', checked_by = (select auth.uid()) where g.id = p_id;
    perform horsegpt.notify(v_adult, 'safety', 'parent_not_linked', case when v_on then 'You are no longer connected as a parent' else 'We couldn''t confirm you as a parent' end, 'Write to support if that''s wrong.', '/support/new?topic=safety');
    perform horsegpt.notify(v_teen, 'safety', 'parent_not_linked', case when v_on then 'That parent is no longer connected' else 'We couldn''t confirm that parent' end, 'Write to support if that''s wrong.', '/support/new?topic=safety');
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, reason)
  values ((select auth.uid()), case when v_on and p_yes then 'parent_link_kept' when v_on then 'parent_link_ended' when p_yes then 'parent_link_approved' else 'parent_link_refused' end, 'guardian_links', p_id::text, left(btrim(p_reason), 500));
end $$;

revoke all on function horsegpt._parent_links_on(), horsegpt._pair_blocked(uuid, uuid), horsegpt.parent_ask(text, boolean), horsegpt.my_parent_links(), horsegpt._parent_link_done(uuid, uuid), horsegpt.parent_answer(uuid, boolean), horsegpt.parent_link_end(uuid),
  horsegpt.admin_parent_checks(), horsegpt.admin_parent_check(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.parent_ask(text, boolean), horsegpt.my_parent_links(), horsegpt.parent_answer(uuid, boolean), horsegpt.parent_link_end(uuid), horsegpt.admin_parent_checks(), horsegpt.admin_parent_check(uuid, boolean, text) to authenticated;
