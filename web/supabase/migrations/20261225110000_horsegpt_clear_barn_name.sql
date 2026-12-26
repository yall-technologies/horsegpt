-- An owner who empties the barn name box gets an empty barn name. Before this, the old name was put back without a word.
-- The registry number stays locked exactly as before. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261225110000_horsegpt_clear_barn_name.sql
CREATE OR REPLACE FUNCTION horsegpt.stablebook_keep_barn_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and old.registry_locked and new.registry_ref is distinct from old.registry_ref then
    raise exception 'Verified registry number stays locked' using errcode = '42501';
  end if;
  return new;
end $function$;
