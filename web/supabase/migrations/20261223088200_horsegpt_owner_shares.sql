-- Who owns a horse, and who has to say yes. A business page can hold a share, its owner answers for it. A sale waits for every
-- co-owner as well as the buyer, and co-owners get a dated "owned until" line when it goes through. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261223088200_horsegpt_owner_shares.sql

alter table horsegpt.ownership_change_lines add column party_profile_id uuid references horsegpt.profiles (id) on delete cascade;
comment on column horsegpt.ownership_change_lines.party_profile_id is
  'The business page that holds the share. party_user_id is then its owner, who answers. One person answers once for each change.';
alter table horsegpt.ownership_change_lines add column other_shares jsonb not null default '[]'::jsonb;
comment on column horsegpt.ownership_change_lines.other_shares is
  'The other shares the same person answers for: their business pages and their own. Each has profile_id (null for their own), share_pct and joint_no_split.';
create index ownership_change_lines_profile_idx on horsegpt.ownership_change_lines (party_profile_id);
alter table horsegpt.animal_transfers add column buyer_yes_at timestamptz, add column owners_yes uuid[] not null default '{}';
comment on column horsegpt.animal_transfers.buyer_yes_at is 'When the other side said yes: the buyer of a sale, or the owner of a horse someone claimed. Co-owners are in owners_yes.';

-- Whether a sale waits for the co-owners is an Admin setting, on to start.
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('sale_needs_co_owners', 'true'::jsonb, false, true, 'On: a horse with co-owners is sold only when every co-owner says yes. Off: the seller and the buyer are enough.', 'boolean', null, null, null, false, 'Co-owners say yes to a sale', 'Horses', null),
  ('owner_change_wait_days', '7'::jsonb, false, true, 'How many days have to pass after a change of owners or a sale before the owners'' shares can be changed again. 0 means no wait.', 'integer', 0, 365, null, false, 'Days between owner changes', 'Horses', 'days'),
  ('horse_owners_max', '20'::jsonb, false, true, 'The most owners one horse can have.', 'integer', 1, 200, null, false, 'Owners on one horse', 'Horses', 'owners'),
  ('owner_one_share_only', 'true'::jsonb, false, true, 'On: one person holds a share of a horse themselves or through one business. Off: they can hold several shares, their own and through businesses, and one yes answers for all of them.', 'boolean', null, null, null, false, 'One share for each person', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, '{}'::jsonb,
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('sale_needs_co_owners', 'owner_one_share_only')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value),
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('owner_change_wait_days', 'horse_owners_max')
on conflict (key) do nothing;

create function horsegpt.sale_asks_co_owners() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value <> 'false'::jsonb from horsegpt.system_settings where key = 'sale_needs_co_owners'), true);
$$;

create function horsegpt.one_share_each() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value <> 'false'::jsonb from horsegpt.system_settings where key = 'owner_one_share_only'), true);
$$;
-- Every share in an owner change, one row each, however many one person answers for.
create function horsegpt.change_shares(p_change uuid)
returns table (party_user_id uuid, party_profile_id uuid, share_pct numeric, joint_no_split boolean)
language sql stable security definer set search_path = '' as $$
  select l.party_user_id, l.party_profile_id, l.share_pct, l.joint_no_split from horsegpt.ownership_change_lines l where l.change_id = p_change
  union all
  select l.party_user_id, (x ->> 'profile_id')::uuid, (x ->> 'share_pct')::numeric, (x ->> 'joint_no_split')::boolean
  from horsegpt.ownership_change_lines l cross join lateral jsonb_array_elements(l.other_shares) x where l.change_id = p_change;
$$;

