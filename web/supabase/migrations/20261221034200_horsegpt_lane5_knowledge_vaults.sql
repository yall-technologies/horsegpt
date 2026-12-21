-- Lane 5: NotebookLM-grade knowledge vaults, pgvector, RRF search. Additive.
-- Undo: supabase/undo/UNDO_20261221034200_horsegpt_lane5_knowledge_vaults.sql

create table if not exists horsegpt.knowledge_notebooks (
  id uuid primary key default gen_random_uuid(),
  thing_uuid uuid not null,
  title text not null,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  tenant_uuid uuid,
  owner_user_id uuid,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_knowledge_notebooks_owner on horsegpt.knowledge_notebooks (owner_user_id, status);
create index if not exists idx_knowledge_notebooks_tenant on horsegpt.knowledge_notebooks (tenant_uuid, visibility);
create index if not exists idx_knowledge_notebooks_thing on horsegpt.knowledge_notebooks (thing_uuid);
alter table horsegpt.knowledge_notebooks enable row level security;
alter table horsegpt.knowledge_notebooks force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_notebooks' and policyname = 'knowledge_notebooks_read'
  ) then
    create policy knowledge_notebooks_read on horsegpt.knowledge_notebooks
      for select to authenticated
      using (
        horsegpt.is_admin()
        or visibility = 'public'
        or owner_user_id = (select auth.uid())
        or exists (
          select 1 from horsegpt.business_team_roles r
           where r.business_id = tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
        )
        or exists (
          select 1 from horsegpt.org_members m
           where m.profile_id = tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
        )
      );
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_notebooks' and policyname = 'knowledge_notebooks_insert'
  ) then
    create policy knowledge_notebooks_insert on horsegpt.knowledge_notebooks
      for insert to authenticated
      with check (owner_user_id = (select auth.uid()));
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_notebooks' and policyname = 'knowledge_notebooks_update'
  ) then
    create policy knowledge_notebooks_update on horsegpt.knowledge_notebooks
      for update to authenticated
      using (owner_user_id = (select auth.uid()) or horsegpt.is_admin())
      with check (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
revoke all on horsegpt.knowledge_notebooks from public, anon, authenticated;
grant select, insert, update on horsegpt.knowledge_notebooks to authenticated;

create table if not exists horsegpt.knowledge_docs (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references horsegpt.knowledge_notebooks(id),
  thing_uuid uuid not null,
  title text not null,
  source_url text,
  doc_sha256 text not null,
  season_year integer,
  status text not null default 'active' check (status in ('active', 'replaced')),
  created_at timestamptz not null default now()
);
create index if not exists idx_knowledge_docs_notebook on horsegpt.knowledge_docs (notebook_id, status);
create index if not exists idx_knowledge_docs_thing on horsegpt.knowledge_docs (thing_uuid);
alter table horsegpt.knowledge_docs enable row level security;
alter table horsegpt.knowledge_docs force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_docs' and policyname = 'knowledge_docs_read'
  ) then
    create policy knowledge_docs_read on horsegpt.knowledge_docs
      for select to authenticated
      using (
        exists (
          select 1 from horsegpt.knowledge_notebooks n
           where n.id = notebook_id
             and (
               horsegpt.is_admin()
               or n.visibility = 'public'
               or n.owner_user_id = (select auth.uid())
               or exists (
                 select 1 from horsegpt.business_team_roles r
                  where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
               )
               or exists (
                 select 1 from horsegpt.org_members m
                  where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
               )
             )
        )
      );
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_docs' and policyname = 'knowledge_docs_insert'
  ) then
    create policy knowledge_docs_insert on horsegpt.knowledge_docs
      for insert to authenticated
      with check (
        exists (
          select 1 from horsegpt.knowledge_notebooks n
           where n.id = notebook_id and n.owner_user_id = (select auth.uid())
        )
      );
  end if;
end $$;
revoke all on horsegpt.knowledge_docs from public, anon, authenticated;
grant select, insert, update on horsegpt.knowledge_docs to authenticated;

create table if not exists horsegpt.knowledge_vault_chunks (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references horsegpt.knowledge_notebooks(id),
  doc_id uuid not null references horsegpt.knowledge_docs(id),
  thing_uuid uuid not null,
  rule_code text,
  section_title text,
  page_no integer,
  precedence_rank integer not null default 4 check (precedence_rank between 1 and 4),
  season_year integer,
  effective_from date,
  effective_to date,
  source_url text,
  doc_sha256 text not null,
  body text not null,
  tsv tsvector,
  embedding real[],
  org_label text,
  status text not null default 'active' check (status in ('active', 'expired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_knowledge_vault_chunks_notebook on horsegpt.knowledge_vault_chunks (notebook_id, status);
create index if not exists idx_knowledge_vault_chunks_doc on horsegpt.knowledge_vault_chunks (doc_id, precedence_rank);
create index if not exists idx_knowledge_vault_chunks_rule on horsegpt.knowledge_vault_chunks (rule_code, season_year);
create index if not exists idx_knowledge_vault_chunks_tsv on horsegpt.knowledge_vault_chunks using gin (tsv);
alter table horsegpt.knowledge_vault_chunks enable row level security;
alter table horsegpt.knowledge_vault_chunks force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_vault_chunks' and policyname = 'knowledge_vault_chunks_read'
  ) then
    create policy knowledge_vault_chunks_read on horsegpt.knowledge_vault_chunks
      for select to authenticated
      using (
        exists (
          select 1 from horsegpt.knowledge_notebooks n
           where n.id = notebook_id
             and (
               horsegpt.is_admin()
               or n.visibility = 'public'
               or n.owner_user_id = (select auth.uid())
               or exists (
                 select 1 from horsegpt.business_team_roles r
                  where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
               )
               or exists (
                 select 1 from horsegpt.org_members m
                  where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
               )
             )
        )
      );
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_vault_chunks' and policyname = 'knowledge_vault_chunks_insert'
  ) then
    create policy knowledge_vault_chunks_insert on horsegpt.knowledge_vault_chunks
      for insert to authenticated
      with check (
        exists (
          select 1 from horsegpt.knowledge_notebooks n
           where n.id = notebook_id and n.owner_user_id = (select auth.uid())
        )
      );
  end if;
end $$;
revoke all on horsegpt.knowledge_vault_chunks from public, anon, authenticated;
grant select, insert, update on horsegpt.knowledge_vault_chunks to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'vector') then
    alter table horsegpt.knowledge_vault_chunks add column if not exists embedding_dense vector(1536);
  end if;
