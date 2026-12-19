-- My Horses (StableBook) change file: Admin Studio reads (spec 9.5; build package W10). Every one refuses anyone
-- who isn't an admin, and the view-as read writes who looked, at whom and why to audit_log. Lists are edited with
-- the save functions already in place (word_save, helper_preset_save, fact_rules_save, horse_fix_settle).
-- Undo: undo/UNDO_20261219145000_horsegpt_my_horses_admin.sql (drops the functions and the setting).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('my_horses_admin_rows', '100'::jsonb, false, true, 'How many rows the My Horses admin lists show at once.',
   'integer', 10, 1000, false, 'My Horses admin rows', 'My Horses', 'rows')
on conflict (key) do nothing;

-- Fix requests on horses waiting for staff, oldest first, with the lock that made them needed.
create function horsegpt.admin_horse_fixes()
  returns table (id uuid, animal_id uuid, horse text, field text, label text, suggested text, current_value text, note text,
                 link text, locked_by text, reporter text, created_at timestamptz)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select d.id, a.id, a.name, d.field, f.label, d.suggested_value, d.current_value, d.note, d.link, k.source,
         horsegpt.display_name(d.reporter), d.created_at
  from horsegpt.data_fixes d
  join horsegpt.animals a on a.id::text = d.target_id
  left join horsegpt.fact_fields f on f.field = d.field
  left join horsegpt.horse_field_locks k on k.animal_id = a.id and k.field = d.field
  where d.target_kind = 'animal' and d.status = 'open' and d.field is not null
  order by d.created_at
  limit horsegpt.setting_int('my_horses_admin_rows');
end $$;
alter function horsegpt.admin_horse_fixes() owner to postgres;
revoke all on function horsegpt.admin_horse_fixes() from public, anon;
grant execute on function horsegpt.admin_horse_fixes() to authenticated, service_role;

-- Chip lookups, newest first: who looked, whether a horse was found, whether they hit the hourly limit. The number
-- itself is never kept.
create function horsegpt.admin_chip_lookups()
  returns table (id uuid, member text, found boolean, horse text, told boolean, at timestamptz, in_hour integer, hour_limit integer)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select c.id, horsegpt.display_name(c.user_id), c.found, a.name, c.owner_told_at is not null, c.at,
         (select count(*)::integer from horsegpt.chip_lookups x where x.user_id = c.user_id and x.at > c.at - interval '1 hour' and x.at <= c.at),
         horsegpt.setting_int('chip_lookup_per_hour')
  from horsegpt.chip_lookups c left join horsegpt.animals a on a.id = c.animal_id
  order by c.at desc
  limit horsegpt.setting_int('my_horses_admin_rows');
end $$;
alter function horsegpt.admin_chip_lookups() owner to postgres;
revoke all on function horsegpt.admin_chip_lookups() from public, anon;
grant execute on function horsegpt.admin_chip_lookups() to authenticated, service_role;

-- View as: one member's My Horses, read only, with a reason. Logged. Minors' names are masked by the read itself.
create function horsegpt.admin_view_as_horses(p_member uuid, p_reason text)
  returns table (animal_id uuid, name text, barn_name text, breed text, sex text, foal_year integer, level text, people integer, changes integer)
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, reason)
  values ((select auth.uid()), 'my_horses.view_as', 'member', p_member::text, left(btrim(p_reason), 280));
  return query
  select a.id, a.name, a.barn_name, a.breed, a.sex, a.foal_year,
         case horsegpt.horse_level(a.id, p_member) when 4 then 'owner' when 3 then 'edit' when 2 then 'add_records' else 'view' end,
         (select count(*)::integer from horsegpt.animal_ties t where t.animal_id = a.id and t.status = 'active'),
         (select count(*)::integer from horsegpt.horse_revisions r where r.animal_id = a.id)
  from horsegpt.animals a
  where a.hidden_at is null and (a.owner_id = p_member or exists (
          select 1 from horsegpt.animal_ties t where t.animal_id = a.id and t.party_user_id = p_member and t.status = 'active'))
  order by a.name
  limit horsegpt.setting_int('my_horses_admin_rows');
end $$;
alter function horsegpt.admin_view_as_horses(uuid, text) owner to postgres;
revoke all on function horsegpt.admin_view_as_horses(uuid, text) from public, anon;
grant execute on function horsegpt.admin_view_as_horses(uuid, text) to authenticated, service_role;
