-- yalls-backend: count admin-approved HorseGPT member results (HorseGPT APP horsegpt.sport_result_uploads)
-- in equine_db.results + horsegpt_read.results_coverage. Dec 16 2026.
-- Mapping: approved -> community_approved (counts); disputed / back to pending -> community_pending (does NOT count);
--          rejected -> rejected (does NOT count). Rows are never deleted. Only rows approved at least once get copied.
-- UNDO: update equine_db.results set status='rejected' where source_row_key like 'member:%';
--       drop function horsegpt_read.sync_member_results(jsonb);
--       psql -f fn_before.sql (old refresh_results_coverage, filter status <> 'rejected').
insert into equine_db.sources(slug, name, url, pull_allowed, terms_note)
values ('horsegpt_member_uploads', 'HorseGPT member-added results (admin approved)', 'https://horsegpt.com/add-results/sports', true,
        'Added by members with a link (T4) or written citation (T5); counted only after an admin approves; disputes and rejections drop out.')
on conflict (slug) do nothing;

create or replace function horsegpt_read.sync_member_results(p_rows jsonb)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_src bigint; r jsonb; v_ev bigint; v_status equine_db.row_status; v_changed int := 0; v_n int;
begin
  select id into v_src from equine_db.sources where slug = 'horsegpt_member_uploads';
  for r in select * from jsonb_array_elements(p_rows) loop
    v_status := (case r->>'status' when 'approved' then 'community_approved'
                                   when 'rejected' then 'rejected' else 'community_pending' end)::equine_db.row_status;
    if v_status = 'community_approved' then
      insert into equine_db.events(source_key, name, city, start_date, year, discipline_ids, source_id, source_url, status, trust_level, extra)
      values ('member:' || (r->>'discipline_id') || ':' || (r->>'event_date') || ':' || lower(btrim(r->>'event_name')),
              r->>'event_name', r->>'location', (r->>'event_date')::date, extract(year from (r->>'event_date')::date)::int,
              array[r->>'discipline_id'], v_src, r->>'source_url', 'community_approved', (r->>'trust_level')::smallint,
              jsonb_build_object('from', 'horsegpt member upload'))
      on conflict (source_key) do update set status = 'community_approved'
      returning id into v_ev;
      insert into equine_db.results(source_row_key, event_id, discipline_id, horse_name_raw, rider_name_raw, owner_name_raw,
              place, place_raw, payout, row_type, source_id, source_url, status, trust_level, extra)
      values ('member:' || (r->>'id'), v_ev, r->>'discipline_id', r->>'horse_name', r->>'rider_name', r->>'extra_person',
              (r->>'place')::int, r->>'place', (r->>'money')::numeric, 'result', v_src, r->>'source_url', v_status,
              (r->>'trust_level')::smallint,
              jsonb_build_object('upload_id', r->>'id', 'class_name', r->>'class_name', 'score_text', r->>'score_text',
                                 'source_note', r->>'source_note', 'member_status', r->>'status', 'reviewed_at', r->>'reviewed_at'))
      on conflict (source_row_key) do update set status = excluded.status, extra = excluded.extra,
              trust_level = excluded.trust_level, source_url = excluded.source_url
      where equine_db.results.status is distinct from excluded.status;
      get diagnostics v_n = row_count; v_changed := v_changed + v_n;
    else
      update equine_db.results set status = v_status,
             extra = extra || jsonb_build_object('member_status', r->>'status', 'reviewed_at', r->>'reviewed_at')
       where source_row_key = 'member:' || (r->>'id') and status is distinct from v_status;
      get diagnostics v_n = row_count; v_changed := v_changed + v_n;
    end if;
  end loop;
  return v_changed;
end $$;
revoke all on function horsegpt_read.sync_member_results(jsonb) from public, anon, authenticated;
