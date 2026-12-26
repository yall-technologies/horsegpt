-- Looking after an account: the devices it is signed in on, helpers who may run a member's pages, taking a child rider off,
-- the consents a parent gave, and a parent's lock on who a teen follows and who follows them. Nothing here loosens a rule for minors.
-- Undo: web/supabase/undo/UNDO_20261226120400_horsegpt_account_care.sql

-- Where this member is signed in, newest first. No location or address is shown.
create or replace function horsegpt.my_sign_ins()
returns table (id uuid, device text, started_at timestamptz, last_used_at timestamptz, this_one boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query select s.id, left(coalesce(s.user_agent, ''), 400), s.created_at, greatest(s.updated_at, s.refreshed_at at time zone 'UTC', s.created_at),
           s.id::text = coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'), '')
      from auth.sessions s where s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now())
     order by 5 desc, 4 desc limit 50;
end $$;

-- Signs one other device out, or every other device when no id is given. Never the device asking.
create or replace function horsegpt.my_sign_ins_end(p_id uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_this text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'; v_n int;
begin
  if (select auth.uid()) is null or v_this is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from auth.sessions s where s.user_id = (select auth.uid()) and s.id::text <> v_this and (p_id is null or s.id = p_id);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Helpers, both ways: people who may run this member's pages, and people whose pages this member may run.
create or replace function horsegpt.my_helpers()
returns table (person uuid, name text, handle text, helps_me boolean, since timestamptz, pages jsonb)
language sql stable security definer set search_path = '' as $$
  select a.user_id, horsegpt.safe_name(a.user_id), a.public_handle, d.owner_id = me.id, d.granted_at,
         case when d.delegate_id = me.id then coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name) order by p.name) from horsegpt.profiles p where p.owner_id = d.owner_id), '[]'::jsonb) else '[]'::jsonb end
    from (select (select auth.uid()) as id) me
    join horsegpt.delegates d on me.id in (d.owner_id, d.delegate_id)
    join horsegpt.accounts a on a.user_id = case when d.owner_id = me.id then d.delegate_id else d.owner_id end
   where horsegpt.is_member() and a.status = 'active'
   order by d.granted_at desc;
$$;

create or replace function horsegpt._helper_told()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform horsegpt.notify(new.delegate_id, 'account', 'helper_added', coalesce(horsegpt.safe_name(new.owner_id), 'A member') || ' made you a helper on their pages', null, '/settings/helpers', new.owner_id, 'member', new.owner_id);
  elsif (select auth.uid()) = old.delegate_id then
    perform horsegpt.notify(old.owner_id, 'account', 'helper_left', coalesce(horsegpt.safe_name(old.delegate_id), 'A member') || ' stopped helping on your pages', null, '/settings/helpers', old.delegate_id, 'member', old.delegate_id);
  end if;
  return null;
end $$;
create trigger delegates_told after insert or delete on horsegpt.delegates for each row execute function horsegpt._helper_told();

-- The same list as before, without children the parent has taken off.
CREATE OR REPLACE FUNCTION horsegpt.my_children()
 RETURNS TABLE(child_id uuid, first_name text, last_name text, profile_id uuid, slug text, show_full_name boolean, thirteen_on date, adult_on date, can_move boolean, moved_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.first_name, c.last_name, c.profile_id, p.slug, c.show_full_name, c.thirteen_on, c.adult_on,
         c.thirteen_on <= current_date and c.moved_at is null, c.moved_at
  from horsegpt_lockbox.child_riders c left join horsegpt.profiles p on p.id = c.profile_id
  where c.guardian_link = horsegpt_lockbox.my_link()
    and not exists (select 1 from horsegpt_lockbox.guardian_links g where g.child_id = c.id and g.end_reason = 'removed')
  order by c.created_at;
$function$
;

-- The same as before, but a child who was taken off no longer counts toward the most a parent can have.
CREATE OR REPLACE FUNCTION horsegpt.guardian_add_child(p_first text, p_last text, p_birth_date date, p_consent_version text, p_ai_training boolean DEFAULT false)
 RETURNS TABLE(child_id uuid, profile_id uuid, slug text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_child uuid; v_prof uuid; v_slug text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_ADULT_ONLY: a parent or guardian 18 or older adds a child' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '18 years' then
    raise exception 'HG_CHILD_AGE: child riders are under 18; 18 and older get their own account' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_consent_version, ''))) = 0 then
    raise exception 'HG_CONSENT: the parent must agree first' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.child_riders c where c.guardian_link = v_link and c.moved_at is null
        and not exists (select 1 from horsegpt_lockbox.guardian_links g where g.child_id = c.id and g.end_reason = 'removed')) >= horsegpt.setting_int('children_per_parent_max', 10) then
    raise exception 'HG_CHILD_LIMIT: % child riders per parent', horsegpt.setting_int('children_per_parent_max', 10) using errcode = '54000';
  end if;
  v_slug := 'rider-' || encode(extensions.gen_random_bytes(6), 'hex');
  insert into horsegpt.profiles (kind, slug, name, is_minor, owner_id)
  values ('rider', v_slug, horsegpt.initials(p_first, p_last), true, v_me) returning id into v_prof;
  insert into horsegpt_lockbox.child_riders (guardian_link, first_name, last_name, thirteen_on, adult_on, profile_id)
  values (v_link, btrim(p_first), btrim(p_last), (p_birth_date + interval '13 years')::date,
          (p_birth_date + interval '18 years')::date, v_prof)
  returning id into v_child;
  insert into horsegpt_lockbox.guardian_links (guardian_link, child_id, approved_at) values (v_link, v_child, now());
  insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
  values (v_link, v_child, 'child_account', left(btrim(p_consent_version), 40));
  if coalesce(p_ai_training, false) then
    insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
    values (v_link, v_child, 'ai_training', left(btrim(p_consent_version), 40));
  end if;
  return query select v_child, v_prof, v_slug;
