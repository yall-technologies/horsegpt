-- My Horses (StableBook) change file E2: one home for ownership (spec 6.3; build package W6).
--   A horse's owners, and a business page's owners, are the open rows of ownership_shares. A holder is a member, a
--   page (LLC, ranch, syndicate), a group (racing group) or a named person not on HorseGPT yet. "Person owns 40% of
--   an LLC page, the LLC owns 50% of the stallion" is two rows; the person's real share (20%) is worked out into
--   ownership_real by the database, never typed. Every item that changes in a save must total exactly 100.00% at the
--   end of the save (checked by the one save path) (or be joint owners with no split). Loops are refused, and chains longer than the
--   ownership_chain_most_hops setting (4) are refused. A percent is never edited in place: a change ends the old rows
--   and adds new ones. Changes are requests (ownership_requests; the old ownership_changes table is the old screen's) every owner signs (or the managing owner alone).
--   Filled from today: each horse's owner tie (or the horse's owner when it has no tie) becomes a 100% row; the
--   racing horse's 2 partners become a waiting change for the owner's yes, not current owners. While the switch is
--   off, owner ties written by today's screens are copied across.
--   The app's events table here (horse.ownership_changed) is read at join-up; the shared outbound_events list of kinds
--   can't take a new kind without a DROP.
-- Undo: undo/UNDO_20261219141000_horsegpt_my_horses_shares.sql (drops the copy rule, triggers, functions, setting
-- and switch; the tables stay unused; old share columns were never touched).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt.ownership_shares (
  id uuid primary key default gen_random_uuid(),
  owned_kind text not null check (owned_kind in ('horse', 'page')),
  owned_id uuid not null,
  holder_kind text not null check (holder_kind in ('member', 'page', 'group', 'person')),
  holder_user uuid references auth.users (id) on delete set null,
  holder_page uuid references horsegpt.profiles (id) on delete set null,
  holder_group uuid references horsegpt.groups (id) on delete set null,
  holder_name text check (holder_name is null or char_length(btrim(holder_name)) between 1 and 120),
  percent numeric(5, 2) check (percent is null or (percent > 0 and percent <= 100)),
  joint_no_split boolean not null default false,
  managing boolean not null default false,
  starts_on date not null default current_date,
  ended_on date,
  change_id uuid,
  source text not null default 'member' check (source in ('member', 'moved', 'registry', 'admin', 'tie_copy')),
  created_at timestamptz not null default now(),
  check ((percent is null) = joint_no_split),
  check (num_nonnulls(holder_user, holder_page, holder_group, holder_name) <= 1),
  check (holder_kind <> 'person' or holder_name is not null),
  check (not (owned_kind = 'page' and holder_kind = 'page' and holder_page = owned_id))
);
create index if not exists ownership_shares_open on horsegpt.ownership_shares (owned_kind, owned_id) where ended_on is null;
create index if not exists ownership_shares_holder_page on horsegpt.ownership_shares (holder_page) where ended_on is null;
create index if not exists ownership_shares_holder_user on horsegpt.ownership_shares (holder_user) where ended_on is null;

