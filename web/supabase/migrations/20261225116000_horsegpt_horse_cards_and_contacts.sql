-- A card for one horse that opens from a link until a day the owner picks, how to reach people who have no account,
-- who follows a horse, and how often its page is opened. Additive.
-- Undo: web/supabase/undo/UNDO_20261225116000_horsegpt_horse_cards_and_contacts.sql
-- A card shows only the parts its maker ticked. Phone numbers and emails stay in the locked part of the database.
create table if not exists horsegpt.horse_cards (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_') check (token ~ '^[A-Za-z0-9_-]{20,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  parts text[] not null default '{}' check (parts <@ array['pedigree', 'milestones', 'results', 'papers', 'numbers']),
  contact_ids uuid[] not null default '{}',
  note text check (char_length(note) <= 500),
  ends_on date not null,
  opens int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  stopped_at timestamptz
);
create index if not exists idx_horse_cards_animal on horsegpt.horse_cards (animal_id, created_at desc);
create index if not exists idx_horse_cards_by on horsegpt.horse_cards (created_by);

create table if not exists horsegpt.horse_views (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  day date not null default current_date,
  opens int not null default 0,
  unique (animal_id, day)
);

create table if not exists horsegpt_lockbox.horse_person_contacts (
  id uuid primary key default gen_random_uuid(),
  tie_id uuid not null, -- the person's line on the horse. No link that deletes: a phone number is never lost with a line.
  for_owner uuid references auth.users (id) on delete set null, -- who had the horse when it was saved. A new owner starts with their own.
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 200),
  saved_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (tie_id, for_owner)
);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_cards_on', 'true'::jsonb, false, true, 'On: owners can make a link to a horse''s card that anyone can open. Off: no card opens.', 'boolean', null, null, null, false, 'Horse cards', 'Horses', null),
  ('horse_cards_max', '20'::jsonb, false, true, 'How many cards one horse can have open at once.', 'integer', 1, 500, null, false, 'Open cards for one horse', 'Horses', 'cards'),
  ('horse_card_days_first', '7'::jsonb, false, true, 'How many days a new card stays open unless its maker picks another day.', 'integer', 1, 365, null, false, 'Days a card stays open', 'Horses', 'days'),
  ('horse_card_days_max', '365'::jsonb, false, true, 'The longest a card can stay open.', 'integer', 1, 3650, null, false, 'Longest a card stays open', 'Horses', 'days'),
  ('horse_card_lines', '10'::jsonb, false, true, 'How many results, and how many milestones, a card shows.', 'integer', 1, 100, null, false, 'Lines on a card', 'Horses', 'lines'),
  ('horse_views_days', '30'::jsonb, false, true, 'How many days back the owner''s count of page visits goes.', 'integer', 1, 365, null, false, 'Days of page visits counted', 'Horses', 'days'),
  ('horse_news_days', '14'::jsonb, false, true, 'How many days back the news from followed horses goes.', 'integer', 1, 365, null, false, 'Days of followed horse news', 'Horses', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else '{}'::jsonb end,
       s.unit, s.label, s.description, case when s.key = 'horse_cards_on' then 'medium' else 'low' end
  from horsegpt.system_settings s
 where s.key in ('horse_cards_on', 'horse_cards_max', 'horse_card_days_first', 'horse_card_days_max', 'horse_card_lines', 'horse_views_days', 'horse_news_days')
on conflict (key) do nothing;

-- A card stands while its maker still manages the horse, themselves or through a page they own.
create or replace function horsegpt.horse_card_stands(p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.horse_cards c where c.id = p_card and horsegpt.horse_held_by(c.animal_id, c.created_by, 3));
$$;

create or replace function horsegpt.horse_card_make(p_animal uuid, p_label text, p_parts text[], p_contacts uuid[], p_note text, p_ends_on date)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_token text; v_contacts uuid[]; v_days int := horsegpt.setting_int('horse_card_days_max', 365); v_most int := horsegpt.setting_int('horse_cards_max', 20);
begin
  if v_me is null or not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner can make a card' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('horse_cards_on') then raise exception 'HG_OFF: cards are switched off' using errcode = '22023'; end if;
  if p_ends_on is null or p_ends_on < current_date or p_ends_on > current_date + v_days then raise exception 'HG_DAY: %', v_days using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_cards:' || p_animal::text, 0));
  if (select count(*) from horsegpt.horse_cards c where c.animal_id = p_animal and c.stopped_at is null and c.ends_on >= current_date and horsegpt.horse_card_stands(c.id)) >= v_most then
    raise exception 'HG_LIMIT: %', v_most using errcode = '54000';
  end if;
  select coalesce(array_agg(c.id), '{}') into v_contacts from horsegpt_lockbox.emergency_contacts c where c.user_id = v_me and c.id = any (coalesce(p_contacts, '{}'));
  insert into horsegpt.horse_cards (animal_id, label, parts, contact_ids, note, ends_on, created_by)
  values (p_animal, btrim(p_label), coalesce(p_parts, '{}'), v_contacts, nullif(btrim(coalesce(p_note, '')), ''), p_ends_on, v_me)
  returning token into v_token;
  if cardinality(v_contacts) > 0 then perform horsegpt.tell_parent_of_numbers(p_animal, 'card', '/card/' || v_token, v_me); end if;
  return v_token;
end $$;

create or replace function horsegpt.horse_card_stop(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.horse_cards c set stopped_at = now() where c.id = p_card and c.stopped_at is null and horsegpt.can_manage_animal(c.animal_id);
  if not found then raise exception 'HG_NOT_FOUND: that card is already closed' using errcode = '22023'; end if;
end $$;

-- What the link shows, signed in or not. Closed, ended, switched-off and unknown links all show nothing.
-- A card stops with its maker: once they no longer manage the horse, it doesn't open.
create or replace function horsegpt.horse_card_open(p_token text, p_count boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_card horsegpt.horse_cards; v_out jsonb; v_lines int := horsegpt.setting_int('horse_card_lines', 10);
begin
  if not horsegpt.horse_switch('horse_cards_on') then return null; end if;
  select c.* into v_card from horsegpt.horse_cards c join horsegpt.animals a on a.id = c.animal_id
   where c.token = p_token and c.stopped_at is null and c.ends_on >= current_date and a.hidden_at is null and horsegpt.horse_card_stands(c.id);
  if v_card.id is null then return null; end if;
  if p_count then update horsegpt.horse_cards set opens = opens + 1 where id = v_card.id; end if;
  select jsonb_build_object(
      'name', a.name, 'barn_name', a.barn_name, 'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year, 'markings', a.markings,
      'label', v_card.label, 'note', v_card.note, 'ends_on', v_card.ends_on, 'parts', to_jsonb(v_card.parts),
      'photo', coalesce((select p.path from horsegpt.animal_photos p where p.animal_id = a.id and p.is_cover limit 1), a.photo_path),
      'contacts', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'relation', c.relation, 'phone', c.phone) order by c.sort), '[]'::jsonb)
                     from horsegpt_lockbox.emergency_contacts c where c.id = any (v_card.contact_ids) and c.user_id = v_card.created_by),
      'sire', case when 'pedigree' = any (v_card.parts) then a.sire end, 'dam', case when 'pedigree' = any (v_card.parts) then a.dam end,
      'milestones', case when 'milestones' = any (v_card.parts) then (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from (
          select x.happened_on, x.kind, x.title from horsegpt.horse_milestones x where x.animal_id = a.id order by x.pinned desc, x.happened_on desc limit v_lines) m) end,
      'results', case when 'results' = any (v_card.parts) then (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
          select e.starts_on, e.name as event, k.name as class, x.place, x.time_text, x.score, x.money_cents from horsegpt.results x
            join horsegpt.events e on e.id = x.event_id left join horsegpt.classes k on k.id = x.class_id where x.animal_id = a.id order by e.starts_on desc nulls last limit v_lines) r) end,
      'papers', case when 'papers' = any (v_card.parts) then (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from (
          select distinct on (x.kind) x.kind, x.occurred_on, x.expires_on from horsegpt.care_records x where x.animal_id = a.id and x.kind in ('coggins', 'cvi') order by x.kind, x.occurred_on desc) d) end,
      'numbers', case when 'numbers' = any (v_card.parts) then (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'value', n.value, 'registry', n.registry)), '[]'::jsonb)
          from horsegpt_lockbox.animal_identifiers n where n.animal_id = a.id and n.kind = 'registration') end)
    into v_out from horsegpt.animals a where a.id = v_card.animal_id;
  return v_out;
