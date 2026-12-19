-- Undo for 20261219143000_horsegpt_my_horses_facts.sql (My Horses E4 / W8). Removes the fact, lock, matcher,
-- unclaimed-page and fix functions, their triggers and read policies, the settings and the switch, and puts back the
-- owner-tie trigger function word for word. horse_facts, horse_field_locks, fact_fields, fact_source_rank,
-- locked_fields, the typed pedigree rows and animals.unclaimed_since stay (unused). The owner column stays able to be
-- empty; the check that only unclaimed horses may have no owner is dropped so the change file can be applied again.
create or replace function horsegpt.animals_add_owner_tie() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at)
  values (new.id, new.owner_id, 'owner', 'manage', 'active', current_date, 'user', new.owner_id, now());
  return new;
end $$;
revoke select (unclaimed_since) on horsegpt.animals from authenticated;
drop policy if exists locked_fields_read on horsegpt.locked_fields;
drop policy if exists fact_source_rank_read on horsegpt.fact_source_rank;
drop policy if exists fact_fields_read on horsegpt.fact_fields;
drop policy if exists horse_field_locks_read on horsegpt.horse_field_locks;
drop policy if exists horse_facts_read on horsegpt.horse_facts;
drop function if exists horsegpt.fact_rules_save(text, text, text, integer, text[], boolean);
drop function if exists horsegpt.horse_unclaimed_claim(uuid, text, uuid, text);
drop function if exists horsegpt.parent_unclaimed_make(uuid, text);
drop function if exists horsegpt.parent_link(uuid, text, uuid);
drop function if exists horsegpt.parent_candidates(uuid, text);
drop trigger if exists animals_parent_typed on horsegpt.animals;
drop function if exists horsegpt.animals_parent_typed();
drop function if exists horsegpt.horse_fix_settle(uuid, boolean, text);
drop function if exists horsegpt.horse_fix_request(uuid, text, text, text, text);
drop function if exists horsegpt.fact_pick(uuid, boolean);
drop function if exists horsegpt.fact_offer(uuid, text, text, text, text, boolean);
drop function if exists horsegpt.fact_rank(text, text);
drop function if exists horsegpt.fact_current(uuid, text);
drop function if exists horsegpt.fact_write(uuid, text, text, text, text);
drop trigger if exists animals_locked_guard on horsegpt.animals;
drop function if exists horsegpt.animals_locked_guard();
drop trigger if exists animals_claimed_clear on horsegpt.animals;
drop function if exists horsegpt.animals_claimed_clear();
alter table horsegpt.animals drop constraint if exists animals_owner_or_unclaimed;
delete from horsegpt.feature_switches where key = 'my_horses_parent_pages_on';
delete from horsegpt.system_settings where key in ('parent_match_lowest_score', 'parent_min_age_years', 'parent_match_most_shown');