create table if not exists horsegpt.ownership_requests (
  id uuid primary key default gen_random_uuid(),
  owned_kind text not null check (owned_kind in ('horse', 'page')),
  owned_id uuid not null,
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  requested_by uuid,
  signers uuid[] not null default '{}'::uuid[],
  signed uuid[] not null default '{}'::uuid[],
  state text not null default 'waiting' check (state in ('waiting', 'done', 'cancelled')),
  source text not null default 'member' check (source in ('member', 'racing_partners')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists ownership_requests_waiting on horsegpt.ownership_requests (owned_kind, owned_id) where state = 'waiting';

create table if not exists horsegpt.ownership_real (
  id uuid primary key default gen_random_uuid(),
  owned_kind text not null,
  owned_id uuid not null,
  holder_kind text not null,
  holder_user uuid,
  holder_group uuid,
  holder_name text,
  percent numeric(9, 4) not null,
  joint boolean not null default false,
  via text[] not null default '{}'::text[]
);
create index if not exists ownership_real_item on horsegpt.ownership_real (owned_kind, owned_id);
create index if not exists ownership_real_user on horsegpt.ownership_real (holder_user);

create table if not exists horsegpt.my_horses_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z_]+\.[a-z_]+$'),
  ref_kind text not null,
  ref_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table horsegpt.ownership_shares enable row level security;
alter table horsegpt.ownership_requests enable row level security;
alter table horsegpt.ownership_real enable row level security;
alter table horsegpt.my_horses_events enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('ownership_chain_most_hops', '4'::jsonb, false, true,
   'How many pages may sit between a member and a horse they own through companies (LLC owns LLC owns horse).',
   'integer', 1, 10, false, 'Ownership chain length', 'My Horses', 'pages')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_shares_on', false, true, 'My Horses: on makes the Shares screen read and write the new ownership table (turn back off without a deploy).')
on conflict (key) do nothing;

-- Who signs for a holder: the member; a page's or group's owner; nobody for a named person.
create function horsegpt.ownership_signer(p_kind text, p_user uuid, p_page uuid, p_group uuid) returns uuid
  language sql stable security definer set search_path = ''
as $$
  select case p_kind when 'member' then p_user
                     when 'page' then (select p.owner_id from horsegpt.profiles p where p.id = p_page)
                     when 'group' then (select g.owner_id from horsegpt.groups g where g.id = p_group) end;
$$;
alter function horsegpt.ownership_signer(text, uuid, uuid, uuid) owner to postgres;
revoke all on function horsegpt.ownership_signer(text, uuid, uuid, uuid) from public, anon;

-- Totals: checked once at the end of every save (every write goes through the functions below; members have no
-- direct write right on the table), so a three-way split lands in one step.
create function horsegpt.ownership_total_assert(p_kind text, p_id uuid) returns void
  language plpgsql stable security definer set search_path = ''
as $$
declare v_total numeric; v_rows int; v_joint int;
begin
  select coalesce(sum(s.percent), 0), count(*), count(*) filter (where s.joint_no_split)
    into v_total, v_rows, v_joint
    from horsegpt.ownership_shares s where s.owned_kind = p_kind and s.owned_id = p_id and s.ended_on is null;
  if v_rows > 0 and not (v_joint = v_rows or (v_joint = 0 and v_total = 100.00)) then
    raise exception 'HG_SHARES_TOTAL: shares add up to % percent, not 100', v_total using errcode = '23514';
  end if;
end $$;
alter function horsegpt.ownership_total_assert(text, uuid) owner to postgres;
revoke all on function horsegpt.ownership_total_assert(text, uuid) from public, anon;

-- Pages above a page (its owners that are pages, and theirs), longest chain, counted in pages.
create function horsegpt.ownership_pages_above(p_page uuid, p_cap integer) returns integer
  language sql stable security definer set search_path = ''
as $$
  with recursive up(page, depth, path) as (
    select p_page, 0, array[p_page]
    union all
    select s.holder_page, u.depth + 1, u.path || s.holder_page
      from up u join horsegpt.ownership_shares s on s.owned_kind = 'page' and s.owned_id = u.page and s.holder_kind = 'page' and s.ended_on is null
     where u.depth < p_cap and s.holder_page is not null and not s.holder_page = any(u.path)
  )
  select max(depth) from up;
$$;
alter function horsegpt.ownership_pages_above(uuid, integer) owner to postgres;
revoke all on function horsegpt.ownership_pages_above(uuid, integer) from public, anon;

-- Items a page owns, directly or through other pages (with how many pages deep).
create function horsegpt.ownership_below(p_page uuid, p_cap integer)
  returns table (owned_kind text, owned_id uuid, depth integer)
  language sql stable security definer set search_path = ''
as $$
  with recursive down(kind, id, depth, path) as (
    select s.owned_kind, s.owned_id, 1, array[p_page, s.owned_id]
      from horsegpt.ownership_shares s where s.holder_kind = 'page' and s.holder_page = p_page and s.ended_on is null
    union all
    select s.owned_kind, s.owned_id, d.depth + 1, d.path || s.owned_id
      from down d join horsegpt.ownership_shares s on s.holder_kind = 'page' and s.holder_page = d.id and s.ended_on is null
     where d.kind = 'page' and d.depth < p_cap and not s.owned_id = any(d.path)
  )
  select kind, id, depth from down;
$$;
alter function horsegpt.ownership_below(uuid, integer) owner to postgres;
revoke all on function horsegpt.ownership_below(uuid, integer) from public, anon;

-- Loops and chain length, checked before a page becomes an owner.
create function horsegpt.ownership_chain_check() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare v_max int := horsegpt.setting_int('ownership_chain_most_hops'); v_up int; v_down int := 0;
begin
  if new.holder_kind <> 'page' or new.holder_page is null or new.ended_on is not null then return new; end if;
  if new.owned_kind = 'page' then
    if new.holder_page = new.owned_id
       or exists (select 1 from horsegpt.ownership_below(new.owned_id, v_max + 1) b where b.owned_kind = 'page' and b.owned_id = new.holder_page) then
      raise exception 'HG_SHARES_LOOP: a page can''t own itself through other pages' using errcode = '23514';
    end if;
    select 1 + coalesce(max(b.depth) filter (where b.owned_kind = 'page'), 0) into v_down from horsegpt.ownership_below(new.owned_id, v_max + 1) b;
  end if;
  v_up := coalesce(horsegpt.ownership_pages_above(new.holder_page, v_max + 1), 0);
  if v_up + 1 + v_down > v_max then
    raise exception 'HG_SHARES_CHAIN: more than % companies in a row', v_max using errcode = '23514';
  end if;
  return new;
end $$;
alter function horsegpt.ownership_chain_check() owner to postgres;
create trigger ownership_chain before insert or update on horsegpt.ownership_shares
  for each row execute function horsegpt.ownership_chain_check();

-- Real shares for one item: page holders are followed down to members, groups and named people (a page with no
-- share rows counts as 100% its owner's). Joint owners with no split are shown as equal parts, marked joint.
create function horsegpt.ownership_real_build(p_kind text, p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_max int := horsegpt.setting_int('ownership_chain_most_hops');
begin
  delete from horsegpt.ownership_real r where r.owned_kind = p_kind and r.owned_id = p_id;
  insert into horsegpt.ownership_real (owned_kind, owned_id, holder_kind, holder_user, holder_group, holder_name, percent, joint, via)
  with recursive eff as (
    select s.*, coalesce(s.percent, 100.0 / count(*) over (partition by s.owned_kind, s.owned_id)) / 100.0 as part
      from horsegpt.ownership_shares s where s.ended_on is null
  ), walk(kind, u, page, grp, name, part, joint, via, depth) as (
    select e.holder_kind, e.holder_user, e.holder_page, e.holder_group, e.holder_name, e.part, e.joint_no_split, '{}'::text[], 0
      from eff e where e.owned_kind = p_kind and e.owned_id = p_id
    union all
    select e.holder_kind, e.holder_user, e.holder_page, e.holder_group, e.holder_name, w.part * e.part, w.joint or e.joint_no_split,
           w.via || w.page::text, w.depth + 1
      from walk w join eff e on e.owned_kind = 'page' and e.owned_id = w.page
     where w.kind = 'page' and w.depth < v_max
  ), leaves as (
    select w.kind, w.u, w.grp, w.name, w.part, w.joint, w.via from walk w where w.kind <> 'page'
    union all
    select 'member', p.owner_id, null::uuid, null::text, w.part, w.joint, w.via || w.page::text
      from walk w join horsegpt.profiles p on p.id = w.page
     where w.kind = 'page' and not exists (select 1 from eff e where e.owned_kind = 'page' and e.owned_id = w.page)
  )
  select p_kind, p_id, l.kind, l.u, l.grp, l.name, round(sum(l.part) * 100, 4), bool_or(l.joint), min(l.via)
    from leaves l group by l.kind, l.u, l.grp, l.name;
end $$;
alter function horsegpt.ownership_real_build(text, uuid) owner to postgres;
revoke all on function horsegpt.ownership_real_build(text, uuid) from public, anon;

-- Rebuild the item a row touched, and everything a page owns through it.
create function horsegpt.ownership_real_refresh() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  perform horsegpt.ownership_real_build(new.owned_kind, new.owned_id);
  if new.owned_kind = 'page' then
    for r in select distinct b.owned_kind, b.owned_id from horsegpt.ownership_below(new.owned_id, horsegpt.setting_int('ownership_chain_most_hops') + 1) b loop
      perform horsegpt.ownership_real_build(r.owned_kind, r.owned_id);
    end loop;
  end if;
  return null;
end $$;
alter function horsegpt.ownership_real_refresh() owner to postgres;
create trigger ownership_real_refresh after insert or update on horsegpt.ownership_shares
  for each row execute function horsegpt.ownership_real_refresh();

-- A change's lines become the item's open rows in one step; the old rows end today.
create function horsegpt.ownership_apply(p_change uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare c horsegpt.ownership_requests; v_who uuid;
begin
  select * into c from horsegpt.ownership_requests where id = p_change and state = 'waiting' for update;
  if c.id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.ownership_shares set ended_on = current_date
   where owned_kind = c.owned_kind and owned_id = c.owned_id and ended_on is null;
  insert into horsegpt.ownership_shares (owned_kind, owned_id, holder_kind, holder_user, holder_page, holder_group, holder_name,
                                         percent, joint_no_split, managing, change_id, source)
  select c.owned_kind, c.owned_id, l.kind,
         case when l.kind = 'member' then l.id end, case when l.kind = 'page' then l.id end, case when l.kind = 'group' then l.id end,
         case when l.kind = 'person' then btrim(l.name) end,
         case when coalesce(l.joint, false) then null else l.percent end, coalesce(l.joint, false), coalesce(l.managing, false), c.id, 'member'
    from jsonb_to_recordset(c.lines) as l(kind text, id uuid, name text, percent numeric, joint boolean, managing boolean);
  perform horsegpt.ownership_total_assert(c.owned_kind, c.owned_id);
  update horsegpt.ownership_requests set state = 'done', done_at = now() where id = c.id;
  insert into horsegpt.my_horses_events (kind, ref_kind, ref_id, payload)
  values (c.owned_kind || '.ownership_changed', c.owned_kind, c.owned_id, jsonb_build_object('change', c.id, 'lines', c.lines));
  foreach v_who in array c.signers loop
    if v_who is distinct from (select auth.uid()) then
      perform horsegpt.notify(v_who, 'horses', 'ownership_changed', 'Owner shares changed', null,
        case when c.owned_kind = 'horse' then '/horses/a-' || c.owned_id::text else null end, (select auth.uid()), c.owned_kind, c.owned_id);
    end if;
  end loop;
end $$;
alter function horsegpt.ownership_apply(uuid) owner to postgres;
revoke all on function horsegpt.ownership_apply(uuid) from public, anon, authenticated;

-- Everyone who signs a change: today's owners and everyone the new lines name.
create function horsegpt.ownership_signers(p_kind text, p_id uuid, p_lines jsonb) returns uuid[]
  language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct x.u) filter (where x.u is not null), '{}'::uuid[]) from (
    select horsegpt.ownership_signer(s.holder_kind, s.holder_user, s.holder_page, s.holder_group) u
      from horsegpt.ownership_shares s where s.owned_kind = p_kind and s.owned_id = p_id and s.ended_on is null
    union all
    select horsegpt.ownership_signer(l.kind, case when l.kind = 'member' then l.id end, case when l.kind = 'page' then l.id end,
                                     case when l.kind = 'group' then l.id end)
      from jsonb_to_recordset(p_lines) as l(kind text, id uuid)
  ) x;
$$;
alter function horsegpt.ownership_signers(text, uuid, jsonb) owner to postgres;
revoke all on function horsegpt.ownership_signers(text, uuid, jsonb) from public, anon;

-- Ask for a change (lines: kind member/page/group/person, id or name, percent, joint, managing). It applies at once
-- when I'm the only one who signs, or the managing owner; otherwise everyone else gets a card to sign.
create function horsegpt.shares_request(p_kind text, p_id uuid, p_lines jsonb, p_note text default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); v_now uuid[]; v_all uuid[]; v_change uuid; v_total numeric; v_n int; v_joint int; v_who uuid;
begin
  if v_me is null then raise exception 'Sign in' using errcode = '42501'; end if;
  if p_kind not in ('horse', 'page') or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'HG_SHARES_LINES' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct u) filter (where u is not null), '{}'::uuid[]) into v_now from (
    select horsegpt.ownership_signer(s.holder_kind, s.holder_user, s.holder_page, s.holder_group) u
      from horsegpt.ownership_shares s where s.owned_kind = p_kind and s.owned_id = p_id and s.ended_on is null) x;
  if not (v_me = any(v_now) or (cardinality(v_now) = 0 and (
        (p_kind = 'horse' and horsegpt.can_manage_animal(p_id))
        or (p_kind = 'page' and exists (select 1 from horsegpt.profiles p where p.id = p_id and p.owner_id = v_me))))) then
    raise exception 'HG_NOT_OWNER' using errcode = '42501';
  end if;
  if exists (select 1 from horsegpt.ownership_requests c where c.owned_kind = p_kind and c.owned_id = p_id and c.state = 'waiting') then
    raise exception 'HG_SHARES_WAITING' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_lines) as l(kind text, id uuid, name text, percent numeric, joint boolean)
              where l.kind is null or l.kind not in ('member', 'page', 'group', 'person')
                 or (l.kind = 'person' and coalesce(btrim(l.name), '') = '')
                 or (l.kind <> 'person' and l.id is null)
                 or (l.kind = 'member' and not exists (select 1 from horsegpt.accounts a where a.user_id = l.id))
                 or (l.kind = 'page' and not exists (select 1 from horsegpt.profiles p where p.id = l.id))
                 or (l.kind = 'group' and not exists (select 1 from horsegpt.groups g where g.id = l.id))
                 or (not coalesce(l.joint, false) and (l.percent is null or l.percent <= 0 or l.percent > 100))) then
    raise exception 'HG_SHARES_LINES' using errcode = '22023';
  end if;
  select coalesce(sum(l.percent) filter (where not coalesce(l.joint, false)), 0), count(*), count(*) filter (where coalesce(l.joint, false))
    into v_total, v_n, v_joint from jsonb_to_recordset(p_lines) as l(percent numeric, joint boolean);
  if not (v_joint = v_n or (v_joint = 0 and v_total = 100)) then
    raise exception 'HG_SHARES_TOTAL: shares add up to % percent, not 100', v_total using errcode = '23514';
  end if;
  v_all := horsegpt.ownership_signers(p_kind, p_id, p_lines);
  if not v_me = any(v_all) then v_all := v_all || v_me; end if;
  insert into horsegpt.ownership_requests (owned_kind, owned_id, lines, requested_by, signers, signed, note)
  values (p_kind, p_id, p_lines, v_me, v_all, array[v_me], nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_change;
  if v_all <@ array[v_me] or exists (select 1 from horsegpt.ownership_shares s where s.owned_kind = p_kind and s.owned_id = p_id
        and s.ended_on is null and s.managing and horsegpt.ownership_signer(s.holder_kind, s.holder_user, s.holder_page, s.holder_group) = v_me) then
    perform horsegpt.ownership_apply(v_change);
  else
    foreach v_who in array v_all loop
      if v_who <> v_me then
        perform horsegpt.notify(v_who, 'horses', 'ownership_sign', 'Owner shares need your yes', p_note,
          case when p_kind = 'horse' then '/horses/a-' || p_id::text || '/people/shares' else null end, v_me, p_kind, p_id);
      end if;
    end loop;
  end if;
  return v_change;
end $$;
alter function horsegpt.shares_request(text, uuid, jsonb, text) owner to postgres;
revoke all on function horsegpt.shares_request(text, uuid, jsonb, text) from public, anon;
grant execute on function horsegpt.shares_request(text, uuid, jsonb, text) to authenticated, service_role;

create function horsegpt.shares_sign(p_change uuid, p_yes boolean) returns text
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); c horsegpt.ownership_requests;
begin
  select * into c from horsegpt.ownership_requests where id = p_change and state = 'waiting' for update;
  if c.id is null or not v_me = any(c.signers) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if not coalesce(p_yes, false) then
    update horsegpt.ownership_requests set state = 'cancelled', done_at = now() where id = c.id;
    return 'cancelled';
  end if;
  update horsegpt.ownership_requests set signed = (select array_agg(distinct x) from unnest(signed || v_me) x) where id = c.id
  returning * into c;
  if c.signers <@ c.signed then perform horsegpt.ownership_apply(c.id); return 'done'; end if;
  return 'waiting';