-- The member who answers for a share: themselves, or the owner of the business page that holds it.
create function horsegpt.share_signer(p_profile uuid, p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when p_profile is null then p_user else (select p.owner_id from horsegpt.profiles p where p.id = p_profile) end;
$$;
-- Co-owners who still have to be asked about a sale: everyone holding a share except the seller and the buyer.
create function horsegpt.sale_signers(p_animal uuid, p_seller uuid, p_buyer uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct s.signer from horsegpt.animal_ties t
  cross join lateral (select horsegpt.share_signer(t.party_profile_id, t.party_user_id) as signer) s
  where horsegpt.sale_asks_co_owners() and t.animal_id = p_animal and t.role = 'co_owner' and t.status = 'active'
    and s.signer is not null and s.signer <> p_seller and s.signer is distinct from p_buyer;
$$;
-- Must this horse's owners stay put for now (owner_change_wait_days)?
create function horsegpt.owner_change_waits(p_animal uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.ownership_changes c where c.animal_id = p_animal and c.status = 'done' and c.decided_at > w.since)
      or exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal and x.status in ('accepted', 'approved') and x.decided_at > w.since)
    from (select now() - make_interval(days => horsegpt.setting_int('owner_change_wait_days', 7)) as since) w;
$$;
-- Hands the horse over once the buyer (or the owner, when someone claimed the horse) and every co-owner have said yes; until then
-- it answers 'waiting'. When the horse has another owner by now, the request is over.
create function horsegpt.sale_finish(p_transfer uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t horsegpt.animal_transfers%rowtype; v_day date;
begin
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if t.status <> 'pending' then return t.status; end if;
  if (select a.owner_id from horsegpt.animals a where a.id = t.animal_id) is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    return 'cancelled';
  end if;
  -- A buyer whose account was closed since their yes can't take the horse, so this sale is over.
  if t.buyer_yes_at is not null and not coalesce(horsegpt.account_active(t.to_user), false) then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    perform horsegpt.notify(t.from_user, 'horses', 'sale_off', 'A sale you sent is off: the buyer''s account is closed', null, '/needs-you', (select auth.uid()), 'animal', t.animal_id);
    return 'cancelled';
  end if;
  if t.buyer_yes_at is null
     or exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer <> all (t.owners_yes)) then
    return 'waiting';
  end if;
  v_day := coalesce(t.sale_date, current_date);
  update horsegpt.animal_transfers set status = 'accepted', decided_by = (select auth.uid()), decided_at = now() where id = t.id;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_day), v_day)
   where animal_id = t.animal_id and role = 'co_owner' and status = 'active';
  perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, v_day, 'transfer:' || t.id);
  return 'accepted';
end $$;
-- May the signed-in member see this sale because they own part of the horse?
create function horsegpt.signs_sale(p_animal uuid, p_seller uuid, p_buyer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.sale_signers(p_animal, p_seller, p_buyer) s(signer) where s.signer = (select auth.uid()));
$$;
-- Who still has to answer a sale, for the people who can see it. No row for anyone else.
create function horsegpt.sale_answers(p_transfer uuid) returns table (signer uuid, party_profile_id uuid, share_pct numeric, said_yes boolean)
language sql stable security definer set search_path = '' as $$
  select horsegpt.share_signer(t.party_profile_id, t.party_user_id), t.party_profile_id, t.share_pct,
         horsegpt.share_signer(t.party_profile_id, t.party_user_id) = any (x.owners_yes || x.from_user)
  from horsegpt.animal_transfers x
  join horsegpt.animal_ties t on t.animal_id = x.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_name is null
  where horsegpt.sale_asks_co_owners() and x.id = p_transfer and (x.kind = 'offer' or x.buyer_yes_at is not null) and x.status = 'pending'
    and ((select auth.uid()) in (x.from_user, x.to_user) or horsegpt.can_manage_animal(x.animal_id)
         or horsegpt.signs_sale(x.animal_id, x.from_user, x.to_user) or horsegpt.is_admin());
$$;
revoke all on function horsegpt.sale_asks_co_owners(), horsegpt.one_share_each(), horsegpt.change_shares(uuid), horsegpt.owner_change_waits(uuid), horsegpt.share_signer(uuid, uuid), horsegpt.sale_signers(uuid, uuid, uuid), horsegpt.sale_finish(uuid),
  horsegpt.signs_sale(uuid, uuid, uuid), horsegpt.sale_answers(uuid) from public, anon, authenticated;
grant execute on function horsegpt.signs_sale(uuid, uuid, uuid), horsegpt.sale_answers(uuid) to authenticated;

