-- Several files saved in one call. Every file still goes through upload_create, so the sign-in check, the daily limit,
-- the same-file check and the file rules are the ones already there. It stops at the first file that is refused and keeps
-- the ones before it, as saving them one by one did. Nothing old is changed or removed.
-- Undo: web/supabase/undo/UNDO_20261226169991_horsegpt_uploads_together.sql
create or replace function horsegpt.upload_create_many(
  p_files jsonb, p_kind_hint text default null, p_animal_id uuid default null, p_visibility text default 'private',
  p_batch_id uuid default null, p_source text default 'other', p_file_on_horse boolean default false)
returns table (ord integer, upload_id uuid, duplicate boolean, first_added_at timestamptz, first_path text, problem text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_file jsonb; v_ord integer; v_row record; v_path text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_file_on_horse and (p_animal_id is null or not horsegpt.can_edit_animal(p_animal_id)) then
    raise exception 'HG_NOT_YOURS: only this horse''s owners and people with Can edit can add files' using errcode = '42501';
  end if;
  for v_file, v_ord in select f.value, f.ordinality::integer from jsonb_array_elements(p_files) with ordinality f order by f.ordinality loop
    begin
      select c.upload_id as id, c.duplicate as again, c.first_added_at as added into strict v_row
        from horsegpt.upload_create(v_file ->> 'path', v_file ->> 'mime', (v_file ->> 'size')::bigint, v_file ->> 'sha256', v_file ->> 'name',
                                    p_kind_hint, p_animal_id, p_visibility, p_batch_id, p_source) c;
    exception when others then
      return query select v_ord, null::uuid, false, null::timestamptz, null::text, sqlerrm;
      return;
    end;
    -- One call has one clock time. A file's place in the list is kept, so the pages of a paper stay in order.
    if not v_row.again then
      update horsegpt.uploads u set created_at = u.created_at + v_ord * interval '1 microsecond'
       where u.id = v_row.id and u.owner_id = v_me and u.created_at = now();
      update horsegpt.extraction_jobs j set created_at = j.created_at + v_ord * interval '1 microsecond'
       where j.upload_id = v_row.id and j.owner_id = v_me and j.created_at = now();
    end if;
    -- A file added on a horse's page also goes on that horse when it was added before. Only the member's own file.
    -- If that part is refused the file itself stays saved.
    if p_file_on_horse then
      begin
        update horsegpt.uploads u
           set animal_id = p_animal_id, kind_hint = p_kind_hint, title = coalesce(left(nullif(btrim(v_file ->> 'title'), ''), 120), u.title)
         where u.id = v_row.id and u.owner_id = v_me;
      exception when others then raise warning 'upload_create_many: file % not put on the horse: %', v_ord, sqlerrm;
      end;
    end if;
    select u.file_path into v_path from horsegpt.uploads u where u.id = v_row.id and u.owner_id = v_me;
    return query select v_ord, v_row.id, v_row.again, v_row.added, v_path, null::text;
  end loop;
end $$;
revoke all on function horsegpt.upload_create_many(jsonb, text, uuid, text, uuid, text, boolean) from public, anon;
grant execute on function horsegpt.upload_create_many(jsonb, text, uuid, text, uuid, text, boolean) to authenticated, service_role;