end $$;
alter function horsegpt.shares_sign(uuid, boolean) owner to postgres;
revoke all on function horsegpt.shares_sign(uuid, boolean) from public, anon;
grant execute on function horsegpt.shares_sign(uuid, boolean) to authenticated, service_role;

-- The owners as members see them (public by default; minors' names follow the minor rule), the real shares through
-- companies, and the waiting change for the people who sign it.
create function horsegpt.shares_for(p_kind text, p_id uuid) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select case when (select auth.uid()) is null then null else jsonb_build_object(
    'owners', coalesce((select jsonb_agg(jsonb_build_object('kind', s.holder_kind,
        'id', coalesce(s.holder_user, s.holder_page, s.holder_group),
        'name', case s.holder_kind when 'member' then horsegpt.safe_name(s.holder_user)
                                   when 'page' then (select p.name from horsegpt.profiles p where p.id = s.holder_page)
                                   when 'group' then (select g.name from horsegpt.groups g where g.id = s.holder_group)
                                   else s.holder_name end,
        'percent', s.percent, 'joint', s.joint_no_split, 'managing', s.managing, 'since', s.starts_on,
        'mine', horsegpt.ownership_signer(s.holder_kind, s.holder_user, s.holder_page, s.holder_group) = (select auth.uid()))
        order by s.percent desc nulls last, s.created_at)
      from horsegpt.ownership_shares s where s.owned_kind = p_kind and s.owned_id = p_id and s.ended_on is null), '[]'::jsonb),
    'real', coalesce((select jsonb_agg(jsonb_build_object('kind', r.holder_kind,
        'name', case r.holder_kind when 'member' then horsegpt.safe_name(r.holder_user)
                                   when 'group' then (select g.name from horsegpt.groups g where g.id = r.holder_group)
                                   else r.holder_name end,
        'percent', r.percent, 'joint', r.joint, 'through', cardinality(r.via) > 0) order by r.percent desc)
      from horsegpt.ownership_real r where r.owned_kind = p_kind and r.owned_id = p_id), '[]'::jsonb),
    'waiting', (select jsonb_build_object('id', c.id, 'lines', c.lines, 'note', c.note, 'signers', cardinality(c.signers),
        'signed', cardinality(c.signed), 'i_signed', (select auth.uid()) = any(c.signed), 'source', c.source)
      from horsegpt.ownership_requests c where c.owned_kind = p_kind and c.owned_id = p_id and c.state = 'waiting'
        and ((select auth.uid()) = any(c.signers) or c.requested_by = (select auth.uid())) limit 1)) end;
$$;
alter function horsegpt.shares_for(text, uuid) owner to postgres;
revoke all on function horsegpt.shares_for(text, uuid) from public, anon;
grant execute on function horsegpt.shares_for(text, uuid) to authenticated, service_role;

-- Find a holder to add: a member by @handle, or a page or group by its web name. Public names only.
create function horsegpt.shares_holder_find(p_words text) returns table (kind text, id uuid, name text)
  language sql stable security definer set search_path = ''
as $$
  select * from (
    select 'member'::text, a.user_id, horsegpt.safe_name(a.user_id) from horsegpt.accounts a
     where a.public_handle = lower(ltrim(btrim(p_words), '@'))
    union all
    select 'page', p.id, p.name from horsegpt.profiles p where p.slug = lower(btrim(p_words)) and p.hidden_at is null
    union all
    select 'group', g.id, g.name from horsegpt.groups g where g.slug = lower(btrim(p_words)) and g.hidden_at is null
  ) x where (select auth.uid()) is not null limit 1;
$$;
alter function horsegpt.shares_holder_find(text) owner to postgres;
revoke all on function horsegpt.shares_holder_find(text) from public, anon;
grant execute on function horsegpt.shares_holder_find(text) to authenticated, service_role;

-- Copy rule while the switch is off: today's owner ties are the master; their owner rows follow them.
create function horsegpt.ownership_sync_from_ties(p_animal uuid, p_source text default 'tie_copy') returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_lines jsonb; v_now jsonb; v_n int; v_pct int; v_sum numeric; v_owner uuid;
begin
  select count(*), count(t.share_pct), coalesce(sum(t.share_pct), 0) into v_n, v_pct, v_sum
    from horsegpt.animal_ties t where t.animal_id = p_animal and t.role in ('owner', 'co_owner') and t.status = 'active' and t.end_date is null;
  if v_n = 0 then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
    v_lines := case when v_owner is null then '[]'::jsonb
                    else jsonb_build_array(jsonb_build_object('kind', 'member', 'u', v_owner, 'pct', 100)) end;
  else
    select jsonb_agg(jsonb_build_object('kind', case when t.party_user_id is not null then 'member' when t.party_profile_id is not null then 'page' else 'person' end,
             'u', t.party_user_id, 'p', t.party_profile_id, 'name', t.party_name,
             'pct', case when v_n = 1 then 100 when v_pct = v_n and v_sum = 100 then t.share_pct end) order by t.created_at, t.id)
      into v_lines
      from horsegpt.animal_ties t where t.animal_id = p_animal and t.role in ('owner', 'co_owner') and t.status = 'active' and t.end_date is null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind', s.holder_kind, 'u', s.holder_user, 'p', s.holder_page, 'name', s.holder_name, 'pct', s.percent)
           order by s.created_at, s.id), '[]'::jsonb)
    into v_now from horsegpt.ownership_shares s where s.owned_kind = 'horse' and s.owned_id = p_animal and s.ended_on is null;
  if (select coalesce(jsonb_agg(x order by x::text), '[]'::jsonb) from jsonb_array_elements(v_now) x)
     = (select coalesce(jsonb_agg(jsonb_strip_nulls(x) order by jsonb_strip_nulls(x)::text), '[]'::jsonb) from jsonb_array_elements(v_lines) x) then
    return;
  end if;
  update horsegpt.ownership_shares set ended_on = current_date where owned_kind = 'horse' and owned_id = p_animal and ended_on is null;
  insert into horsegpt.ownership_shares (owned_kind, owned_id, holder_kind, holder_user, holder_page, holder_name, percent, joint_no_split, source)
  select 'horse', p_animal, l.kind, l.u, l.p, case when l.kind = 'person' then l.name end, l.pct, l.pct is null, p_source
    from jsonb_to_recordset(v_lines) as l(kind text, u uuid, p uuid, name text, pct numeric);
  perform horsegpt.ownership_total_assert('horse', p_animal);
