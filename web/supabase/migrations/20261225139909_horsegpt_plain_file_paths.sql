-- A saved file address is a plain one: folders and a name, with no "." or ".." step, backslash or hidden character, and
-- no % unless it is a web address. Changes no saved row.
create or replace function horsegpt.plain_path(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (p !~* '(^|/)(\.|%2e){1,2}(/|$)' and p !~ '\\|[[:cntrl:]]' and (p !~ '%' or p ~* '^https?://'));
$$;
create or replace function horsegpt.plain_paths(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(horsegpt.plain_path(x)), true) from unnest(p) x;
$$;
create or replace function horsegpt.plain_photo_list(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(horsegpt.plain_path(x ->> 'path')), true) from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x;
$$;
grant execute on function horsegpt.plain_path(text), horsegpt.plain_paths(text[]), horsegpt.plain_photo_list(jsonb) to authenticated, service_role;

alter table horsegpt.uploads add constraint uploads_plain_path check (horsegpt.plain_path(file_path));
alter table horsegpt.record_files add constraint record_files_plain_path check (horsegpt.plain_path(file_path));
alter table horsegpt.result_uploads add constraint result_uploads_plain_path check (horsegpt.plain_path(file_path));
alter table horsegpt.saved_patterns add constraint saved_patterns_plain_path check (horsegpt.plain_path(file_path));
alter table horsegpt.support_tickets add constraint support_tickets_plain_path check (horsegpt.plain_path(screenshot_path));
alter table horsegpt.app_runs add constraint app_runs_plain_path check (horsegpt.plain_path(proof_path));
alter table horsegpt.accounts add constraint accounts_plain_path check (horsegpt.plain_path(photo_path));
alter table horsegpt.animals add constraint animals_plain_path check (horsegpt.plain_path(photo_path));
alter table horsegpt.animal_photos add constraint animal_photos_plain_path check (horsegpt.plain_path(path));
alter table horsegpt.profiles add constraint profiles_plain_path check (horsegpt.plain_path(photo_path));
alter table horsegpt.fundraisers add constraint fundraisers_plain_path check (horsegpt.plain_path(photo_path));
alter table horsegpt.rehoming_listings add constraint rehoming_plain_path check (horsegpt.plain_path(photo_path));
alter table horsegpt.events add constraint events_plain_paths check (horsegpt.plain_path(flyer_path) and horsegpt.plain_path(venue_map_path));
alter table horsegpt.event_sponsors add constraint event_sponsors_plain_path check (horsegpt.plain_path(logo_path));
alter table horsegpt.event_sanctions add constraint event_sanctions_plain_path check (horsegpt.plain_path(document_path));
alter table horsegpt.training_logs add constraint training_logs_plain_path check (horsegpt.plain_path(video_path));
alter table horsegpt.posts add constraint posts_plain_paths check (horsegpt.plain_paths(media));
alter table horsegpt.listings add constraint listings_plain_paths check (horsegpt.plain_photo_list(photos));