end $function$
;

-- What a parent agreed to for each child, and when. Taken-back ones stay on the list.
create or replace function horsegpt.my_child_consents()
returns table (child_id uuid, purpose text, version text, given_at timestamptz, withdrawn_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.child_id, r.purpose, r.version, r.given_at, r.withdrawn_at
    from horsegpt_lockbox.consent_records r join horsegpt_lockbox.child_riders c on c.id = r.child_id
   where c.guardian_link = horsegpt_lockbox.my_link() and horsegpt.is_member()
   order by r.given_at desc;
$$;

-- Whether a linked parent has locked who this teen follows. It ends by itself when the link ends or the teen turns 18.
create or replace function horsegpt._teen_follow_locked(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.safety_guardian_controls c
    join horsegpt_lockbox.links lt on lt.user_id = c.minor_id
    join horsegpt_lockbox.links lg on lg.user_id = c.guardian_id
    join horsegpt_lockbox.guardian_links g on g.minor_link = lt.link_id and g.guardian_link = lg.link_id and g.approved_at is not null and g.ended_at is null
   where c.minor_id = p_user and c.follow_locked and horsegpt.is_minor_account(p_user));
$$;

create or replace function horsegpt.guardian_follow_locks()
returns table (teen uuid, name text, locked boolean, followers bigint, following bigint)
language sql stable security definer set search_path = '' as $$
  select t.user_id, t.display_name, horsegpt._teen_follow_locked(t.user_id),
         (select count(*) from horsegpt.follows f where f.target_kind = 'member' and f.target_id = t.user_id),
         (select count(*) from horsegpt.follows f where f.follower = t.user_id)
    from horsegpt.guardian_my_teens() t;
$$;

-- Answers whether follows are locked now: with two linked parents, one opening them doesn't undo the other's lock.
create or replace function horsegpt.guardian_follow_lock(p_teen uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.guardian_teen_link(p_teen) is null then raise exception 'HG_NOT_PARENT: only a linked parent can change this' using errcode = '42501'; end if;
  if p_on is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  -- Only the follow lock is set. The message lock on the same row keeps its locked default, because opening it lets chats start.
  insert into horsegpt.safety_guardian_controls as c (guardian_id, minor_id, follow_locked) values ((select auth.uid()), p_teen, p_on)
  on conflict (guardian_id, minor_id) do update set follow_locked = excluded.follow_locked where c.follow_locked is distinct from excluded.follow_locked;
  if found then
    perform horsegpt.notify(p_teen, 'account', 'follow_lock', case when p_on then 'A parent locked your follows' else 'A parent opened your follows again' end,
      case when p_on then 'You can''t follow anyone new, and nobody new can follow you, your pages or your horses.' end, '/safety', (select auth.uid()), 'member', (select auth.uid()));
  end if;
  return horsegpt._teen_follow_locked(p_teen);
end $$;

-- The stop covers the teen, their pages and their horses. A linked parent can still follow their own teen.
create or replace function horsegpt._follow_lock_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if new.source <> 'manual' then return new; end if;
  if horsegpt._teen_follow_locked(new.follower) then
    raise exception 'HG_FOLLOW_LOCKED: a parent locked who this person follows' using errcode = '42501';
  end if;
  v_owner := case new.target_kind when 'member' then new.target_id
    when 'profile' then (select p.owner_id from horsegpt.profiles p where p.id = new.target_id)
    when 'animal' then (select a.owner_id from horsegpt.animals a where a.id = new.target_id) end;
  -- The person trying to follow is not told why: that would say a parent is watching.
  if horsegpt._teen_follow_locked(v_owner) and not horsegpt.is_linked_parent(new.follower, v_owner) then
    raise exception 'HG_FOLLOW_CLOSED: not taking new followers' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger follows_lock_check before insert on horsegpt.follows for each row execute function horsegpt._follow_lock_check();

revoke all on function horsegpt.my_sign_ins(), horsegpt.my_sign_ins_end(uuid), horsegpt.my_helpers(), horsegpt._helper_told(), horsegpt.my_child_consents(), horsegpt._teen_follow_locked(uuid),
  horsegpt.guardian_follow_locks(), horsegpt.guardian_follow_lock(uuid, boolean), horsegpt._follow_lock_check() from public, anon, authenticated;
grant execute on function horsegpt.my_sign_ins(), horsegpt.my_sign_ins_end(uuid), horsegpt.my_helpers(), horsegpt.my_child_consents(), horsegpt.guardian_follow_locks(), horsegpt.guardian_follow_lock(uuid, boolean) to authenticated;
