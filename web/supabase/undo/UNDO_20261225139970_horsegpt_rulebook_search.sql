-- Undoes 20261225139970. Put the older web version back first. Books that were loaded stay; a book that was replaced is read again.
drop function if exists horsegpt.admin_add_knowledge(text, text, text, integer, text, text, jsonb, text, uuid);
create or replace function horsegpt.knowledge_search(p_q text, p_limit integer default 8)
returns table (chunk_id uuid, source_id uuid, heading text, body text, rank real, title text, publisher text, year integer, url text, kind text)
language sql stable security definer set search_path = '' as $$
  with q as (select websearch_to_tsquery('english', left(coalesce(p_q, ''), 300)) as tsq)
  select c.id, s.id, c.heading, c.body, ts_rank_cd(c.tsv, q.tsq) as rank,
         s.title, s.publisher, s.year, s.url, s.kind
  from q, horsegpt.knowledge_chunks c join horsegpt.knowledge_sources s on s.id = c.source_id
  where horsegpt.is_member() and c.tsv @@ q.tsq
  order by rank desc, c.seq
  limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;
delete from horsegpt.setting_definitions where key in ('knowledge_least_percent', 'knowledge_same_words', 'knowledge_each_book', 'knowledge_part_letters', 'knowledge_book_megabytes', 'knowledge_book_pages', 'knowledge_book_wait_seconds');
delete from horsegpt.system_settings where key in ('knowledge_least_percent', 'knowledge_same_words', 'knowledge_each_book', 'knowledge_part_letters', 'knowledge_book_megabytes', 'knowledge_book_pages', 'knowledge_book_wait_seconds');
