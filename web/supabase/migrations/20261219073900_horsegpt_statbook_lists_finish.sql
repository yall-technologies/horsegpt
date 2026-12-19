-- StatBook lists, finish of W9 (RS-C6): the app now reads member-added sports, standings board groups and run
-- sources from results_lists (20261219073000). Two additive pieces:
-- 1. run_sources items get extra.trust (which source tag they show) and extra.member_label (the words a member sees),
--    filled only where an admin has not already set extra.
-- 2. a sport an admin hides in the upload_sports list can't take new member results (checked on insert).
-- The older check on sport_result_uploads.discipline_id still lists the five sports; adding a new sport id needs that
-- check widened, which is a destructive change and waits for the owner's go.
-- Additive. Undo: undo/UNDO_20261219073900_horsegpt_statbook_lists_finish.sql. Touches only horsegpt.

update horsegpt.results_lists l set extra = v.extra, updated_at = now()
from (values
  ('typed', '{"trust": "confirmed", "member_label": "Added by you"}'::jsonb),
  ('photo', '{"trust": "upload", "member_label": "From your upload"}'::jsonb),
  ('report_equistat', '{"trust": "report", "member_label": "From Equistat PDF"}'::jsonb),
  ('report_nrha', '{"trust": "upload", "member_label": "From your upload"}'::jsonb),
  ('report_aqha', '{"trust": "upload", "member_label": "From your upload"}'::jsonb),
  ('report_other', '{"trust": "upload", "member_label": "From your upload"}'::jsonb)
) v(item_key, extra)
where l.list_key = 'run_sources' and l.item_key = v.item_key and l.extra = '{}'::jsonb;

create function horsegpt.sport_upload_sport_on() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.results_lists l where l.list_key = 'upload_sports' and l.item_key = new.discipline_id and l.enabled) then
    raise exception 'This sport is not taking results right now' using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.sport_upload_sport_on() owner to postgres;
revoke all on function horsegpt.sport_upload_sport_on() from public;

create trigger sport_upload_sport_on before insert on horsegpt.sport_result_uploads
  for each row execute function horsegpt.sport_upload_sport_on();
