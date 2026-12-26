-- Undo of 20261225110000: an emptied barn name is put back again, as before.
CREATE OR REPLACE FUNCTION horsegpt.stablebook_keep_barn_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and new.barn_name is null and old.barn_name is not null then
    new.barn_name := old.barn_name;
  end if;
  if tg_op = 'UPDATE' and old.registry_locked and new.registry_ref is distinct from old.registry_ref then
    raise exception 'Verified registry number stays locked' using errcode = '42501';
  end if;
  return new;
end $function$;
