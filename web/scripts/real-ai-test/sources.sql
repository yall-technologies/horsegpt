-- Where each hand-copied public fact came from on the live site, so answers can cite it as they would there.
create temp table src(s text, f text, v text, u text, t text);
insert into src values
('Dash For Cash','dam','Find A Buyer 66%','https://stallioncompare.com/horse/dash-for-cash','Dash For Cash (1973) – Pedigree & Profile | StallionCompare'),
('Dash For Cash','dam','Find A Buyer (TB)','https://www.aqha.com/-/dash-for-cash-c.-1978','Dash For Cash, c. 1978'),
('Dash For Cash','dam','Find A Buyer, by%','https://www.6666ranch.com/stallion-dash-for-cash','Dash For Cash - 6666 Ranch'),
('Dash For Cash','dam','Find A Buyer','https://www.aqha.com/-/dash-for-cash','Dash For Cash - AQHA'),
('Dash For Cash','sire','%','https://www.aqha.com/-/dash-for-cash-c.-1978','Dash For Cash, c. 1978'),
('Dash For Cash','%','%','https://en.wikipedia.org/wiki/Dash_For_Cash','Dash For Cash'),
('Dash Ta Fame','total_aqha_foals','%','https://qstallions.com/Report?id=533&which=5','QStallions - DASH TA FAME'),
('Dash Ta Fame','barrel_foal_earnings','%','https://qstallions.com/Report?id=533&which=5','QStallions - DASH TA FAME'),
('Dash Ta Fame','all_time_barrel_sire_rank','%','https://www.si.com/fannation/rodeo/news/dash-ta-fame-reigns-supreme-on-all-time-barrel-racing-leaderboards','Dash Ta Fame Reigns Supreme on All-Time Barrel Racing Leaderboards'),
('Dash Ta Fame','%','%','https://www.cornhuskerfuturity.com/stallions/dash-ta-fame','Dash Ta Fame | Cornhusker'),
('Doc Bar','relationship_to_three_bars','%','https://en.wikipedia.org/wiki/Three_Bars','Three Bars (Wikipedia)'),
('Doc Bar','%','%','https://en.wikipedia.org/wiki/Doc_Bar','Doc Bar (Wikipedia)'),
('Easy Jet','%','%','https://en.wikipedia.org/wiki/Easy_Jet_(horse)','Easy Jet (horse) (Wikipedia)'),
('Find A Buyer','%','%','https://stallioncompare.com/horse/dash-for-cash','Dash For Cash (1973) – Pedigree & Profile | StallionCompare'),
('Frenchmans Guy','sire','%','https://www.aqha.com/-/frenchmans-guy','Frenchmans Guy - AQHA'),
('Frenchmans Guy','%','%','https://www.royalvistaranches.com/stallions1/frenchmans-guy','Frenchmans Guy'),
('%Professional Rodeo%','%','%','https://en.wikipedia.org/wiki/List_of_Professional_Rodeo_Cowboys_Association_Champions','List of Professional Rodeo Cowboys Association Champions (Wikipedia)'),
('Barrel racing and%','%','%','https://en.wikipedia.org/wiki/List_of_Professional_Rodeo_Cowboys_Association_Champions','List of Professional Rodeo Cowboys Association Champions (Wikipedia)'),
('Barrel racing','%','%','https://en.wikipedia.org/wiki/Barrel_racing','Barrel racing (Wikipedia)'),
('Cloverleaf%','barrel_layout','%','https://blazinhotperformance.com/blog/barrel-racing-basics-learning-the-pattern','Barrel Racing Basics: Learning the Pattern Correctly | BHP'),
('Cloverleaf%','%','%','https://barrelracingalliance.com/learn','Learn - BRIA Barrel Racing Industry Alliance'),
('NBHA Kansas%','%','%','https://sites.google.com/view/nbhaks01','NBHA Kansas 01'),
('WPRA derby','%','%','https://wpra.com/futurity-derby-program','Futurity/Derby Program - WPRA'),
('WPRA futurity','%','%','https://wpra.com/futurity-derby-program','Futurity/Derby Program - WPRA'),
('WPRA standard barrel%','%','%','https://rankequine.com/barrel-racing-pattern','Barrel Racing Pattern: Measurements & Diagram | Rank Equine'),
('WPRA standard pattern','%','%','https://barrelhorsenews.com/barrel-racing-articles/in-the-arena/standard-pattern-barrel-racing-records','Standard Pattern Barrel Racing Records - Barrel Horse News'),
('WPRA Standard Pattern Rodeo%','%','%','https://www.si.com/fannation/rodeo/news/kathy-grimes-and-kg-just-money-smash-wpra-standard-pattern-rodeo-record','Kathy Grimes and KG Just Money Smash WPRA Standard Pattern Rodeo Record');
insert into horsegpt.web_sources(url_canonical, domain, title) select distinct on (u) u, split_part(u,'/',3), t from src on conflict do nothing;
update horsegpt.known_facts k set source_id = (select w.id from src join horsegpt.web_sources w on w.url_canonical = src.u
  where k.subject_ref like src.s and k.field like src.f and k.value like src.v
  order by (src.f = '%'), (src.v like '%\%'), length(src.v) desc limit 1) where k.subject_ref <> 'Guns R For Thunder' and k.source_id is null;
update horsegpt.known_facts set app_path = '/horse/36e7ab14887a' where subject_ref = 'Guns R For Thunder';
do $$ begin if exists (select 1 from horsegpt.known_facts where created_via = 'admin' and source_id is null and app_path is null) then raise exception 'a test fact has no source'; end if; end $$;
