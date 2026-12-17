-- Undo 20261217244000_horsegpt_news_topics_all.sql
begin;
delete from horsegpt.news_sources where added_by is null and name in ('Barrel Horse News','WPRA','NBHA','Team Roping Journal','NHSRA','NRHA','NRCHA',
  'Thoroughbred Daily News','Eventing Nation','The Plaid Horse','Horse & Hound','Horse Illustrated','Horse Nation','EQUUS')
  and created_at > '2026-12-16';
update horsegpt.news_sources set status = 'failing' where name in ('Paulick Report','Practical Horseman','The Horse') and status = 'off';
create or replace function horsegpt.news_feed(p_scope text default 'all', p_topic text default null, p_source uuid default null,
  p_before timestamptz default null, p_limit integer default 30)
returns table(id uuid, title text, link text, published_at timestamptz, summary text, audio_url text, audio_type text,
  source_id uuid, source_name text, source_kind text, site_url text, topics text[])
language sql stable set search_path to '' as $function$
  select i.id, i.title, i.link, i.published_at, i.summary, i.audio_url, i.audio_type, s.id, s.name, s.kind, s.site_url, s.topics
  from horsegpt.news_items i join horsegpt.news_sources s on s.id = i.source_id
  where s.status = 'ok' and i.hidden_at is null
    and (p_topic is null or p_topic = any (s.topics))
    and (p_source is null or s.id = p_source)
    and (p_before is null or coalesce(i.published_at, i.fetched_at) < p_before)
    and (coalesce(p_scope, 'all') <> 'following' or exists (select 1 from horsegpt.news_follows f where f.user_id = (select auth.uid())
          and ((f.kind = 'source' and f.target = s.id::text) or (f.kind = 'topic' and f.target = any (s.topics)))))
  order by coalesce(i.published_at, i.fetched_at) desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$function$;
drop function if exists horsegpt.news_topic_match(text, text, text);
commit;
