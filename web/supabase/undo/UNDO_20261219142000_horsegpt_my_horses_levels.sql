-- Undo for 20261219142000_horsegpt_my_horses_levels.sql (My Horses E3 / W7). Puts back the four access functions
-- word for word, then removes the level function, the sync trigger, the lent card and preset functions, the read
-- policies, the settings and the switch. animal_ties.level and .preset, helper_presets, horse_lent_cards and
-- horse_lent_opens stay (unused). Today's permission and can_add_records columns were kept in step the whole time.
create or replace function horsegpt.can_view_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.animals a
    where a.id = p_animal and (
      a.owner_id = (select auth.uid())
      or (horsegpt.is_member() and (
            (a.visibility = 'members' and ((a.hidden_at is null and not horsegpt.blocked_by_me(a.owner_id)) or horsegpt.is_admin()))
         or (a.visibility in ('members', 'team') and a.hidden_at is null and horsegpt.has_animal_tie(a.id))))));
$$;
create or replace function horsegpt.can_edit_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
      or horsegpt.animal_tie_level(p_animal) >= 2;
$$;
create or replace function horsegpt.can_manage_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
      or horsegpt.animal_tie_level(p_animal) >= 3;
$$;
create or replace function horsegpt.can_add_animal_records(p_animal uuid, p_area text default null) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.can_edit_animal(p_animal)
    or (horsegpt._area_sens(p_area) = 'general' and exists (
          select 1 from horsegpt.animal_ties t
          where t.animal_id = p_animal and t.party_user_id = (select auth.uid()) and t.status = 'active'
            and t.can_add_records and (t.end_date is null or t.end_date >= current_date))));
$$;
drop policy if exists horse_lent_cards_read on horsegpt.horse_lent_cards;
drop policy if exists helper_presets_read on horsegpt.helper_presets;
drop function if exists horsegpt.access_list(uuid);
drop function if exists horsegpt.lent_cards_for(uuid);
drop function if exists horsegpt.lent_card_open(text);
drop function if exists horsegpt.lent_card_end(uuid);
drop function if exists horsegpt.lent_card_make(uuid, uuid, text, integer, text[], text, text);
drop function if exists horsegpt.access_give(uuid, uuid, text, text, date);
drop function if exists horsegpt.horse_my_level(uuid);
drop function if exists horsegpt.horse_level(uuid, uuid);
drop function if exists horsegpt.helper_preset_save(text, text, text, text, boolean, text[], boolean, integer, text, integer, boolean);
drop trigger if exists animal_ties_level_sync on horsegpt.animal_ties;
drop function if exists horsegpt.animal_ties_level_sync();
drop function if exists horsegpt.tie_level_rank(text);
drop function if exists horsegpt.tie_level_word(text, boolean);
delete from horsegpt.feature_switches where key = 'my_horses_lent_cards_on';
delete from horsegpt.system_settings where key in ('my_horses_lent_card_days', 'my_horses_lent_card_most_days', 'my_horses_lent_opens_shown');
