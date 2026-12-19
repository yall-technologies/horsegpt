-- My Horses (StableBook) change file E5: one read for every horse field, the public card and search, the member
-- card, chip lookup, and safe-to-repeat offline sends (spec 6.8 as changed by the Dec 19 visibility rule, Section 7;
-- build package W9).
--   1. Each horse field group has its owner setting (Public, Members, Team, Only me) with the starting default in
--      Admin Studio (visibility_defaults), all Public except chip, brand, tattoo, passport and UELN numbers (Team,
--      Kinnon's lockbox rule). horse_fields(horse) is the one read: it returns each group only to whoever its setting
--      allows, for visitors, members, screens, exports, search and AI alike. Minors' names follow the minor rule.
--   2. public_horse_card(horse) for visitors and members_horse_card(horse) for members are that read;
--      public_horse_search(words) finds Public horses by name.
--   3. find_by_chip(number): the horse when its ids are Public; otherwise only "a horse with that chip is on
--      HorseGPT" and a way to tell the owner. Members only, limited by chip_lookup_per_hour, logged without the number.
--   4. sync_ops: every offline send carries an id made on the phone; a repeat returns the first answer.
-- Undo: undo/UNDO_20261219144000_horsegpt_my_horses_public.sql (drops the new functions, policies, settings and
-- switch; the new visibility rows, chip_lookups and sync_ops stay unused).
-- Touches horsegpt only (reads horsegpt_lockbox.animal_identifiers inside the one read). Nothing in mail, fleet_ops
-- or yalls_id.

insert into horsegpt.visibility_defaults (key, label, applies_to, default_audience) values
  ('identity', 'Name, breed, sex, colour and foal year', 'horse_field', 'public'),
  ('markings', 'Markings', 'horse_field', 'public'),
  ('registration', 'Registration number', 'horse_field', 'public'),
  ('pedigree', 'Sire and dam', 'horse_field', 'public'),
  ('photo', 'Cover photo', 'horse_field', 'public'),
  ('people', 'Owners and people', 'horse_field', 'public'),
  ('sale', 'For sale or lease', 'horse_field', 'public'),
  ('ids', 'Chip, brand, tattoo, passport and UELN numbers', 'horse_field', 'team')
on conflict (key) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('chip_lookup_per_hour', '20'::jsonb, false, true, 'How many chip lookups one member can make in an hour.',
   'integer', 1, 500, false, 'Chip lookups per hour', 'My Horses', 'lookups'),
  ('public_search_most_shown', '20'::jsonb, false, true, 'How many horses one public search shows.',
   'integer', 5, 100, false, 'Public search results', 'My Horses', 'horses'),
  ('sync_ops_keep_days', '30'::jsonb, false, true, 'How long the answer to an offline send is kept so a repeat gets the same answer.',
   'integer', 1, 365, false, 'Offline send memory', 'My Horses', 'days')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_public_card_on', true, true, 'My Horses: off closes the public horse card and public search to visitors (members still see member cards).')
on conflict (key) do nothing;

-- Whether the caller may see this group of this horse. Unclaimed sire and dam pages are public by default too.
create function horsegpt.horse_group_ok(p_animal uuid, p_group text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_field_allowed(p_animal, p_group)
      or (horsegpt.horse_field_audience(p_animal, p_group) = 'public' and exists (
            select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id is null and a.unclaimed_since is not null
              and a.audience = 'public' and a.hidden_at is null));
$$;
alter function horsegpt.horse_group_ok(uuid, text) owner to postgres;
revoke all on function horsegpt.horse_group_ok(uuid, text) from public;
grant execute on function horsegpt.horse_group_ok(uuid, text) to anon, authenticated, service_role;

-- 1. The one read. Null when the caller may not see the horse at all.
create function horsegpt.horse_fields(p_animal uuid) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare a horsegpt.animals; v_me uuid := (select auth.uid()); o jsonb;
begin
  select * into a from horsegpt.animals x where x.id = p_animal and x.hidden_at is null;
  if not found then return null; end if;
  if v_me is null and not coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_public_card_on'), false) then
    return null;
  end if;
  if not horsegpt.horse_group_ok(p_animal, 'identity') then return null; end if;
  o := jsonb_build_object('id', a.id, 'unclaimed', a.owner_id is null, 'name', a.name, 'barn_name', a.barn_name, 'species', a.species,
         'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year, 'foaled_on', a.foaled_on, 'jobs', a.jobs);
  if horsegpt.horse_group_ok(p_animal, 'markings') then o := o || jsonb_build_object('markings', a.markings); end if;
  if horsegpt.horse_group_ok(p_animal, 'registration') then o := o || jsonb_build_object('registry_ref', a.registry_ref); end if;
  if horsegpt.horse_group_ok(p_animal, 'photo') then o := o || jsonb_build_object('photo_path', a.photo_path); end if;
  if horsegpt.horse_group_ok(p_animal, 'sale') then o := o || jsonb_build_object('sale_status', a.sale_status); end if;
  if horsegpt.horse_group_ok(p_animal, 'place') then
    o := o || jsonb_build_object('place', (select jsonb_strip_nulls(jsonb_build_object('page', p.name, 'page_id', p.id, 'text', a.lives_at_text))
                                            from (select 1) one left join horsegpt.profiles p on p.id = a.lives_at_profile_id));
  end if;
  if horsegpt.horse_group_ok(p_animal, 'pedigree') then
    o := o || jsonb_build_object('pedigree', coalesce((select jsonb_agg(jsonb_build_object('side', g.side, 'name', coalesce(pa.name, g.parent_name),
                 'id', case when pa.id is not null and horsegpt.horse_group_ok(pa.id, 'identity') then pa.id end) order by g.side)
               from horsegpt.animal_parentage g left join horsegpt.animals pa on pa.id = g.parent_animal_id and pa.hidden_at is null
               where g.animal_id = p_animal and g.side in ('sire', 'dam')), '[]'::jsonb));
  end if;
  if horsegpt.horse_group_ok(p_animal, 'people') then
    o := o || jsonb_build_object('people', coalesce((select jsonb_agg(jsonb_build_object('role', t.role,
                 'name', case when t.party_user_id is not null then
                                case when ac.adult_on > current_date and (v_me is null or not horsegpt.is_connected(v_me, t.party_user_id))
                                     then 'Young rider ' || horsegpt.initials(ac.first_name, ac.last_name)
                                     else horsegpt.display_name(t.party_user_id) end
                              else coalesce(p.name, t.party_name) end) order by t.created_at)
               from horsegpt.animal_ties t left join horsegpt.accounts ac on ac.user_id = t.party_user_id
               left join horsegpt.profiles p on p.id = t.party_profile_id
               where t.animal_id = p_animal and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
                 and t.visibility = 'members' and t.role not in ('lives_at', 'standing_location')), '[]'::jsonb));
  end if;
  if horsegpt.horse_group_ok(p_animal, 'ids') then
    o := o || jsonb_build_object('ids', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'registry', i.registry, 'value', i.value) order by i.kind)
               from horsegpt_lockbox.animal_identifiers i where i.animal_id = p_animal), '[]'::jsonb));
  end if;
  return o;