end $$;
alter function horsegpt.ownership_sync_from_ties(uuid, text) owner to postgres;
revoke all on function horsegpt.ownership_sync_from_ties(uuid, text) from public, anon, authenticated;

create function horsegpt.ownership_tie_copy() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare v_animal uuid := coalesce(new.animal_id, old.animal_id);
begin
  -- With the switch on, the new screen is the master; a horse with no owner rows yet still gets its first one.
  if coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_shares_on'), false)
     and exists (select 1 from horsegpt.ownership_shares s where s.owned_kind = 'horse' and s.owned_id = v_animal and s.ended_on is null) then
    return null;
  end if;
  if (tg_op <> 'DELETE' and new.role in ('owner', 'co_owner')) or (tg_op <> 'INSERT' and old.role in ('owner', 'co_owner')) then
    perform horsegpt.ownership_sync_from_ties(v_animal);
  end if;
  return null;
end $$;
alter function horsegpt.ownership_tie_copy() owner to postgres;
create trigger ownership_tie_copy after insert or update or delete on horsegpt.animal_ties
  for each row execute function horsegpt.ownership_tie_copy();

-- Fill from today. Then the racing horse's partners wait as a change for its owner's yes.
select horsegpt.ownership_sync_from_ties(a.id, 'moved') from horsegpt.animals a;
insert into horsegpt.ownership_requests (owned_kind, owned_id, lines, requested_by, signers, signed, source, note)
select 'horse', a.id,
       (select jsonb_agg(jsonb_build_object('kind', 'person', 'name', r.name, 'percent', r.share_pct, 'managing', r.is_managing) order by r.seq)
          from horsegpt.racing_partners r where r.animal_id = a.id),
       null, horsegpt.ownership_signers('horse', a.id, '[]'::jsonb), '{}'::uuid[], 'racing_partners',
       'Racing partners from the old partnership screen. Say yes to make them owners.'
  from horsegpt.animals a
 where exists (select 1 from horsegpt.racing_partners r where r.animal_id = a.id and r.share_pct is not null)
   and not exists (select 1 from horsegpt.ownership_requests c where c.owned_kind = 'horse' and c.owned_id = a.id and c.source = 'racing_partners');
