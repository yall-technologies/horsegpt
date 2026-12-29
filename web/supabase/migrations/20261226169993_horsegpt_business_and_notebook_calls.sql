-- Two screens that asked the database several times in a row now ask once. Both run as the caller, so every rule on
-- who may see or save what stays the same. Nothing old is changed or removed.
-- Undo: web/supabase/undo/UNDO_20261226169993_horsegpt_business_and_notebook_calls.sql

-- A business listing's HorseGPT page and how many members are linked to it. Null when it has no page the caller may see.
create or replace function horsegpt.directory_page_summary(p_ref text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('slug', d.slug, 'claim_status', d.claim_status, 'links', coalesce(
           (select jsonb_agg(to_jsonb(s)) from horsegpt.profiles p cross join lateral horsegpt.business_link_summary(p.id) s where p.slug = d.slug), '[]'::jsonb))
    from horsegpt.directory_pages_for(array[p_ref]) d limit 1;
$$;
revoke all on function horsegpt.directory_page_summary(text) from public, anon;
grant execute on function horsegpt.directory_page_summary(text) to authenticated, service_role;

-- A notebook with its first text. All of it saves or none of it does; before, a failure halfway left an empty notebook.
create or replace function horsegpt.knowledge_notebook_add(p_title text, p_body text, p_visibility text default 'private')
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_book uuid := gen_random_uuid(); v_doc uuid := gen_random_uuid(); v_chunk uuid := gen_random_uuid();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.knowledge_notebooks (id, thing_uuid, title, visibility, owner_user_id, tenant_uuid)
  values (v_book, v_book, p_title, case when p_visibility = 'public' then 'public' else 'private' end, v_me, v_me);
  perform horsegpt.knowledge_register_thing(v_book, 'horsegpt.knowledge_notebooks', v_me);
  insert into horsegpt.knowledge_docs (id, notebook_id, thing_uuid, title, doc_sha256) values (v_doc, v_book, v_doc, p_title, v_book::text);
  perform horsegpt.knowledge_register_thing(v_doc, 'horsegpt.knowledge_docs', v_me);
  insert into horsegpt.knowledge_vault_chunks (id, notebook_id, doc_id, thing_uuid, body, doc_sha256, rule_code, page_no, org_label)
  values (v_chunk, v_book, v_doc, v_chunk, p_body, v_book::text, 'UPLOAD', 1, 'Upload');
  perform horsegpt.knowledge_register_thing(v_chunk, 'horsegpt.knowledge_vault_chunks', v_me);
  return v_book;
end $$;
revoke all on function horsegpt.knowledge_notebook_add(text, text, text) from public, anon;
grant execute on function horsegpt.knowledge_notebook_add(text, text, text) to authenticated, service_role;
