-- A QR tag for a horse's halter that opens a page anyone can read, notes from whoever finds the horse, and missing or stolen alerts. Additive.
-- Undo: web/supabase/undo/UNDO_20261225112000_horsegpt_horse_tag_and_alert.sql
-- The tag shows only what the owner picked. A finder's note and how to reach them stay in the locked part of the database.
create table if not exists horsegpt.horse_tags (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null unique references horsegpt.animals (id) on delete cascade,
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_') check (token ~ '^[A-Za-z0-9_-]{20,40}$'),
  is_on boolean not null default true,
  picks_hidden boolean not null default false, -- switched on for an alert by someone who can't change the tag: the horse shows, the owner's note and numbers don't
  note text check (char_length(note) <= 500),
  contact_ids uuid[] not null default '{}',
  vet_ids uuid[] not null default '{}',
  saved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_horse_tags_by on horsegpt.horse_tags (saved_by);

create table if not exists horsegpt.horse_alerts (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  kind text not null check (kind in ('missing', 'stolen')),
  seen_on date not null,
  place text not null check (char_length(btrim(place)) between 2 and 160),
  details text check (char_length(details) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  for_owner uuid references auth.users (id) on delete set null, -- who had the horse when this was posted
  created_at timestamptz not null default now(),
  found_at timestamptz
);
create unique index if not exists horse_alerts_one_open on horsegpt.horse_alerts (animal_id) where found_at is null;
create index if not exists idx_horse_alerts_open on horsegpt.horse_alerts (created_at desc) where found_at is null;
create index if not exists idx_horse_alerts_by on horsegpt.horse_alerts (created_by);
create index if not exists idx_horse_alerts_for on horsegpt.horse_alerts (for_owner);

create table if not exists horsegpt_lockbox.horse_tag_notes (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  reach text check (char_length(reach) <= 120),
  place text check (char_length(place) <= 160),
  for_owner uuid references auth.users (id) on delete set null, -- the owner the finder was writing to
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists idx_horse_tag_notes_animal on horsegpt_lockbox.horse_tag_notes (animal_id, created_at desc);
create index if not exists idx_horse_tag_notes_for on horsegpt_lockbox.horse_tag_notes (for_owner);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_tags_on', 'true'::jsonb, false, true, 'On: owners can make a QR tag that opens a page anyone can read. Off: no tag page opens.', 'boolean', null, null, null, false, 'Halter tags', 'Horses', null),
  ('horse_tag_notes_per_day', '20'::jsonb, false, true, 'How many notes one horse''s tag takes in 24 hours.', 'integer', 1, 500, null, false, 'Notes to one tag a day', 'Horses', 'notes'),
  ('horse_tag_notes_per_visitor', '5'::jsonb, false, true, 'How many notes one visitor can send to tags in an hour.', 'integer', 1, 100, null, false, 'Tag notes from one visitor', 'Horses', 'notes'),
  ('horse_alerts_on', 'true'::jsonb, false, true, 'On: owners can post a missing or stolen horse for all members to see.', 'boolean', null, null, null, false, 'Missing horse alerts', 'Horses', null),
  ('horse_alert_tell_followers', 'false'::jsonb, false, true, 'On: people who follow a horse get a notice when it is posted as missing or stolen.', 'boolean', null, null, null, false, 'Tell followers a horse is missing', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s
 where s.key in ('horse_tags_on', 'horse_tag_notes_per_day', 'horse_tag_notes_per_visitor', 'horse_alerts_on', 'horse_alert_tell_followers')
on conflict (key) do nothing;

create or replace function horsegpt.horse_switch(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.value = 'true'::jsonb from horsegpt.system_settings s where s.key = p_key), false);
$$;

-- Tells every linked parent when a member under 18 has phone numbers where anyone with the link reads them. p_who is whose numbers they are.
-- Kinnon, Dec 26 2026: allow it and tell their parent. An adult, or a teen with no linked parent, sends nothing.
create or replace function horsegpt.tell_parent_of_numbers(p_animal uuid, p_what text, p_link text, p_who uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_horse text;
begin
  if p_who is null or not horsegpt.is_minor_account(p_who) then return; end if;
  select left(coalesce(a.barn_name, a.name), 80) into v_horse from horsegpt.animals a where a.id = p_animal;
  perform horsegpt.notify(p.user_id, 'safety', 'child_shared_numbers', left(horsegpt.display_name(p_who), 80) || ' put phone numbers on a ' || p_what || ' for ' || v_horse,
      'Anyone who opens the link sees them. Open it to check what shows.', p_link, p_who)
    from (select distinct lp.user_id from horsegpt_lockbox.links lm join horsegpt_lockbox.guardian_links g on g.minor_link = lm.link_id
            join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
           where lm.user_id = p_who and g.approved_at is not null and g.ended_at is null) p;
end $$;
-- Whether someone has this horse today: its owner, or on it with at least that right, themselves or through a page they own. 2 can edit, 3 manages.
create or replace function horsegpt.horse_held_by(p_animal uuid, p_user uuid, p_least int)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = p_user)
      or exists (select 1 from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
                  where t.animal_id = p_animal and t.status = 'active' and (t.end_date is null or t.end_date >= current_date) and p_user in (t.party_user_id, p.owner_id)
                    and case t.permission when 'manage' then 3 when 'edit' then 2 else 1 end >= p_least);
$$;
-- An alert stands while the horse has the owner it was posted for, or its writer still has the horse.
create or replace function horsegpt.horse_alert_stands(p_alert uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.horse_alerts x join horsegpt.animals a on a.id = x.animal_id
                  where x.id = p_alert and (x.for_owner = a.owner_id or horsegpt.horse_held_by(a.id, x.created_by, 2)));
$$;

-- Makes or changes the tag. Only the owner's own contacts and vets can go on it. A new code turns every printed tag off.
create or replace function horsegpt.horse_tag_save(p_animal uuid, p_on boolean, p_note text, p_contacts uuid[], p_vets uuid[], p_new_code boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_token text; v_contacts uuid[]; v_vets uuid[]; v_old horsegpt.horse_tags;
begin
  if v_me is null or not horsegpt.can_manage_animal(p_animal) then raise exception 'Only an owner can change the tag' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('horse_tags_on') then raise exception 'HG_OFF: tags are switched off' using errcode = '22023'; end if;
  select coalesce(array_agg(c.id), '{}') into v_contacts from horsegpt_lockbox.emergency_contacts c where c.user_id = v_me and c.id = any (coalesce(p_contacts, '{}'));
  select coalesce(array_agg(p.id), '{}') into v_vets from horsegpt.providers p
   where p.kind = 'vet' and p.id = any (coalesce(p_vets, '{}')) and ((p.barn_id is null and p.created_by = v_me) or (p.barn_id is not null and horsegpt.barn_can(p.barn_id, 'any')));
  select t.* into v_old from horsegpt.horse_tags t where t.animal_id = p_animal for update;
  insert into horsegpt.horse_tags as t (animal_id, is_on, note, contact_ids, vet_ids, saved_by)
  values (p_animal, p_on, nullif(btrim(coalesce(p_note, '')), ''), v_contacts, v_vets, v_me)
  on conflict (animal_id) do update set is_on = excluded.is_on, note = excluded.note, contact_ids = excluded.contact_ids, vet_ids = excluded.vet_ids, saved_by = v_me, picks_hidden = false, updated_at = now(),
    token = case when p_new_code then translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_') else t.token end
  returning token into v_token;
  -- Saving the same tag again tells nobody twice: only numbers that weren't showing before, or a new link, count as news.
  if p_on and cardinality(v_contacts) > 0 and (v_old.animal_id is null or not v_old.is_on or v_old.picks_hidden or v_old.token <> v_token or v_old.saved_by is distinct from v_me or not v_contacts <@ v_old.contact_ids) then
    perform horsegpt.tell_parent_of_numbers(p_animal, 'tag', '/tag/' || v_token, v_me);
  end if;
  return v_token;
end $$;

-- What a scanned tag shows, signed in or not. An unknown, switched-off or old code shows nothing. The note, numbers and alert drop off when the person who wrote them no longer has the horse.
create or replace function horsegpt.horse_tag_open(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'name', a.name, 'barn_name', a.barn_name, 'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year, 'markings', a.markings, 'note', case when k.ok then t.note end,
      'photo', coalesce((select p.path from horsegpt.animal_photos p where p.animal_id = a.id and p.is_cover limit 1), a.photo_path),
      'contacts', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'relation', c.relation, 'phone', c.phone) order by c.sort), '[]'::jsonb)
                     from horsegpt_lockbox.emergency_contacts c where k.ok and c.id = any (t.contact_ids) and c.user_id = t.saved_by),
      'vets', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(v.business_name, v.name), 'phone', coalesce(v.after_hours_phone, v.phone)) order by v.name), '[]'::jsonb)
                 from horsegpt.providers v where k.ok and v.id = any (t.vet_ids)),
      'alert', (select jsonb_build_object('kind', x.kind, 'seen_on', x.seen_on, 'place', x.place, 'details', x.details)
                  from horsegpt.horse_alerts x where x.animal_id = a.id and x.found_at is null and horsegpt.horse_alert_stands(x.id)))
    from horsegpt.horse_tags t join horsegpt.animals a on a.id = t.animal_id
   cross join lateral (select horsegpt.horse_held_by(a.id, t.saved_by, 3) and not t.picks_hidden as ok) k
   where t.token = p_token and t.is_on and a.hidden_at is null and horsegpt.horse_switch('horse_tags_on');