-- Beside the read rule that is there: a co-owner who has to answer can see the sale.
create policy animal_transfers_co_owner_select on horsegpt.animal_transfers for select to authenticated
  using ((kind = 'offer' or buyer_yes_at is not null) and horsegpt.signs_sale(animal_id, from_user, to_user));

-- The owners aren't who they were: a waiting share change is over, and a sale that waited only for the one who left goes through.
create function horsegpt.owner_left(p_animal uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where animal_id = p_animal and status = 'waiting';
  perform horsegpt.sale_finish(x.id) from horsegpt.animal_transfers x
   where x.animal_id = p_animal and x.status = 'pending' and x.buyer_yes_at is not null;
end $$;
-- For staff: the shares a member answers for, themselves or through a business page they own.
create function horsegpt.admin_member_shares(p_user uuid)
returns table (tie_id uuid, animal_id uuid, horse text, page_name text, share_pct numeric, sale_waits boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.animal_id, a.name, p.name, t.share_pct,
         exists (select 1 from horsegpt.animal_transfers x where x.animal_id = t.animal_id and x.status = 'pending' and x.buyer_yes_at is not null)
  from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id left join horsegpt.profiles p on p.id = t.party_profile_id
  where horsegpt.is_admin() and t.role = 'co_owner' and t.status = 'active' and horsegpt.share_signer(t.party_profile_id, t.party_user_id) = p_user
  order by a.name, t.id;
$$;
-- Staff take a share off a horse when the account that answers for it is closed or banned, so can never say yes or no. Logged with the reason.
create function horsegpt.admin_end_share(p_tie uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype; v_least int := horsegpt.setting_int('audit_reason_min', 5);
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can take a share off a horse' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < v_least then raise exception 'HG_REASON_REQUIRED: % letters or more', v_least using errcode = '22023'; end if;
  select * into t from horsegpt.animal_ties where id = p_tie and role = 'co_owner' and status = 'active' for update;
  if not found then raise exception 'HG_NOT_FOUND: this share is already off' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.accounts a where a.user_id = horsegpt.share_signer(t.party_profile_id, t.party_user_id) and a.status not in ('closed', 'banned')) then
    raise exception 'HG_NOT_ALLOWED: this member can still answer, or can once their account is off hold' using errcode = '42501';
  end if;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, current_date), current_date) where id = t.id;
  perform horsegpt.audit_write('horse.share_end', 'animal', t.animal_id::text, jsonb_build_object('tie', t.id, 'share_pct', t.share_pct), jsonb_build_object('status', 'ended'), p_reason);
  perform horsegpt.owner_left(t.animal_id);
