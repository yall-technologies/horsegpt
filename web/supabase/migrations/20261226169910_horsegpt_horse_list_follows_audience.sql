-- The shared list of records keeps up when an owner changes who may see a horse, as it already does for a page.
-- Then the horses whose line in that list is behind are gone over once. Changes no member's record: only that list and its links.
-- Undo: web/supabase/undo/UNDO_20261226169910_horsegpt_horse_list_follows_audience.sql
create or replace trigger animals_register after insert or delete or update of name, owner_id, claim_status, visibility, audience, hidden_at, species, lives_at_profile_id
  on horsegpt.animals for each row execute function core.register_home_trigger('id');

select core.register_home('animals', to_jsonb(a))
  from horsegpt.animals a join ident.things t on t.thing_uuid = a.id
 where t.home_table = 'horsegpt.animals' and t.visibility is distinct from case when a.hidden_at is not null then 'private' else a.visibility end
 order by a.id;