$$;

-- The tag as its form shows it. A new owner sees the code that is on the halter and whether it opens, not what the last owner wrote or picked.
create or replace function horsegpt.horse_tag_mine(p_animal uuid)
returns table (token text, is_on boolean, picks_hidden boolean, note text, contact_ids uuid[], vet_ids uuid[]) language sql stable security definer set search_path = '' as $$
  select t.token, t.is_on, k.ok and t.picks_hidden, case when k.ok then t.note end, case when k.ok then t.contact_ids else '{}' end, case when k.ok then t.vet_ids else '{}' end
    from horsegpt.horse_tags t cross join lateral (select horsegpt.horse_held_by(t.animal_id, t.saved_by, 3) as ok) k
   where t.animal_id = p_animal and horsegpt.can_manage_animal(p_animal);
$$;

-- A finder's note. The owner is told; the finder never sees who the owner is. The server says which visitor it is, for the hourly limit.
create or replace function horsegpt.horse_tag_tell(p_token text, p_body text, p_reach text, p_place text, p_visitor text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_animal uuid; v_owner uuid; v_name text;
begin
  select a.id, a.owner_id, coalesce(a.barn_name, a.name) into v_animal, v_owner, v_name
    from horsegpt.horse_tags t join horsegpt.animals a on a.id = t.animal_id
   where t.token = p_token and t.is_on and a.hidden_at is null and horsegpt.horse_switch('horse_tags_on');
  if v_animal is null then raise exception 'HG_NOT_FOUND: that tag is not in use' using errcode = '22023'; end if;
  if not horsegpt_lockbox.rate_ok('horse_tag_tell:visitor', p_visitor, horsegpt.setting_int('horse_tag_notes_per_visitor', 5), interval '1 hour')
     or (select count(*) from horsegpt_lockbox.horse_tag_notes n where n.animal_id = v_animal and n.created_at > now() - interval '1 day') >= horsegpt.setting_int('horse_tag_notes_per_day', 20) then
    raise exception 'HG_LIMIT: too many notes right now' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.horse_tag_notes (animal_id, body, reach, place, for_owner)
  values (v_animal, btrim(p_body), nullif(btrim(coalesce(p_reach, '')), ''), nullif(btrim(coalesce(p_place, '')), ''), v_owner);
  perform horsegpt.notify(v_owner, 'safety', 'horse_tag_note', 'Someone scanned ' || left(v_name, 120) || '''s tag and left a note', null, '/horses/a-' || v_animal::text || '/safety');
end $$;

-- The notes on one horse, for the people who can change it. Opening them marks them read. Notes sent to an earlier owner are kept, not shown.
create or replace function horsegpt.horse_tag_inbox(p_animal uuid)
returns table (id uuid, body text, reach text, place text, created_at timestamptz, is_new boolean) language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := (select a.owner_id from horsegpt.animals a where a.id = p_animal);
begin
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'Only owners and editors read these' using errcode = '42501'; end if;
  return query select n.id, n.body, n.reach, n.place, n.created_at, n.read_at is null from horsegpt_lockbox.horse_tag_notes n where n.animal_id = p_animal and n.for_owner = v_owner order by n.created_at desc limit 200;
  update horsegpt_lockbox.horse_tag_notes n set read_at = now() where n.animal_id = p_animal and n.for_owner = v_owner and n.read_at is null;
end $$;

-- Posts the horse as missing or stolen, or changes the open post. The poster needs a tag to scan, so one is switched on.
-- An owner's post switches it on as they left it. Anyone else's shows the horse only, until an owner saves the tag, and nothing they picked is lost.
create or replace function horsegpt.horse_alert_post(p_animal uuid, p_kind text, p_seen_on date, p_place text, p_details text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_new boolean; v_name text; v_mine boolean := horsegpt.can_manage_animal(p_animal); v_old horsegpt.horse_tags; v_tag horsegpt.horse_tags;
begin
  if v_me is null or not horsegpt.can_edit_animal(p_animal) then raise exception 'Only owners and editors can post this' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('horse_alerts_on') then raise exception 'HG_OFF: alerts are switched off' using errcode = '22023'; end if;
  if p_seen_on > current_date + 1 then raise exception 'HG_DAY: that day has not come yet' using errcode = '22023'; end if;
  -- One left open by someone who no longer has the horse is closed, so this is a new post.
  update horsegpt.horse_alerts x set found_at = now() where x.animal_id = p_animal and x.found_at is null and not horsegpt.horse_alert_stands(x.id);
  insert into horsegpt.horse_alerts as x (animal_id, kind, seen_on, place, details, created_by, for_owner)
  select p_animal, p_kind, p_seen_on, btrim(p_place), nullif(btrim(coalesce(p_details, '')), ''), v_me, a.owner_id from horsegpt.animals a where a.id = p_animal
  on conflict (animal_id) where found_at is null do update set kind = excluded.kind, seen_on = excluded.seen_on, place = excluded.place, details = excluded.details, created_by = excluded.created_by, for_owner = excluded.for_owner
  returning x.id, x.xmax = 0 into v_id, v_new;
  select t.* into v_old from horsegpt.horse_tags t where t.animal_id = p_animal for update;
  insert into horsegpt.horse_tags as t (animal_id, saved_by) select a.id, a.owner_id from horsegpt.animals a where a.id = p_animal
  on conflict (animal_id) do update set is_on = true, picks_hidden = case when v_mine then false when t.is_on then t.picks_hidden else true end, updated_at = now()
  returning t.* into v_tag;
  -- The numbers belong to whoever saved the tag, so that member's parent hears when an alert puts them back on show.
  if cardinality(v_tag.contact_ids) > 0 and not v_tag.picks_hidden and (not v_old.is_on or v_old.picks_hidden) and horsegpt.horse_held_by(p_animal, v_tag.saved_by, 3) then
    perform horsegpt.tell_parent_of_numbers(p_animal, 'tag', '/tag/' || v_tag.token, v_tag.saved_by);
  end if;
  if v_new and horsegpt.horse_switch('horse_alert_tell_followers') then
    select coalesce(a.barn_name, a.name) into v_name from horsegpt.animals a where a.id = p_animal;
    perform horsegpt.notify(f.follower, 'safety', 'horse_alert', left(v_name, 120) || ' is ' || p_kind, 'Last seen: ' || btrim(p_place), '/horses/a-' || p_animal::text, v_me)
      from horsegpt.follows f where f.target_kind = 'animal' and f.target_id = p_animal;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.horse_alert_found(p_animal uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'Only owners and editors can close this' using errcode = '42501'; end if;
  update horsegpt.horse_alerts set found_at = now() where animal_id = p_animal and found_at is null;
end $$;

-- Every open alert, for any member. A private horse is posted on purpose, so its name and photo show here while it is missing.
create or replace function horsegpt.horse_alerts_open()
returns table (animal_id uuid, name text, barn_name text, breed text, sex text, color text, markings text, kind text, seen_on date, place text, details text, token text, photo text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.breed, a.sex, a.color, a.markings, x.kind, x.seen_on, x.place, x.details, case when t.is_on then t.token end,
         coalesce((select p.path from horsegpt.animal_photos p where p.animal_id = a.id and p.is_cover limit 1), a.photo_path), x.created_at
    from horsegpt.horse_alerts x join horsegpt.animals a on a.id = x.animal_id left join horsegpt.horse_tags t on t.animal_id = a.id
   where horsegpt.is_member() and x.found_at is null and a.hidden_at is null and horsegpt.horse_alert_stands(x.id) and not horsegpt.blocked_either(a.owner_id) and horsegpt.horse_switch('horse_alerts_on')
   order by x.created_at desc limit 500;
$$;

alter table horsegpt.horse_tags enable row level security;
alter table horsegpt.horse_tags force row level security;
alter table horsegpt.horse_alerts enable row level security;
alter table horsegpt.horse_alerts force row level security;
alter table horsegpt_lockbox.horse_tag_notes enable row level security;
alter table horsegpt_lockbox.horse_tag_notes force row level security;
create policy horse_tags_select on horsegpt.horse_tags for select to authenticated using (horsegpt.can_manage_animal(animal_id));
create policy horse_alerts_select on horsegpt.horse_alerts for select to authenticated using (horsegpt.horse_alert_stands(id) and ((found_at is null and horsegpt.can_view_animal(animal_id)) or horsegpt.can_edit_animal(animal_id)));
revoke all on horsegpt.horse_tags, horsegpt.horse_alerts, horsegpt_lockbox.horse_tag_notes from public, anon, authenticated;
grant select on horsegpt.horse_alerts to authenticated;
grant select (id, animal_id, token, is_on, created_at, updated_at) on horsegpt.horse_tags to authenticated;
grant select, insert, update, delete on horsegpt.horse_tags, horsegpt.horse_alerts to service_role;

revoke all on function horsegpt.tell_parent_of_numbers(uuid, text, text, uuid), horsegpt.horse_switch(text), horsegpt.horse_held_by(uuid, uuid, int), horsegpt.horse_alert_stands(uuid), horsegpt.horse_tag_mine(uuid), horsegpt.horse_tag_save(uuid, boolean, text, uuid[], uuid[], boolean), horsegpt.horse_tag_open(text), horsegpt.horse_tag_tell(text, text, text, text, text),
  horsegpt.horse_tag_inbox(uuid), horsegpt.horse_alert_post(uuid, text, date, text, text), horsegpt.horse_alert_found(uuid), horsegpt.horse_alerts_open() from public, anon, authenticated;
grant execute on function horsegpt.horse_alert_stands(uuid), horsegpt.horse_tag_mine(uuid), horsegpt.horse_tag_save(uuid, boolean, text, uuid[], uuid[], boolean), horsegpt.horse_tag_inbox(uuid), horsegpt.horse_alert_post(uuid, text, date, text, text),
  horsegpt.horse_alert_found(uuid), horsegpt.horse_alerts_open() to authenticated;
-- The server opens the page and sends the note: it makes the photo link and knows the visitor's address.
grant execute on function horsegpt.horse_tag_open(text), horsegpt.horse_tag_tell(text, text, text, text, text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('horse_tags', 'id', '{id}', 'document_artifact', 'horse_tag', null, null, 'saved_by', 'created_by', true, false, 'A horse''s halter tag'),
  ('horse_alerts', 'id', '{id}', 'post_media_content', 'horse_alert', null, null, 'created_by', 'created_by', true, false, 'A missing or stolen horse')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__about', p.source_app, p.source_event, t.node, p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', '{animal_id}', p.to_table
  from core.graph_pathways p
  cross join (values ('horse_tags', 'document_artifact', 'A tag is about a horse'), ('horse_alerts', 'post_media_content', 'An alert is about a horse')) t (name, node, words)
 where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_tags_node after insert or delete or update of animal_id, saved_by on horsegpt.horse_tags for each row execute function core.sync_node_trigger();
create trigger horse_alerts_node after insert or delete or update of animal_id, created_by on horsegpt.horse_alerts for each row execute function core.sync_node_trigger();