end $$;
revoke all on function horsegpt.owner_left(uuid), horsegpt.admin_member_shares(uuid), horsegpt.admin_end_share(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_member_shares(uuid), horsegpt.admin_end_share(uuid, text) to authenticated;

CREATE OR REPLACE FUNCTION horsegpt.tie_end(p_tie uuid, p_end date DEFAULT NULL::date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t horsegpt.animal_ties%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_ties where id = p_tie for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if t.role = 'owner' then raise exception 'HG_USE_TRANSFER: the owner tie ends through a transfer' using errcode = '42501'; end if;
  if not (horsegpt.can_manage_animal(t.animal_id) or t.party_user_id = (select auth.uid())
          or (t.party_profile_id is not null and horsegpt.owns_profile(t.party_profile_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if t.role = 'co_owner' and t.status = 'active' and t.party_name is null
     and horsegpt.share_signer(t.party_profile_id, t.party_user_id) is distinct from (select auth.uid()) then
    raise exception 'HG_NOT_ALLOWED: a co-owner leaves by a share change they say yes to' using errcode = '42501';
  end if;
  update horsegpt.animal_ties
     set status = case when status = 'pending' then 'declined' else 'ended' end,
         end_date = greatest(coalesce(p_end, current_date), coalesce(start_date, coalesce(p_end, current_date)))
   where id = p_tie;
  if t.role = 'co_owner' and t.status = 'active' then
    perform horsegpt.owner_left(t.animal_id);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.ownership_change_propose(p_animal uuid, p_lines jsonb, p_kind text DEFAULT 'share_sale'::text, p_date_of_sale date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_id uuid; v_sum numeric; v_joint int; v_n int; l jsonb;
  v_wait int := horsegpt.setting_int('owner_change_wait_days', 7);
  v_most int := horsegpt.setting_int('horse_owners_max', 20);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  if v_owner is null or v_owner <> v_me then raise exception 'HG_OWNER_ONLY: only the owner can change ownership' using errcode = '42501'; end if;
  if horsegpt.animal_frozen(p_animal) then
    raise exception 'HG_FROZEN: ownership cannot change while a dispute is open' using errcode = '42501';
  end if;
  if horsegpt.owner_change_waits(p_animal) then
    raise exception 'HG_COOL_DOWN: wait % days after the last ownership change', v_wait using errcode = '22023';
  end if;
  if p_kind not in ('share_sale', 'sale', 'gift', 'estate', 'divorce', 'business_close', 'recovery') then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if p_kind = 'sale' and exists (select 1 from horsegpt.animal_liens n where n.animal_id = p_animal and n.released_on is null) then
    raise exception 'HG_LIEN: release the open lien before a sale' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and v_most then
    raise exception 'HG_BAD_LINES: list 1 to % owners', v_most using errcode = '22023';
  end if;
  select count(distinct coalesce(x ->> 'profile_id', x ->> 'user_id')), coalesce(sum((x ->> 'share_pct')::numeric), 0),
         count(*) filter (where coalesce((x ->> 'joint_no_split')::boolean, false))
    into v_n, v_sum, v_joint from jsonb_array_elements(p_lines) x;
  if v_n <> jsonb_array_length(p_lines) then raise exception 'HG_BAD_LINES: each person once' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(p_lines) x where x ->> 'user_id' = v_me::text
                 or horsegpt.share_signer((x ->> 'profile_id')::uuid, null) = v_me) then
    raise exception 'HG_OWNER_STAYS: keep yourself on the list (use a transfer to hand the horse over)' using errcode = '22023';
  end if;
  if v_joint not in (0, v_n) then raise exception 'HG_BAD_LINES: all shares, or all joint with no split' using errcode = '22023'; end if;
  if v_joint = 0 and v_sum <> 100 then raise exception 'HG_SHARES_100: shares must add up to 100' using errcode = '22023'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    if num_nonnulls(l ->> 'user_id', l ->> 'profile_id') <> 1
       or coalesce(l ->> 'user_id', l ->> 'profile_id') !~ '^[0-9a-f-]{36}$'
       or not coalesce(horsegpt.is_account(horsegpt.share_signer((l ->> 'profile_id')::uuid, (l ->> 'user_id')::uuid)), false) then
      raise exception 'HG_NOT_FOUND: every owner must be a member or a business page (add others by name)' using errcode = '22023';
    end if;
    if v_joint = 0 and ((l ->> 'share_pct') is null or (l ->> 'share_pct')::numeric <= 0 or (l ->> 'share_pct')::numeric > 100) then
      raise exception 'HG_BAD_SHARE: each share is more than 0 and at most 100' using errcode = '22023';
    end if;
  end loop;
  if horsegpt.one_share_each() and (select count(distinct horsegpt.share_signer((x ->> 'profile_id')::uuid, (x ->> 'user_id')::uuid)) from jsonb_array_elements(p_lines) x) <> v_n then
    raise exception 'HG_ONE_HOLDING: one person can hold a share themselves or through one business, not both' using errcode = '22023';
  end if;
  insert into horsegpt.ownership_changes (animal_id, kind, date_of_sale, note, created_by)
  values (p_animal, p_kind, p_date_of_sale, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_me)
  returning id into v_id;
  -- One line for each person who answers, with every share they answer for. A co-owner left off the list loses their share, so they are asked too.
  insert into horsegpt.ownership_change_lines (change_id, party_user_id, party_profile_id, share_pct, joint_no_split, other_shares, decision, decided_at)
  select v_id, w.signer, (w.held -> 0 ->> 'profile_id')::uuid, (w.held -> 0 ->> 'share_pct')::numeric, (w.held -> 0 ->> 'joint_no_split')::boolean, w.held - 0,
         case when w.signer = v_me then 'yes' end, case when w.signer = v_me then now() end
  from (
    select h.signer, jsonb_agg(jsonb_build_object('profile_id', h.profile, 'share_pct', h.pct, 'joint_no_split', h.joint)
                               order by h.left_off, h.profile nulls first) as held
    from (
      select s.signer, (x ->> 'profile_id')::uuid as profile, case when v_joint = 0 then (x ->> 'share_pct')::numeric end as pct, v_joint > 0 as joint, false as left_off
      from jsonb_array_elements(p_lines) x
      cross join lateral (select horsegpt.share_signer((x ->> 'profile_id')::uuid, (x ->> 'user_id')::uuid) as signer) s
      union all
      select s.signer, t.party_profile_id, 0, false, true
      from horsegpt.animal_ties t
      cross join lateral (select horsegpt.share_signer(t.party_profile_id, t.party_user_id) as signer) s
      where t.animal_id = p_animal and t.role = 'co_owner' and t.status = 'active' and s.signer is not null
        and not exists (select 1 from jsonb_array_elements(p_lines) y
                        where coalesce(y ->> 'profile_id', y ->> 'user_id') = coalesce(t.party_profile_id, t.party_user_id)::text)
    ) h group by h.signer
  ) w;
  perform horsegpt.notify(ln.party_user_id, 'horses', 'ownership_change', 'A change to a horse''s owners needs your answer',
                          null, '/horses/a-' || p_animal, v_me, 'animal', p_animal)
  from (select distinct w.party_user_id from horsegpt.ownership_change_lines w where w.change_id = v_id and w.party_user_id <> v_me) ln;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.ownership_change_answer(p_change uuid, p_yes boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); c horsegpt.ownership_changes%rowtype; ln record; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.ownership_changes where id = p_change for update;
  if not found or c.status <> 'waiting'
     or not exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.party_user_id = v_me) then
    raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023';
  end if;
  if horsegpt.animal_frozen(c.animal_id) then raise exception 'HG_FROZEN' using errcode = '42501'; end if;
  -- The horse, or a business page that holds a share, has another owner by now: nobody can answer for the list as it was sent.
  if (select a.owner_id from horsegpt.animals a where a.id = c.animal_id) is distinct from c.created_by
     or exists (select 1 from horsegpt.change_shares(p_change) s where s.party_profile_id is not null
                and horsegpt.share_signer(s.party_profile_id, null) is distinct from s.party_user_id) then
    update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where id = p_change;
    return 'cancelled';
  end if;
  update horsegpt.ownership_change_lines set decision = case when p_yes then 'yes' else 'no' end, decided_at = now()
   where change_id = p_change and party_user_id = v_me;
  if not p_yes then
    update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where id = p_change;
    return 'cancelled';
  end if;
  if exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.must_sign
             and coalesce(l.decision, '') <> 'yes') then
    return 'waiting';
  end if;
  -- Someone who became a co-owner after the list was sent would lose their share by it, so they are asked too.
  for ln in
    select s.signer, jsonb_agg(jsonb_build_object('profile_id', t.party_profile_id, 'share_pct', 0, 'joint_no_split', false)) as held
    from horsegpt.animal_ties t
    cross join lateral (select horsegpt.share_signer(t.party_profile_id, t.party_user_id) as signer) s
    where t.animal_id = c.animal_id and t.role = 'co_owner' and t.status = 'active' and s.signer is not null
      and not exists (select 1 from horsegpt.change_shares(p_change) h
                      where coalesce(h.party_profile_id, h.party_user_id) = coalesce(t.party_profile_id, t.party_user_id))
    group by s.signer
  loop
    insert into horsegpt.ownership_change_lines as l (change_id, party_user_id, party_profile_id, share_pct, joint_no_split, other_shares)
    values (p_change, ln.signer, (ln.held -> 0 ->> 'profile_id')::uuid, 0, false, ln.held - 0)
    on conflict (change_id, party_user_id) do update
      set other_shares = l.other_shares || ln.held, decision = null, decided_at = null;
    perform horsegpt.notify(ln.signer, 'horses', 'ownership_change', 'A change to a horse''s owners needs your answer',
                            null, '/horses/a-' || c.animal_id, c.created_by, 'animal', c.animal_id);
    v_owner := ln.signer;
  end loop;
  if v_owner is not null then return 'waiting'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = c.animal_id;
  -- co-owners no longer on the list end today
  update horsegpt.animal_ties t set status = 'ended', end_date = greatest(current_date, coalesce(t.start_date, current_date)),
         share_pct = null, joint_no_split = false
   where t.animal_id = c.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_name is null
     and not exists (select 1 from horsegpt.change_shares(p_change) l where (l.joint_no_split or l.share_pct > 0)
                     and ((l.party_profile_id is null and l.party_user_id = t.party_user_id) or l.party_profile_id = t.party_profile_id));
  -- the owner on record who now holds everything through a business keeps the horse's page with a share of 0
  update horsegpt.animal_ties t set share_pct = 0, joint_no_split = false
   where t.animal_id = c.animal_id and t.role = 'owner' and t.party_user_id = v_owner and t.status = 'active'
     and not exists (select 1 from horsegpt.change_shares(p_change) l where l.party_user_id = v_owner and l.party_profile_id is null);
  for ln in select * from horsegpt.change_shares(p_change) l where l.joint_no_split or l.share_pct > 0 loop
    if ln.party_user_id = v_owner and ln.party_profile_id is null then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'owner' and t.party_user_id = v_owner and t.status = 'active';
    elsif exists (select 1 from horsegpt.animal_ties t where t.animal_id = c.animal_id and t.role = 'co_owner'
                  and ((ln.party_profile_id is null and t.party_user_id = ln.party_user_id) or t.party_profile_id = ln.party_profile_id)
                  and t.status = 'active') then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'co_owner' and t.status = 'active'
         and ((ln.party_profile_id is null and t.party_user_id = ln.party_user_id) or t.party_profile_id = ln.party_profile_id);
    else
      insert into horsegpt.animal_ties (animal_id, party_user_id, party_profile_id, role, permission, status, start_date, source, source_ref,
                                        created_by, responded_at, share_pct, joint_no_split)
      values (c.animal_id, case when ln.party_profile_id is null then ln.party_user_id end, ln.party_profile_id, 'co_owner', 'edit', 'active', coalesce(c.date_of_sale, current_date), 'transfer',
              p_change::text, c.created_by, now(), ln.share_pct, ln.joint_no_split);
    end if;
  end loop;
  update horsegpt.ownership_changes set status = 'done', decided_at = now() where id = p_change;
  return 'done';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.lease_offer(p_animal uuid, p_lessee uuid DEFAULT NULL::uuid, p_lessee_name text DEFAULT NULL::text, p_kind text DEFAULT 'show'::text, p_starts_on date DEFAULT NULL::date, p_ends_on date DEFAULT NULL::date, p_association text DEFAULT NULL::text, p_points_to text DEFAULT NULL::text, p_money_to text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.can_manage_animal(p_animal) then
    raise exception 'HG_NOT_ALLOWED: only the owner or managers offer a lease' using errcode = '42501';
  end if;
  if num_nonnulls(p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), '')) <> 1 then
    raise exception 'HG_BAD_PARTY: a member or a name' using errcode = '22023';
  end if;
  if p_lessee is not null and not horsegpt.is_account(p_lessee) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.animal_leases l where l.animal_id = p_animal and l.status = 'active'
             and coalesce(l.association, '') = coalesce(p_association, '') and coalesce(l.kind, '') = coalesce(p_kind, 'show')) then
    raise exception 'HG_LEASE_ACTIVE: this horse already has that kind of lease' using errcode = '22023';
  end if;
  insert into horsegpt.animal_leases (animal_id, lessee_user_id, lessee_name, kind, association, starts_on, ends_on, points_to,
                                      money_to, status, created_by)
  values (p_animal, p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), ''), coalesce(p_kind, 'show'), p_association,
          coalesce(p_starts_on, current_date), p_ends_on, p_points_to, p_money_to,
          case when p_lessee is null then 'active' else 'offered' end, (select auth.uid()))
  returning id into v_id;
  if p_lessee is not null then
    perform horsegpt.notify(p_lessee, 'horses', 'lease_offer', 'You were offered a lease', null, '/horses/a-' || p_animal,
                            (select auth.uid()), 'animal', p_animal);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_offer(p_animal uuid, p_to_user uuid DEFAULT NULL::uuid, p_sale_date date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS TABLE(transfer_id uuid, code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_code text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_OWNER_ONLY: only the owner can hand over a horse' using errcode = '42501';
  end if;
  if p_to_user is not null and (p_to_user = v_me or not horsegpt.is_account(p_to_user)) then
    raise exception 'HG_NOT_FOUND: pick another member' using errcode = '22023';
  end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, sale_date, note, created_by)
  values (p_animal, 'offer', v_me, p_to_user, p_sale_date, left(p_note, 1000), v_me)
  returning id into v_id;
  if p_to_user is null then
    v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
    insert into horsegpt_lockbox.transfer_codes (transfer_id, code_hash)
    values (v_id, encode(extensions.digest(v_code, 'sha256'), 'hex'));
  end if;
  perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being sold. It needs your answer', null, '/needs-you', v_me, 'animal', p_animal)
  from horsegpt.sale_signers(p_animal, v_me, p_to_user) s(signer);
  return query select v_id, v_code;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_respond(p_transfer uuid, p_accept boolean, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if not found or t.status <> 'pending' then raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = t.animal_id;
  if (t.kind = 'offer' or t.buyer_yes_at is not null) and v_owner = t.from_user and t.to_user is distinct from v_me
     and exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer = v_me) then
    if not coalesce(p_accept, false) then
      update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
      return 'declined';
    end if;
    update horsegpt.animal_transfers set owners_yes = array(select distinct unnest(owners_yes || v_me)) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if (t.kind = 'offer' and t.to_user is distinct from v_me) or (t.kind = 'claim' and v_owner is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501';
  end if;
  if t.kind = 'offer' and v_owner is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    raise exception 'HG_STALE: the horse changed hands since this offer' using errcode = '22023';
  end if;
  if t.kind = 'offer' and p_accept then
    update horsegpt.animal_transfers set buyer_yes_at = now(), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if p_accept then
    -- The owner says a claim is right. That hands the horse over like a sale does, so the co-owners are asked as well.
    if t.buyer_yes_at is null then
      perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being handed over. It needs your answer', null, '/needs-you', v_me, 'animal', t.animal_id)
      from horsegpt.sale_signers(t.animal_id, v_me, t.to_user) s(signer);
    end if;
    update horsegpt.animal_transfers set from_user = v_me, buyer_yes_at = coalesce(buyer_yes_at, now()), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
  return 'declined';
end $function$;

-- The owner can take back a yes to a claim while the co-owners are still being asked.
CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_cancel(p_transfer uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update horsegpt.animal_transfers set status = 'cancelled', decided_at = now()
   where id = p_transfer and status = 'pending'
     and (created_by = (select auth.uid()) or (kind = 'claim' and buyer_yes_at is not null and from_user = (select auth.uid())));
  if not found then raise exception 'HG_NOT_PENDING: nothing to cancel' using errcode = '22023'; end if;
end $function$;

-- One member by their number, however short, for picking a buyer or an owner. The same people as in the name search: open accounts,
-- nobody blocked, and nobody under 18 unless they are connected.
create function horsegpt.member_by_number(p_no bigint)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select c.* from horsegpt.accounts a cross join lateral horsegpt.member_card(a.user_id) c
  where horsegpt.is_member() and a.member_no = p_no and a.status = 'active' and a.user_id <> (select auth.uid()) and not horsegpt.blocked_either(a.user_id)
    and (a.adult_on is null or a.adult_on <= current_date or horsegpt.is_connected((select auth.uid()), a.user_id));
$$;
revoke all on function horsegpt.member_by_number(bigint) from public, anon, authenticated;
grant execute on function horsegpt.member_by_number(bigint) to authenticated;

CREATE OR REPLACE FUNCTION horsegpt.animal_claim_with_code(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select tr.* into t from horsegpt_lockbox.transfer_codes c join horsegpt.animal_transfers tr on tr.id = c.transfer_id
   where c.code_hash = encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex') and c.used_at is null
   for update of tr;
  if not found or t.status <> 'pending' or t.kind <> 'offer' then
    raise exception 'HG_BAD_CODE: that code is used, cancelled or wrong' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = t.animal_id and a.owner_id = t.from_user) then
    raise exception 'HG_BAD_CODE: the horse changed hands since this code was made' using errcode = '22023';
  end if;
  if t.from_user = v_me then raise exception 'HG_ALREADY_OWNER: this horse is already yours' using errcode = '22023'; end if;
  update horsegpt_lockbox.transfer_codes set used_at = now() where transfer_id = t.id;
  update horsegpt.animal_transfers set to_user = v_me, buyer_yes_at = now() where id = t.id;
  perform horsegpt.sale_finish(t.id);
  return t.animal_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt._animal_do_transfer(p_animal uuid, p_to uuid, p_date date, p_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_old uuid; v_date date := coalesce(p_date, current_date);
  v_share numeric; v_joint boolean; v_mine numeric; v_shared boolean;
begin
  select owner_id into v_old from horsegpt.animals where id = p_animal for update;
  if not found then raise exception 'HG_NOT_FOUND: horse not found' using errcode = '22023'; end if;
  if v_old = p_to then return; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_to and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER: the new owner must be an active member' using errcode = '22023';
  end if;
  perform set_config('horsegpt.allow_transfer', 'on', true);
  perform set_config('horsegpt.change_source', 'transfer', true);
  perform set_config('horsegpt.change_ref', coalesce(p_ref, ''), true);
  update horsegpt.animals set owner_id = p_to, farm_id = null, photo_path = null, sale_status = 'not_for_sale' where id = p_animal;
  -- Co-owners who are still on the horse keep their shares. The new owner takes over the old owner's, with their own share if they had one.
  -- The old owner's part can also sit with a business page of theirs.
  select sum(t.share_pct), bool_or(t.joint_no_split) into v_share, v_joint from horsegpt.animal_ties t
   where t.animal_id = p_animal and t.role in ('owner', 'co_owner') and t.status = 'active' and horsegpt.share_signer(t.party_profile_id, t.party_user_id) = v_old;
  select t.share_pct into v_mine from horsegpt.animal_ties t
   where t.animal_id = p_animal and t.role = 'co_owner' and t.party_user_id = p_to and t.status = 'active' limit 1;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_date), v_date)
   where animal_id = p_animal and status = 'active'
     and ((role in ('owner', 'co_owner') and horsegpt.share_signer(party_profile_id, party_user_id) = v_old) or (role = 'co_owner' and party_user_id = p_to));
  v_shared := exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_animal and t.role = 'co_owner' and t.status = 'active' and t.party_name is null);
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, source_ref, created_by, responded_at, share_pct, joint_no_split)
  values (p_animal, p_to, 'owner', 'manage', 'active', v_date, 'transfer', p_ref, p_to, now(),
          case when v_shared then v_share + coalesce(v_mine, 0) end, v_shared and coalesce(v_joint, false));
  perform set_config('horsegpt.allow_transfer', 'off', true);
  perform set_config('horsegpt.change_source', '', true);
  perform set_config('horsegpt.change_ref', '', true);
end $function$;

-- A waiting share change was written for the owner of that day. When the horse gets another owner, by any route, it is over.
create function horsegpt.owner_change_over() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where animal_id = new.id and status = 'waiting';
  return null;
end $$;
create trigger animals_owner_change_over after update of owner_id on horsegpt.animals
  for each row when (old.owner_id is distinct from new.owner_id) execute function horsegpt.owner_change_over();
-- The same when a business page that is on the list is deleted: its line goes with it, and the rest was agreed with that line there.
create function horsegpt.owner_change_page_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.ownership_changes c set status = 'cancelled', decided_at = now()
   where c.status = 'waiting' and exists (select 1 from horsegpt.change_shares(c.id) s where s.party_profile_id = old.id);
  return old;
end $$;
create trigger profiles_owner_change_page_gone before delete on horsegpt.profiles
  for each row execute function horsegpt.owner_change_page_gone();
revoke all on function horsegpt.owner_change_over(), horsegpt.owner_change_page_gone() from public, anon, authenticated;
