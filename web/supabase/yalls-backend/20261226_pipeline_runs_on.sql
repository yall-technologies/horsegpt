-- yalls-backend: says for each results site which computer reads it. All of them move to GitHub's own; NBHA answers 403
-- there (tried Dec 26), so it stays on ours. Run it before the code that reads the column. Undo: UNDO_20261226_pipeline_runs_on.sql
begin;
alter table pipeline.sources add column runs_on text not null default 'cloud' check (runs_on in ('cloud', 'own'));
comment on column pipeline.sources.runs_on is 'cloud: GitHub''s computers. own: our own, for a site that refuses cloud computers';
update pipeline.sources set runs_on = 'own', updated_at = now() where slug = 'nbha';
do $$ begin
  if (select count(*) from pipeline.sources where runs_on = 'own') <> 1 then raise exception 'expected one site, NBHA'; end if;
end $$;
commit;