end $$;
alter function horsegpt.horse_fields(uuid) owner to postgres;
revoke all on function horsegpt.horse_fields(uuid) from public;
grant execute on function horsegpt.horse_fields(uuid) to anon, authenticated, service_role;

-- 2. The visitor card and the member card are that read; search finds Public horses by name.
create function horsegpt.public_horse_card(p_animal uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_fields(p_animal);
$$;
alter function horsegpt.public_horse_card(uuid) owner to postgres;
revoke all on function horsegpt.public_horse_card(uuid) from public;
grant execute on function horsegpt.public_horse_card(uuid) to anon, authenticated, service_role;

create function horsegpt.members_horse_card(p_animal uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select case when horsegpt.is_member() then horsegpt.horse_fields(p_animal) end;
$$;
alter function horsegpt.members_horse_card(uuid) owner to postgres;
revoke all on function horsegpt.members_horse_card(uuid) from public, anon;
grant execute on function horsegpt.members_horse_card(uuid) to authenticated, service_role;

create function horsegpt.public_horse_search(p_words text)
  returns table (id uuid, name text, barn_name text, breed text, sex text, foal_year integer, unclaimed boolean)
  language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.breed, a.sex, a.foal_year, a.owner_id is null
  from horsegpt.animals a
  where char_length(btrim(coalesce(p_words, ''))) >= 2 and a.hidden_at is null and a.audience = 'public'
    and ((select auth.uid()) is not null or coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_public_card_on'), false))
    and (horsegpt.word_fold(a.name) like '%' || horsegpt.word_fold(p_words) || '%'
         or horsegpt.word_fold(coalesce(a.barn_name, '')) like '%' || horsegpt.word_fold(p_words) || '%')
    and horsegpt.horse_field_audience(a.id, 'identity') = 'public'
    and (a.owner_id is null or horsegpt.public_owner_ok(a.owner_id))
  order by extensions.similarity(horsegpt.word_fold(a.name), horsegpt.word_fold(p_words)) desc, a.name
  limit horsegpt.setting_int('public_search_most_shown');
$$;
alter function horsegpt.public_horse_search(text) owner to postgres;
revoke all on function horsegpt.public_horse_search(text) from public;
grant execute on function horsegpt.public_horse_search(text) to anon, authenticated, service_role;

-- 3. Chip lookup.
create table if not exists horsegpt.chip_lookups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  found boolean not null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  owner_told_at timestamptz,
  at timestamptz not null default now()
);
create index if not exists chip_lookups_user_at on horsegpt.chip_lookups (user_id, at desc);
alter table horsegpt.chip_lookups enable row level security;

create function horsegpt.find_by_chip(p_number text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_norm text := upper(regexp_replace(coalesce(p_number, ''), '[^0-9A-Za-z]', '', 'g'));
        v_animal uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_norm) < 6 then raise exception 'HG_BAD_CHIP' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.chip_lookups c where c.user_id = v_me and c.at > now() - interval '1 hour')
     >= horsegpt.setting_int('chip_lookup_per_hour') then
    raise exception 'HG_RATE_LIMIT' using errcode = '54000';
  end if;
  select i.animal_id into v_animal from horsegpt_lockbox.animal_identifiers i
   join horsegpt.animals a on a.id = i.animal_id and a.hidden_at is null
   where i.kind = 'microchip' and upper(regexp_replace(i.value, '[^0-9A-Za-z]', '', 'g')) = v_norm limit 1;
  insert into horsegpt.chip_lookups (user_id, found, animal_id) values (v_me, v_animal is not null, v_animal) returning id into v_id;
  if v_animal is null then return jsonb_build_object('found', false); end if;
  return jsonb_build_object('found', true, 'lookup', v_id,
    'horse', case when horsegpt.horse_group_ok(v_animal, 'ids') then v_animal end);
end $$;
alter function horsegpt.find_by_chip(text) owner to postgres;
revoke all on function horsegpt.find_by_chip(text) from public, anon;
grant execute on function horsegpt.find_by_chip(text) to authenticated, service_role;

-- Tell the owner (the event is sent by the outbox at join-up); once per lookup. The finder's own words only.
create function horsegpt.chip_tell_owner(p_lookup uuid, p_note text) returns void
  language plpgsql security definer set search_path = '' as $$
declare c horsegpt.chip_lookups;
begin
  select * into c from horsegpt.chip_lookups x where x.id = p_lookup and x.user_id = (select auth.uid()) and x.found and x.owner_told_at is null;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.chip_lookups set owner_told_at = now() where id = c.id;
  insert into horsegpt.my_horses_events (kind, ref_kind, ref_id, payload)
  values ('horse.chip_found', 'horse', c.animal_id, jsonb_build_object('finder', c.user_id, 'note', left(btrim(coalesce(p_note, '')), 500)));
end $$;
alter function horsegpt.chip_tell_owner(uuid, text) owner to postgres;
revoke all on function horsegpt.chip_tell_owner(uuid, text) from public, anon;
grant execute on function horsegpt.chip_tell_owner(uuid, text) to authenticated, service_role;

-- 4. Offline sends: the phone makes the id; a repeat gets the first answer.
create table if not exists horsegpt.sync_ops (
  op_id uuid primary key,
  user_id uuid not null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  made_at timestamptz,
  received_at timestamptz not null default now(),
  result jsonb,
  kept_until timestamptz not null
);
create index if not exists sync_ops_kept on horsegpt.sync_ops (kept_until);
alter table horsegpt.sync_ops enable row level security;
create policy sync_ops_own on horsegpt.sync_ops for select to authenticated using (user_id = (select auth.uid()));
grant select on horsegpt.sync_ops to authenticated;

create function horsegpt.sync_op_begin(p_op uuid, p_animal uuid, p_kind text, p_made_at timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.sync_ops;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into s from horsegpt.sync_ops x where x.op_id = p_op;
  if found then
    if s.user_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    return jsonb_build_object('repeat', true, 'result', s.result);
  end if;
  insert into horsegpt.sync_ops (op_id, user_id, animal_id, kind, made_at, kept_until)
  values (p_op, v_me, p_animal, p_kind, p_made_at, now() + make_interval(days => horsegpt.setting_int('sync_ops_keep_days')));
  return jsonb_build_object('repeat', false);
end $$;
alter function horsegpt.sync_op_begin(uuid, uuid, text, timestamptz) owner to postgres;
revoke all on function horsegpt.sync_op_begin(uuid, uuid, text, timestamptz) from public, anon;
grant execute on function horsegpt.sync_op_begin(uuid, uuid, text, timestamptz) to authenticated, service_role;

create function horsegpt.sync_op_finish(p_op uuid, p_result jsonb) returns void
  language sql security definer set search_path = '' as $$
  update horsegpt.sync_ops set result = p_result where op_id = p_op and user_id = (select auth.uid());
$$;
alter function horsegpt.sync_op_finish(uuid, jsonb) owner to postgres;
revoke all on function horsegpt.sync_op_finish(uuid, jsonb) from public, anon;
grant execute on function horsegpt.sync_op_finish(uuid, jsonb) to authenticated, service_role;
