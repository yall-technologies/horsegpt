-- HorsePages: every page a member runs in one list, a short address they pick for each, and finding anybody's page by name.
-- An old address keeps working and sends people to the new one. Changes no page, horse or listing that exists today.
-- It also closes the door behind the old "List a HorsePage" form, whose pages the new list can't show. The function itself stays, because
-- the live database step refuses to drop anything. Nobody writes in the address book by hand any more, so every address passes the rules below.
-- Undo: web/supabase/undo/UNDO_20261226155000_horsegpt_page_addresses.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('page_addresses_per_day', '10'::jsonb, false, false, 'How many new short addresses one member can pick for their pages in a day.', 'integer', 1, 200, false, 'New page addresses a day', 'Directory', 'addresses'),
  ('page_addresses_kept', '10'::jsonb, false, false, 'How many short addresses, old ones that still work included, one page can hold.', 'integer', 1, 100, false, 'Addresses one page can hold', 'Directory', 'addresses')
on conflict (key) do nothing;
-- The words no address may have, for Admin to change. A word counts by itself; *word* counts anywhere, through dashes and with 0 for o, 1 for i and so on.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, max_length, nullable, label, category) values
  ('page_address_words', to_jsonb('*horsegpt*, *yallscash*, *yallsai*, *yallspay*, admin, administrator, moderator, helpdesk, help-desk, support-team, support-desk, support-staff, customer-support, member-support, tech-support, official-support, soporte-tecnico, *fuck*, *nigger*, *faggot*, *asshole*, *pendej*, *chingad*, nigga, shit, bullshit, shitty, cunt, bitch, whore, slut, pussy, dickhead, porn, porno, rapist, nazi, kkk, puta, puto, putas, putos, mierda, culero, verga, maricon, joto'::text),
   false, false, 'Words a short page address may not have, split by commas. A word counts by itself. *word* counts anywhere in the address.', 'text', 4000, false, 'Words kept out of addresses', 'Directory')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'horsepages', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'page_address_words'
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'horsepages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('page_addresses_per_day', 'page_addresses_kept')
on conflict (key) do nothing;

-- Stops with a code the screen turns into plain words.
create or replace function horsegpt.biz_need(p_ok boolean, p_code text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if not coalesce(p_ok, false) then raise exception '%', p_code using errcode = case when p_code in ('HG_NOT_YOURS', 'HG_SIGN_IN', 'HG_ADULTS') then '42501' when p_code like '%LIMIT%' then '54000' else '22023' end; end if;
end $$;
-- True when the member runs this claimed page: its owner, somebody acting for them, or an active admin of its team.
create or replace function horsegpt.runs_business(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.profiles p where p.id = p_page and not p.is_minor and p.claim_status in ('claimed', 'verified')
    and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id)
      or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id and m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'admin')));
$$;
revoke all on function horsegpt.biz_need(boolean, text) from public, anon, authenticated;
revoke all on function horsegpt.runs_business(uuid) from public, anon;
grant execute on function horsegpt.runs_business(uuid) to authenticated;