end $$;

create table if not exists horsegpt.knowledge_watch_jobs (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references horsegpt.knowledge_notebooks(id),
  watch_url text not null,
  last_sha256 text,
  status text not null default 'idle' check (status in ('idle', 'changed', 'failed')),
  checked_at timestamptz,
  owner_user_id uuid
);
create index if not exists idx_knowledge_watch_jobs_owner on horsegpt.knowledge_watch_jobs (owner_user_id, status);
create index if not exists idx_knowledge_watch_jobs_notebook on horsegpt.knowledge_watch_jobs (notebook_id);
alter table horsegpt.knowledge_watch_jobs enable row level security;
alter table horsegpt.knowledge_watch_jobs force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'knowledge_watch_jobs' and policyname = 'knowledge_watch_jobs_read'
  ) then
    create policy knowledge_watch_jobs_read on horsegpt.knowledge_watch_jobs
      for select to authenticated
      using (horsegpt.is_admin() or owner_user_id = (select auth.uid()));
  end if;
end $$;
revoke all on horsegpt.knowledge_watch_jobs from public, anon, authenticated;
grant select on horsegpt.knowledge_watch_jobs to authenticated;

create or replace function horsegpt.search_knowledge_chunks(
  p_notebook uuid, p_query text, p_limit integer, p_query_embedding real[] default null
) returns table (
  chunk_id uuid, rule_code text, section_title text, page_no integer,
  precedence_rank integer, citation text, body text, score numeric
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_k integer;
  v_limit integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select coalesce(s.value_int, 60) into v_k from horsegpt.ai_runtime_settings s where s.key = 'rrf_k';
  v_limit := coalesce(p_limit, 8);
  return query
  with allowed as (
    select c.*
      from horsegpt.knowledge_vault_chunks c
      join horsegpt.knowledge_notebooks n on n.id = c.notebook_id
     where c.notebook_id = p_notebook
       and c.status = 'active'
       and (c.effective_to is null or c.effective_to >= current_date)
       and (
         horsegpt.is_admin()
         or n.visibility = 'public'
         or n.owner_user_id = (select auth.uid())
         or exists (
           select 1 from horsegpt.business_team_roles r
            where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
         )
         or exists (
           select 1 from horsegpt.org_members m
            where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
         )
       )
  ),
  linked as (
    select c.*
      from horsegpt.knowledge_vault_chunks c
      join horsegpt.knowledge_notebooks n on n.id = c.notebook_id
      join core.graph_edges e on e.is_active and (e.from_uuid = c.thing_uuid or e.to_uuid = c.thing_uuid or e.from_uuid = n.thing_uuid or e.to_uuid = n.thing_uuid)
     where c.status = 'active'
       and (c.effective_to is null or c.effective_to >= current_date)
       and (
         horsegpt.is_admin()
         or n.visibility = 'public'
         or n.owner_user_id = (select auth.uid())
         or exists (
           select 1 from horsegpt.business_team_roles r
            where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
         )
         or exists (
           select 1 from horsegpt.org_members m
            where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
         )
       )
  ),
  pool as (
    select * from allowed
    union
    select * from linked
  ),
  sparse as (
    select a.id, row_number() over (
      order by ts_rank(coalesce(a.tsv, to_tsvector('english', a.body)), websearch_to_tsquery('english', p_query)) desc,
               extensions.similarity(a.body, p_query) desc
    ) as rnk
      from pool a
     where coalesce(a.tsv, to_tsvector('english', a.body)) @@ websearch_to_tsquery('english', p_query)
        or extensions.similarity(a.body, p_query) >= 0.25
  ),
  dense as (
    select a.id, row_number() over (
      order by (
        select coalesce(sum(e.x * q.x), 0)
          from unnest(a.embedding) with ordinality as e(x, i)
          join unnest(p_query_embedding) with ordinality as q(x, i) on q.i = e.i
      ) desc
    ) as rnk
      from pool a
     where p_query_embedding is not null and a.embedding is not null
  )
  select a.id, a.rule_code, a.section_title, a.page_no, a.precedence_rank,
         ('[' || coalesce(a.org_label, 'Org') || ' · ' || coalesce(a.rule_code, 'Rule') || ' · Page '
           || coalesce(a.page_no::text, '-') || ' · ' || coalesce(a.effective_from::text, 'undated') || ']') as citation,
         a.body,
         (coalesce(1.0 / (v_k + s.rnk), 0) + coalesce(1.0 / (v_k + d.rnk), 0))::numeric as score
    from pool a
    left join sparse s on s.id = a.id
    left join dense d on d.id = a.id
   where s.id is not null or d.id is not null
   order by a.precedence_rank asc, score desc
   limit v_limit;
end $$;

revoke all on function horsegpt.search_knowledge_chunks(uuid, text, integer, real[]) from public, anon;
grant execute on function horsegpt.search_knowledge_chunks(uuid, text, integer, real[]) to authenticated;
