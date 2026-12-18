-- News: every topic shows stories (Kinnon's Vercel comment on /news?topic=barrel_racing, Dec 16).
-- Before: a topic only matched feeds tagged with it, and 8 of 18 topics had no feed at all.
-- Now: (1) a story also matches a topic when its headline or summary uses that topic's words
-- (news_topic_match), so barrel racing stories in general magazines count; (2) more real feeds,
-- each checked from the MacBook on Dec 16 (HTTP 200 with stories); (3) broken feeds fixed or turned off.
-- Undo: web/supabase/undo/UNDO_20261217244000_horsegpt_news_topics_all.sql

create or replace function horsegpt.news_topic_match(p_topic text, p_title text, p_summary text)
returns boolean language sql immutable set search_path to '' as $$
  select coalesce(coalesce(p_title, '') || ' ' || coalesce(p_summary, '') ~* case p_topic
    when 'barrel_racing' then '\mbarrel(s|race|racer|racers|racing)?\M|\mwpra\M|\mnbha\M|\mbbr\M'
    when 'reining' then '\mrein(ing|er|ers)\M|\mnrha\M|\msliding stop'
    when 'cutting' then '\mcutting\M|\mncha\M|\mcow horse\M|\mnrcha\M'
    when 'roping' then '\mrop(e|er|ers|ing)\M|\mheeler|\mheader\M|\mtie-down|\mbreakaway'
    when 'rodeo' then '\mrodeo|\mprca\M|\mnfr\M|\mbronc|\mbull rid|\msteer wrestl|\mprorodeo'
    when 'dressage' then '\mdressage\M|\mpiaffe|\mfei\M'
    when 'eventing' then '\meventing\M|\mevent rider|\mcross[- ]country\M|\mhorse trials?\M'
    when 'hunter_jumper' then '\mjump(er|ers|ing)\M|\mhunters?\M|\mshow jump|\mgrand prix\M|\mequitation'
    when 'racing' then '\mthoroughbreds?\M|\mderby\M|\mstakes\M|\mjockeys?\M|\mracetracks?\M|\mhorse racing\M|\mfurlongs?\M|\mbreeders. cup\M|\mrace ?horses?\M|\mpari-?mutuel'
    when 'breeding' then '\mbreed(ing|er|ers)?\M|\mstallions?\M|\mfoal(s|ing)?\M|\mmares?\M|\mbroodmare|\msire|\mstud\M|\mpedigree'
    when 'training' then '\mtrain(ing|er|ers)?\M|\mgroundwork|\mhorsemanship|\mcolt start'
    when 'health' then '\mvet(s|erinary)?\M|\mcolic|\mlame(ness)?\M|\mhealth|\mdisease|\mvaccin|\mhoof|\mfarrier|\mnutrition|\minfect|\mehv|\mstrangles'
    when 'business' then '\mbusiness|\mmarket|\msales?\M|\mauction|\mprice|\minsurance|\mtax'
    when 'trail' then '\mtrail(s| rid)?\M|\mtrailhead|\mbackcountry'
    when 'youth' then '\myouth|\mjunior|\mkids?\M|\m4-h\M|\mpony club|\mhigh school\M|\mnhsra\M|\mteen'
    when 'western' then '\mwestern\M|\mcowboy|\mranch|\mquarter horse|\maqha\M'
    when 'english' then '\menglish\M|\mdressage\M|\mjump(er|ing)\M|\meventing\M|\mhunters?\M'
    else '$^' end, false)
$$;

create or replace function horsegpt.news_feed(p_scope text default 'all', p_topic text default null, p_source uuid default null,
  p_before timestamptz default null, p_limit integer default 30)
returns table(id uuid, title text, link text, published_at timestamptz, summary text, audio_url text, audio_type text,
  source_id uuid, source_name text, source_kind text, site_url text, topics text[])
language sql stable set search_path to '' as $function$
  select i.id, i.title, i.link, i.published_at, i.summary, i.audio_url, i.audio_type,
         s.id, s.name, s.kind, s.site_url, s.topics
  from horsegpt.news_items i join horsegpt.news_sources s on s.id = i.source_id
  where s.status = 'ok' and i.hidden_at is null
    and (p_topic is null or p_topic = any (s.topics) or horsegpt.news_topic_match(p_topic, i.title, i.summary))
    and (p_source is null or s.id = p_source)
    and (p_before is null or coalesce(i.published_at, i.fetched_at) < p_before)
    and (coalesce(p_scope, 'all') <> 'following' or exists (
          select 1 from horsegpt.news_follows f
          where f.user_id = (select auth.uid())
            and ((f.kind = 'source' and f.target = s.id::text)
              or (f.kind = 'topic' and (f.target = any (s.topics) or horsegpt.news_topic_match(f.target, i.title, i.summary))))))
  order by coalesce(i.published_at, i.fetched_at) desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$function$;

revoke all on function horsegpt.news_topic_match(text, text, text) from public, anon;
grant execute on function horsegpt.news_topic_match(text, text, text) to authenticated, service_role;

-- New feeds (each answered 200 with stories from the MacBook, Dec 16 2026 ~08:45Z).
insert into horsegpt.news_sources (name, kind, site_url, feed_url, topics, added_by) values
  ('Barrel Horse News', 'publication', 'https://barrelhorsenews.com', 'https://barrelhorsenews.com/feed/', array['barrel_racing','western','training','breeding'], null),
  ('WPRA', 'publication', 'https://wpra.com', 'https://wpra.com/feed/', array['barrel_racing','rodeo','roping'], null),
  ('NBHA', 'publication', 'https://nbha.com', 'https://nbha.com/feed/', array['barrel_racing','youth','western'], null),
  ('Team Roping Journal', 'publication', 'https://teamropingjournal.com', 'https://teamropingjournal.com/feed/', array['roping','rodeo','western'], null),
  ('NHSRA', 'publication', 'https://nhsra.com', 'https://nhsra.com/feed/', array['rodeo','youth','roping','barrel_racing'], null),
  ('NRHA', 'publication', 'https://nrha.com', 'https://nrha.com/feed/', array['reining','western','breeding'], null),
  ('NRCHA', 'publication', 'https://www.nrcha.com', 'https://www.nrcha.com/feed/', array['cutting','reining','western'], null),
  ('Thoroughbred Daily News', 'publication', 'https://www.thoroughbreddailynews.com', 'https://www.thoroughbreddailynews.com/feed/', array['racing','breeding','business'], null),
  ('Eventing Nation', 'publication', 'https://eventingnation.com', 'https://eventingnation.com/feed/', array['eventing','english'], null),
  ('The Plaid Horse', 'publication', 'https://www.theplaidhorse.com', 'https://www.theplaidhorse.com/feed/', array['hunter_jumper','english','youth'], null),
  ('Horse & Hound', 'publication', 'https://www.horseandhound.co.uk', 'https://www.horseandhound.co.uk/feed', array['english','hunter_jumper','eventing','racing'], null),
  ('Horse Illustrated', 'publication', 'https://www.horseillustrated.com', 'https://www.horseillustrated.com/feed/', array['general','health','trail','youth'], null),
  ('Horse Nation', 'publication', 'https://www.horsenation.com', 'https://www.horsenation.com/feed/', array['general','trail'], null),
  ('EQUUS', 'publication', 'https://equusmagazine.com', 'https://equusmagazine.com/feed', array['health','general','training'], null)
on conflict (feed_url) do nothing;

-- Broken feeds: these sites stopped serving a feed (404) or block readers (403). Turned off, not deleted.
update horsegpt.news_sources set status = 'off'
 where feed_url in (select feed_url from horsegpt.news_sources where name in ('Paulick Report', 'Practical Horseman', 'The Horse') and status = 'failing');