-- Small letters, numbers and dashes, with accents taken off: Rancho Peña is rancho-pena. The same as normalizeSlug in the app.
create or replace function horsegpt.page_address_tidy(p_words text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(regexp_replace(normalize(left(coalesce(p_words, ''), 500), NFKD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', '-', 'g'), '-');
$$;
-- True when a tidied address has a word from the Admin list.
create or replace function horsegpt.page_address_refused(p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  with list as (select btrim(w) as raw, translate(horsegpt.page_address_tidy(w), '013457', 'oieast') as word
      from horsegpt.system_settings s, unnest(string_to_array(s.value #>> '{}', ',')) w where s.key = 'page_address_words'),
  asked as (select translate(p_slug, '013457', 'oieast') as t)
  select exists (select 1 from list l, asked a where char_length(l.word) >= 2 and case when l.raw like '*%*'
    then strpos(replace(a.t, '-', ''), replace(l.word, '-', '')) > 0 else strpos('-' || a.t || '-', '-' || l.word || '-') > 0 end);
$$;

-- The register's row for a page or horse I run, or nothing. Nobody under 18 picks an address, and nobody picks one for a page or horse
-- of theirs: a name in an address points at them.
create or replace function horsegpt.horsepage_mine(p_kind text, p_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select t.thing_uuid from ident.things t
   where t.home_key = p_id::text and t.merged_into is null and (select auth.uid()) is not null and not horsegpt.is_minor_account((select auth.uid()))
     and ((p_kind = 'horse' and t.home_table = 'horsegpt.animals' and p_id <> all (horsegpt.my_merged_copies())
           and exists (select 1 from horsegpt.animals a where a.id = p_id and a.owner_id = (select auth.uid())))
       or (p_kind = 'page' and t.home_table = 'horsegpt.profiles' and horsegpt.runs_business(p_id)
           and exists (select 1 from horsegpt.profiles p where p.id = p_id and not horsegpt.is_minor_account(p.owner_id))));
$$;

-- The register's rows whose addresses lead to this page or horse: its own, and those of copies put together with it.
create or replace function core.address_things(p_kind text, p_id uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  with recursive same (id) as (select p_id union select m.copy_id from same s join horsegpt.horse_merges m on m.kept_id = s.id and m.undone_at is null where p_kind = 'horse')
  select coalesce(array_agg(t.thing_uuid), '{}') from same s join ident.things t on t.home_key = s.id::text
   and t.home_table = case p_kind when 'horse' then 'horsegpt.animals' when 'page' then 'horsegpt.profiles' end;
$$;

-- Picks a short address. The words are the member's own, tidied. Every new one is written down under the person who picked it, and the day's limit counts those.
create or replace function horsegpt.horsepage_address(p_kind text, p_id uuid, p_address text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_thing uuid; v_all uuid[]; v_slug text; v_hit core.slug_history%rowtype; v_again boolean := false; v_taken boolean;
begin
  perform horsegpt.biz_need(v_me is not null and horsegpt.is_member(), 'HG_SIGN_IN');
  v_thing := horsegpt.horsepage_mine(p_kind, p_id);
  perform horsegpt.biz_need(v_thing is not null, 'HG_NOT_YOURS');
  v_slug := horsegpt.page_address_tidy(p_address);
  perform horsegpt.biz_need(char_length(v_slug) between 3 and 60 and v_slug not in
    ('admin', 'api', 'studio', 'login', 'sign-in', 'join', 'claim', 'settings', 'feed', 'corral', 'pay', 'wallet', 'apps', 'chat', 'horsegpt', 'support', 'staff', 'help'), 'HG_BAD_ADDRESS');
  perform horsegpt.biz_need(not horsegpt.page_address_refused(v_slug), 'HG_ADDRESS_WORDS');
  perform pg_advisory_xact_lock(hashtextextended('page_address:' || v_slug, 0));
  perform pg_advisory_xact_lock(hashtextextended('page_address_by:' || v_me::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('page_address_of:' || p_id::text, 0));
  v_all := core.address_things(p_kind, p_id);
  select h.* into v_hit from core.slug_history h where h.namespace = p_kind and h.slug = v_slug;
  -- A deleted page's address goes back only to the person who picked it, so an old printed code never opens a stranger's page.
  if v_hit.id is not null and v_hit.thing_uuid <> all (v_all) then
    v_again := v_hit.thing_uuid <> '00000000-0000-0000-0000-000000000000'
      and not exists (select 1 from ident.things t where t.thing_uuid = v_hit.thing_uuid and (t.home_table not in ('horsegpt.profiles', 'horsegpt.animals')
        or exists (select 1 from horsegpt.profiles p where p.id::text = t.home_key) or exists (select 1 from horsegpt.animals a where a.id::text = t.home_key)))
      and v_me = (select l.actor from horsegpt.audit_log l where l.action = 'page_address.pick' and l.target_kind = p_kind and l.target_id = v_slug order by l.at desc limit 1);
  end if;
  v_taken := (v_hit.id is not null and v_hit.thing_uuid <> all (v_all) and not coalesce(v_again, false))
    or (p_kind = 'page' and exists (select 1 from horsegpt.profiles p where p.slug = v_slug and p.id <> p_id));
  perform horsegpt.biz_need(not v_taken, 'HG_ADDRESS_TAKEN');
  if v_hit.is_current and v_hit.thing_uuid = any (v_all) then return v_slug; end if;
  if v_hit.id is null or v_again then
    perform horsegpt.biz_need((select count(*) from horsegpt.audit_log l where l.actor = v_me and l.at > now() - interval '1 day' and l.action = 'page_address.pick')
      < horsegpt.setting_int('page_addresses_per_day', 10), 'HG_ADDRESS_LIMIT');
    perform horsegpt.biz_need((select count(*) from core.slug_history h where h.thing_uuid = any (v_all)) < horsegpt.setting_int('page_addresses_kept', 10), 'HG_ADDRESS_FULL');
    perform horsegpt.audit_write('page_address.pick', p_kind, v_slug, null, jsonb_build_object('id', p_id), null);
  end if;
  update core.slug_history h set is_current = false where h.namespace = p_kind and h.thing_uuid = any (v_all) and h.is_current;
  if v_hit.id is null then insert into core.slug_history (thing_uuid, namespace, slug, is_current) values (v_thing, p_kind, v_slug, true);
  else update core.slug_history h set is_current = true, thing_uuid = case when v_again then v_thing else h.thing_uuid end where h.id = v_hit.id; end if;
  return v_slug;
end $$;

-- Staff take an address away. It opens nothing from then on and nobody can pick it again: it stays in the book under no page at all.
create or replace function horsegpt.admin_page_address_remove(p_kind text, p_address text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_slug text := horsegpt.page_address_tidy(p_address); v_was uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can take an address away' using errcode = '42501'; end if;
  perform horsegpt.biz_need(char_length(btrim(coalesce(p_reason, ''))) >= horsegpt.audit_reason_min(), 'HG_REASON');
  perform pg_advisory_xact_lock(hashtextextended('page_address:' || v_slug, 0));
  select h.thing_uuid into v_was from core.slug_history h where h.namespace = p_kind and h.slug = v_slug and p_kind in ('page', 'horse')
     and h.thing_uuid <> '00000000-0000-0000-0000-000000000000' for update;
  perform horsegpt.biz_need(v_was is not null, 'HG_NOT_FOUND');
  update core.slug_history h set thing_uuid = '00000000-0000-0000-0000-000000000000', is_current = false where h.namespace = p_kind and h.slug = v_slug;
  perform horsegpt.audit_write('page_address.remove', p_kind, v_slug, jsonb_build_object('thing', v_was), null, p_reason);
  return v_slug;
end $$;

-- Every page and horse I run. "old" are the addresses that still send people here. "fixed" is one I can't pick an address for.
create or replace function horsegpt.my_horsepages()
returns table (kind text, id uuid, name text, sort_of text, place text, seen_by text, slug text, address text, old text[], fixed boolean)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select 'page' as kind, p.id, p.name, p.kind::text as sort_of, nullif(concat_ws(', ', p.city, p.state), '') as place, p.audience as seen_by, p.slug
      from horsegpt.profiles p where (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id) or horsegpt.is_team_admin(p.id)) and p.hidden_at is null and p.claim_status <> 'unclaimed'
    union all
    select 'horse', a.id, coalesce(nullif(a.barn_name, ''), a.name), 'horse', case when a.barn_name <> a.name then a.name end, a.audience, null
      from horsegpt.animals a where a.owner_id = (select auth.uid()) and a.hidden_at is null and a.id <> all (horsegpt.my_merged_copies())),
  shown as (select m.*, core.address_things(m.kind, m.id) as things, horsegpt.horsepage_mine(m.kind, m.id) as own from mine m order by m.kind desc, lower(m.name) limit 500)
  select m.kind, m.id, m.name, m.sort_of, m.place, m.seen_by, m.slug, b.slugs[1], coalesce(b.slugs[2:], '{}'), m.own is null
    from shown m left join lateral (select array_agg(h.slug order by h.is_current desc, h.thing_uuid = m.own desc nulls last, h.created_at desc) as slugs
      from core.slug_history h where h.thing_uuid = any (m.things) and h.namespace = m.kind) b on true
   order by m.kind desc, lower(m.name);
$$;

-- Which page or horse an address belongs to, for the function below only. It tells nobody anything by itself: the app can't call this schema.
create or replace function core.address_home(p_kind text, p_slug text)
returns uuid language sql stable security definer set search_path = '' as $$
  with recursive thing (u, next, depth) as (
    select t.thing_uuid, t.merged_into, 0 from core.slug_history h join ident.things t on t.thing_uuid = h.thing_uuid where h.namespace = p_kind and h.slug = p_slug
    union all select t.thing_uuid, t.merged_into, c.depth + 1 from thing c join ident.things t on t.thing_uuid = c.next where c.depth < 10),
  home as (select t.home_key::uuid as id from thing c join ident.things t on t.thing_uuid = c.u
    where c.next is null and t.home_table = case p_kind when 'horse' then 'horsegpt.animals' when 'page' then 'horsegpt.profiles' end),
  kept (id, depth) as (select h.id, 0 from home h
    union all select m.kept_id, k.depth + 1 from kept k join horsegpt.horse_merges m on m.copy_id = k.id and m.undone_at is null where p_kind = 'horse' and k.depth < 10)
  select k.id from kept k order by k.depth desc limit 1;
$$;
-- Where a short address leads: a page's own address, or a horse's number. Runs as the person asking, so it answers exactly the people
-- the page itself opens for: the team of a team page, or the vet a private horse is shared with, and nobody else.
create or replace function horsegpt.horsepage_home(p_kind text, p_address text)
returns table (kind text, ref text) language sql stable security invoker set search_path = '' as $$
  select 'page', p.slug from horsegpt.profiles p where p_kind = 'page' and p.id = (select core.address_home('page', horsegpt.page_address_tidy(p_address)))
  union all
  select 'horse', a.id::text from horsegpt.animals a where p_kind = 'horse' and a.id = (select core.address_home('horse', horsegpt.page_address_tidy(p_address)));
$$;

-- Anybody's page by name or town. Runs as the member asking, so each page's own rule decides who finds it.
create or replace function horsegpt.horsepages_find(p_q text)
returns table (kind text, id uuid, name text, sort_of text, place text, ref text, thing uuid, claimed boolean)
language sql stable security invoker set search_path = '' as $$
  with typed as (select btrim(replace(replace(coalesce(p_q, ''), '%', ''), '_', '')) as t), ask as (select '%' || t || '%' as w from typed where char_length(t) >= 2),
  found as (
    select 'page' as kind, p.id, p.name, p.kind::text as sort_of, nullif(concat_ws(', ', p.city, p.state), '') as place, p.slug as ref, 'horsegpt.profiles' as home, p.claim_status not in ('unclaimed', 'pending') as claimed
      from horsegpt.profiles p, ask where p.name ilike ask.w or p.city ilike ask.w
    union all
    select 'horse', a.id, a.name, 'horse', nullif(concat_ws(' · ', a.barn_name, a.breed), ''), a.id::text, 'horsegpt.animals', a.claim_status = 'claimed'
      from horsegpt.animals a, ask where a.name ilike ask.w or a.barn_name ilike ask.w)
  select f.kind, f.id, f.name, f.sort_of, f.place, f.ref, t.thing_uuid, f.claimed
    from found f left join ident.things t on t.home_table = f.home and t.home_key = f.id::text and t.merged_into is null
   order by f.claimed desc, lower(f.name) limit 40;
$$;

revoke all on function horsegpt.page_address_tidy(text), horsegpt.page_address_refused(text), horsegpt.horsepage_mine(text, uuid), horsegpt.horsepage_address(text, uuid, text),
  horsegpt.admin_page_address_remove(text, text, text), horsegpt.my_horsepages(), horsegpt.horsepage_home(text, text), horsegpt.horsepages_find(text),
  core.address_things(text, uuid), core.address_home(text, text) from public, anon, authenticated;
grant execute on function horsegpt.page_address_tidy(text), horsegpt.horsepage_address(text, uuid, text), horsegpt.admin_page_address_remove(text, text, text),
  horsegpt.my_horsepages(), horsegpt.horsepage_home(text, text), horsegpt.horsepages_find(text), core.address_home(text, text) to authenticated;

-- An owner could write rows straight into the address book, past every rule above.
revoke insert, update on core.slug_history from authenticated;

-- The old form is gone. Nobody can make a page the new list doesn't show.
revoke all on function horsegpt.horsepages_publish(text, text, text) from public, anon, authenticated;