end $$;

-- One more visit by someone who isn't one of the horse's own people. Only the count is kept, never who.
create or replace function horsegpt.horse_viewed(p_animal uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() or not horsegpt.can_view_animal(p_animal) or horsegpt.can_edit_animal(p_animal) then return; end if;
  insert into horsegpt.horse_views as v (animal_id, opens) values (p_animal, 1) on conflict (animal_id, day) do update set opens = v.opens + 1;
end $$;

create or replace function horsegpt.horse_followers(p_animal uuid)
returns table (user_id uuid, name text, member_no bigint, followed_at timestamptz) language sql stable security definer set search_path = '' as $$
  select f.follower, horsegpt.display_name(f.follower), horsegpt.member_no_of(f.follower), f.created_at
    from horsegpt.follows f
   where horsegpt.can_manage_animal(p_animal) and f.target_kind = 'animal' and f.target_id = p_animal and not f.is_private and horsegpt.account_active(f.follower)
     and (not horsegpt.is_minor_account(f.follower) or horsegpt.is_connected((select auth.uid()), f.follower))
   order by f.created_at desc limit 500;
$$;

create or replace function horsegpt.horse_follower_remove(p_animal uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner can take a follower off' using errcode = '42501'; end if;
  delete from horsegpt.follows f where f.target_kind = 'animal' and f.target_id = p_animal and f.follower = p_user;
end $$;

-- How to reach someone listed on the horse who has no account. Only the horse's owners and editors read or change it,
-- and only what was saved while this owner had the horse, or by the reader. What an earlier owner saved is kept, not shown.
create or replace function horsegpt.horse_person_contacts(p_animal uuid)
returns table (tie_id uuid, name text, role text, phone text, email text) language sql stable security definer set search_path = '' as $$
  select t.id, t.party_name, t.role, c.phone, c.email
    from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id
    left join lateral (select x.phone, x.email from horsegpt_lockbox.horse_person_contacts x where x.tie_id = t.id and (x.for_owner = a.owner_id or x.saved_by = (select auth.uid()))
                        order by x.for_owner is not distinct from a.owner_id desc, x.updated_at desc limit 1) c on true
   where horsegpt.can_edit_animal(p_animal) and t.animal_id = p_animal and t.party_user_id is null and t.party_profile_id is null and t.party_name is not null
     and t.status in ('pending', 'active') order by t.party_name;
$$;
create or replace function horsegpt.horse_person_contact_save(p_tie uuid, p_phone text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.animal_ties t where t.id = p_tie and t.party_user_id is null and t.party_profile_id is null and horsegpt.can_edit_animal(t.animal_id)) then
    raise exception 'Only owners and editors can change this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.horse_person_contacts as c (tie_id, for_owner, phone, email, saved_by)
  select t.id, a.owner_id, nullif(btrim(coalesce(p_phone, '')), ''), nullif(btrim(coalesce(p_email, '')), ''), (select auth.uid())
    from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id where t.id = p_tie
  on conflict (tie_id, for_owner) do update set phone = excluded.phone, email = excluded.email, saved_by = excluded.saved_by, updated_at = now();
end $$;

alter table horsegpt.horse_cards enable row level security;
alter table horsegpt.horse_cards force row level security;
alter table horsegpt.horse_views enable row level security;
alter table horsegpt.horse_views force row level security;
alter table horsegpt_lockbox.horse_person_contacts enable row level security;
alter table horsegpt_lockbox.horse_person_contacts force row level security;
create policy horse_cards_select on horsegpt.horse_cards for select to authenticated using (horsegpt.can_manage_animal(animal_id) and horsegpt.horse_card_stands(id));
create policy horse_views_select on horsegpt.horse_views for select to authenticated using (horsegpt.can_edit_animal(animal_id));
revoke all on horsegpt.horse_cards, horsegpt.horse_views, horsegpt_lockbox.horse_person_contacts from public, anon, authenticated;
grant select on horsegpt.horse_cards, horsegpt.horse_views to authenticated;
grant select, insert, update, delete on horsegpt.horse_cards, horsegpt.horse_views to service_role;

revoke all on function horsegpt.horse_card_stands(uuid), horsegpt.horse_card_make(uuid, text, text[], uuid[], text, date), horsegpt.horse_card_stop(uuid), horsegpt.horse_card_open(text, boolean), horsegpt.horse_viewed(uuid),
  horsegpt.horse_followers(uuid), horsegpt.horse_follower_remove(uuid, uuid), horsegpt.horse_person_contacts(uuid), horsegpt.horse_person_contact_save(uuid, text, text) from public, anon, authenticated;
grant execute on function horsegpt.horse_card_stands(uuid), horsegpt.horse_card_make(uuid, text, text[], uuid[], text, date), horsegpt.horse_card_stop(uuid), horsegpt.horse_viewed(uuid),
  horsegpt.horse_followers(uuid), horsegpt.horse_follower_remove(uuid, uuid), horsegpt.horse_person_contacts(uuid), horsegpt.horse_person_contact_save(uuid, text, text) to authenticated;
-- The server opens the page: it makes the photo link.
grant execute on function horsegpt.horse_card_open(text, boolean) to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_cards', 'id', '{id}', 'document_artifact', 'horse_card', null, 'label', 'created_by', 'created_by', true, false, 'A horse''s card shared by link')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_cards__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A card is about a horse', 'horse_cards', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_cards_node after insert or delete or update of animal_id, created_by, label on horsegpt.horse_cards for each row execute function core.sync_node_trigger();

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_views', 'id', '{id}', 'document_artifact', 'horse_views', null, null, null, 'created_by', true, false, 'One day''s page visits of a horse')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_views__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A visit count is about a horse', 'horse_views', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_views_node after insert or delete or update of animal_id on horsegpt.horse_views for each row execute function core.sync_node_trigger();
