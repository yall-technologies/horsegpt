-- Knowledge vaults a member can really use (make one, add documents in passages, search with the document and page, take documents out, put a vault away),
-- and the first short how-tos for the app's pages, which an editor can change in the app.
-- Undo: supabase/undo/UNDO_20261226030500_horsegpt_vaults_and_how_tos.sql

-- May the member read this vault: it's theirs, their barn's or team's, open to all members, or they are an editor. A vault that was put away opens only for its owner.
create or replace function horsegpt.vault_ok(p_vault uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.knowledge_notebooks n where n.id = p_vault and (
    n.owner_user_id = (select auth.uid())
    or (n.status = 'active' and (horsegpt.is_admin() or horsegpt.learn_on_team(n.tenant_uuid, (select auth.uid()))
        or (n.visibility = 'public' and (n.owner_user_id is null or (horsegpt.account_active(n.owner_user_id) and not horsegpt.blocked_either(n.owner_user_id) and horsegpt.test_row_visible(n.owner_user_id))))))));
$$;

create or replace function horsegpt.vault_mine(p_vault uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.knowledge_notebooks n where n.id = p_vault and n.owner_user_id = (select auth.uid()));
$$;

create or replace function horsegpt.vaults_list(p_id uuid default null)
returns table (id uuid, title text, visibility text, status text, mine boolean, owner_name text, team_id uuid, team_name text, documents integer, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select n.id, n.title, n.visibility, n.status, n.owner_user_id = (select auth.uid()), horsegpt.learn_author_name(n.owner_user_id), t.id, t.name,
         (select count(*)::integer from horsegpt.knowledge_docs d where d.notebook_id = n.id and d.status = 'active'), n.created_at
    from horsegpt.knowledge_notebooks n left join horsegpt.profiles t on t.id = n.tenant_uuid
   where horsegpt.vault_ok(n.id) and (p_id is null or n.id = p_id)
   order by n.status = 'active' desc, n.owner_user_id = (select auth.uid()) desc, n.created_at desc limit 200;
$$;

create or replace function horsegpt.vault_save(p_id uuid, p_title text, p_visibility text, p_team uuid default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_max integer := horsegpt.setting_int('vaults_max', 50);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 2 and 120 then raise exception 'HG_TITLE: give it a name of 2 to 120 letters' using errcode = '22023'; end if;
  if p_team is not null and not horsegpt.learn_on_team(p_team, v_uid) then raise exception 'HG_TEAM: you are not on that team' using errcode = '42501'; end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('vaults:' || v_uid::text, 0));
    if (select count(*) from horsegpt.knowledge_notebooks n where n.owner_user_id = v_uid) >= v_max then raise exception 'HG_VAULT_LIMIT: you can keep % vaults', v_max using errcode = '54000'; end if;
    v_id := gen_random_uuid();
    insert into horsegpt.knowledge_notebooks (id, thing_uuid, title, visibility, owner_user_id, tenant_uuid) values (v_id, v_id, btrim(p_title), p_visibility, v_uid, p_team);
    perform horsegpt.knowledge_register_thing(v_id, 'horsegpt.knowledge_notebooks', v_uid);
  else
    if not horsegpt.vault_mine(v_id) then raise exception 'HG_NOT_YOURS: that vault is not yours' using errcode = '42501'; end if;
    update horsegpt.knowledge_notebooks set title = btrim(p_title), visibility = p_visibility, tenant_uuid = p_team where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.vault_put_away(p_id uuid, p_away boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not horsegpt.vault_mine(p_id) then raise exception 'HG_NOT_YOURS: that vault is not yours' using errcode = '42501'; end if;
  update horsegpt.knowledge_notebooks set status = case when p_away then 'archived' else 'active' end where id = p_id;
end $$;

-- Add one document, already split into passages: [{heading, body, page}]. The same words can't go in twice.
create or replace function horsegpt.vault_doc_add(p_vault uuid, p_title text, p_url text, p_parts jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := gen_random_uuid(); v_sha text; v_letters bigint; v_max integer := horsegpt.setting_int('vault_docs_max', 200);
begin
  if not horsegpt.vault_mine(p_vault) then raise exception 'HG_NOT_YOURS: that vault is not yours' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 2 and 200 then raise exception 'HG_TITLE: give it a name of 2 to 200 letters' using errcode = '22023'; end if;
  if p_url is not null and p_url !~ '^https?://[^ ]{3,490}$' then raise exception 'HG_LINK: that link is not a web address' using errcode = '22023'; end if;
  if jsonb_typeof(p_parts) is distinct from 'array' then raise exception 'HG_NO_TEXT: there are no words to keep' using errcode = '22023'; end if;
  select sum(char_length(x ->> 'body')), encode(extensions.digest(string_agg(x ->> 'body', chr(10) order by n), 'sha256'), 'hex') into v_letters, v_sha
    from jsonb_array_elements(p_parts) with ordinality y(x, n) where char_length(btrim(coalesce(x ->> 'body', ''))) > 0;
  if coalesce(v_letters, 0) = 0 then raise exception 'HG_NO_TEXT: there are no words to keep' using errcode = '22023'; end if;
  if v_letters > horsegpt.setting_int('vault_doc_letters', 400000) then raise exception 'HG_TOO_LONG: one document can hold % letters', horsegpt.setting_int('vault_doc_letters', 400000) using errcode = '54000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('vault_docs:' || p_vault::text, 0));
  if (select count(*) from horsegpt.knowledge_docs d where d.notebook_id = p_vault and d.status = 'active') >= v_max then raise exception 'HG_DOC_LIMIT: a vault can hold % documents', v_max using errcode = '54000'; end if;
  if exists (select 1 from horsegpt.knowledge_docs d where d.notebook_id = p_vault and d.status = 'active' and d.doc_sha256 = v_sha) then raise exception 'HG_SAME: that document is already here' using errcode = '23505'; end if;
  insert into horsegpt.knowledge_docs (id, notebook_id, thing_uuid, title, source_url, doc_sha256) values (v_id, p_vault, v_id, btrim(p_title), p_url, v_sha);
  perform horsegpt.knowledge_register_thing(v_id, 'horsegpt.knowledge_docs', v_uid);
  insert into horsegpt.knowledge_vault_chunks (notebook_id, doc_id, thing_uuid, section_title, page_no, source_url, doc_sha256, body, tsv, org_label)
  select p_vault, v_id, v_id, nullif(left(btrim(coalesce(x ->> 'heading', '')), 300), ''), case when x ->> 'page' ~ '^[0-9]{1,5}$' then (x ->> 'page')::integer end, p_url, v_sha, btrim(x ->> 'body'),
         to_tsvector('english', coalesce(x ->> 'heading', '') || ' ' || (x ->> 'body')), left(btrim(p_title), 120)
    from jsonb_array_elements(p_parts) with ordinality y(x, n) where char_length(btrim(coalesce(x ->> 'body', ''))) > 0 order by n;
  return v_id;
end $$;

create or replace function horsegpt.vault_doc_remove(p_doc uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from horsegpt.knowledge_docs d where d.id = p_doc and horsegpt.vault_mine(d.notebook_id)) then raise exception 'HG_NOT_YOURS: that document is not yours' using errcode = '42501'; end if;
  delete from horsegpt.knowledge_vault_chunks c where c.doc_id = p_doc;
  delete from horsegpt.knowledge_docs d where d.id = p_doc;
end $$;

create or replace function horsegpt.vault_docs(p_vault uuid)
returns table (id uuid, title text, source_url text, passages integer, created_at timestamptz) language sql stable security definer set search_path to '' as $$
  select d.id, d.title, d.source_url, (select count(*)::integer from horsegpt.knowledge_vault_chunks c where c.doc_id = d.id and c.status = 'active'), d.created_at
    from horsegpt.knowledge_docs d where d.notebook_id = p_vault and d.status = 'active' and horsegpt.vault_ok(p_vault) order by d.created_at desc;
$$;

-- Search one vault, or every vault the member may read. Each passage says which document and page it came from.
create or replace function horsegpt.vault_search(p_vault uuid, p_q text)
returns table (id uuid, vault_id uuid, vault_title text, document text, heading text, page integer, source_url text, body text)
language sql stable security definer set search_path to '' as $$
  with q as (select websearch_to_tsquery('english', left(coalesce(p_q, ''), 300)) as every_word,
                    (select string_agg(quote_literal(w.lexeme), ' | ') from unnest(to_tsvector('english', left(coalesce(p_q, ''), 300))) w)::tsquery as any_word)
  select c.id, n.id, n.title, d.title, c.section_title, c.page_no, c.source_url, c.body
    from q, horsegpt.knowledge_vault_chunks c join horsegpt.knowledge_docs d on d.id = c.doc_id join horsegpt.knowledge_notebooks n on n.id = c.notebook_id
   where c.status = 'active' and d.status = 'active' and (c.effective_to is null or c.effective_to >= current_date) and (p_vault is null or n.id = p_vault)
     and coalesce(c.tsv, to_tsvector('english', c.body)) @@ q.any_word and horsegpt.vault_ok(n.id) and (p_vault is not null or n.status = 'active')
   order by coalesce(c.tsv, to_tsvector('english', c.body)) @@ q.every_word desc, ts_rank(coalesce(c.tsv, to_tsvector('english', c.body)), q.any_word, 1) desc, c.precedence_rank, c.id
   limit horsegpt.setting_int('vault_hits', 8);
$$;

-- ---------- how-tos ----------
create or replace function horsegpt.how_to_save(p_id uuid, p_page text, p_title text, p_about text, p_steps text[], p_video text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_id uuid := p_id;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if coalesce(cardinality(p_steps), 0) = 0 or exists (select 1 from unnest(p_steps) s where char_length(btrim(s)) not between 1 and 300) then
    raise exception 'HG_STEPS: write at least one step, each up to 300 letters' using errcode = '22023'; end if;
  if p_video is not null and p_video !~ '^https://[^ ]{3,490}$' then raise exception 'HG_LINK: that link is not a web address' using errcode = '22023'; end if;
  if v_id is null then
    insert into horsegpt.academy_explainers (page_path, title, about, steps, video_url) values (p_page, btrim(p_title), nullif(btrim(p_about), ''), p_steps, p_video) returning id into v_id;
  else
    update horsegpt.academy_explainers set page_path = p_page, title = btrim(p_title), about = nullif(btrim(p_about), ''), steps = p_steps, video_url = p_video, updated_at = now() where id = v_id;
    if not found then raise exception 'HG_NOT_FOUND: that how-to is not available' using errcode = '42501'; end if;
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id) values ((select auth.uid()), 'how_to_save', 'how_to', v_id::text);
  return v_id;
end $$;

create or replace function horsegpt.how_to_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  delete from horsegpt.academy_explainers a where a.id = p_id;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id) values ((select auth.uid()), 'how_to_remove', 'how_to', p_id::text);
end $$;

-- Who may call these. The helpers that only other functions use stay closed to everybody.
revoke all on function horsegpt.vault_ok(uuid),
  horsegpt.vault_mine(uuid),
  horsegpt.vaults_list(uuid),
  horsegpt.vault_save(uuid, text, text, uuid),
  horsegpt.vault_put_away(uuid, boolean),
  horsegpt.vault_doc_add(uuid, text, text, jsonb),
  horsegpt.vault_doc_remove(uuid),
  horsegpt.vault_docs(uuid),
  horsegpt.vault_search(uuid, text),
  horsegpt.how_to_save(uuid, text, text, text, text[], text),
  horsegpt.how_to_remove(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.vaults_list(uuid),
  horsegpt.vault_save(uuid, text, text, uuid),
  horsegpt.vault_put_away(uuid, boolean),
  horsegpt.vault_doc_add(uuid, text, text, jsonb),
  horsegpt.vault_doc_remove(uuid),
  horsegpt.vault_docs(uuid),
  horsegpt.vault_search(uuid, text),
  horsegpt.how_to_save(uuid, text, text, text, text[], text),
  horsegpt.how_to_remove(uuid)
  to authenticated;
grant execute on function horsegpt.vault_ok(uuid),
  horsegpt.vault_mine(uuid),
  horsegpt.vaults_list(uuid),
  horsegpt.vault_save(uuid, text, text, uuid),
  horsegpt.vault_put_away(uuid, boolean),
  horsegpt.vault_doc_add(uuid, text, text, jsonb),
  horsegpt.vault_doc_remove(uuid),
  horsegpt.vault_docs(uuid),
  horsegpt.vault_search(uuid, text),
  horsegpt.how_to_save(uuid, text, text, text, text[], text),
  horsegpt.how_to_remove(uuid)
  to service_role;
