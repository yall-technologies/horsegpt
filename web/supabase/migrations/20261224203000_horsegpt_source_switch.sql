-- An off switch for each outside source (SAAS-192). The list of outside sources already had a "killed" mark that the app's own
-- results obey, but the list was empty and records from the records database never looked at it. Now every source we hold is
-- listed with how its records are known, and the site leaves out the ones that are switched off.
-- Undo: supabase/undo/UNDO_20261224203000_horsegpt_source_switch.sql

alter table horsegpt.data_sources
  add column if not exists match_hosts text[] not null default '{}',
  add column if not exists match_labels text[] not null default '{}',
  add column if not exists match_refs text[] not null default '{}',
  add column if not exists match_reads text[] not null default '{}',
  add column if not exists killed_at timestamptz;
comment on column horsegpt.data_sources.match_hosts is 'Web addresses this source''s records come from. A site under one of them counts too.';
comment on column horsegpt.data_sources.match_labels is 'Names the records database gives this source.';
comment on column horsegpt.data_sources.match_refs is 'How this source''s record numbers start.';
comment on column horsegpt.data_sources.match_reads is 'Lookups that only ever show this source.';

insert into horsegpt.data_sources (name, kind, match_hosts, match_labels, match_refs, match_reads) values
  ('WPRA', 'wpra', array['wpra.com'], array['WPRA', 'wpra.com', 'wpra.com_archive', 'WPRA Pro Elite Sire Incentive (PESI)'], array['wpra-', 'wpra_', 'nd-'], array['horsegpt_wpra_']),
  ('PRCA', 'prca', array['prorodeo.com'], array['prca', 'PRCA results'], array['prca_'], array['horsegpt_prca_']),
  ('SaddleBook', 'platform', array['saddlebook.com'], array['SaddleBook'], array['sb-'], '{}'),
  ('Barrel Racing Report', 'platform', array['barrelracingreport.com'], '{}', '{}', '{}'),
  ('Oregon Barrel Racing', 'platform', array['oregonbarrelracing.com'], '{}', '{}', '{}'),
  ('SGP Events', 'platform', array['sgpevents.net'], array['SGP'], '{}', '{}'),
  ('SGP Brasil', 'platform', array['sgpsistema.com'], array['SGP Brasil'], array['sgpbr-'], '{}'),
  ('eBarrelRacing', 'platform', array['ebarrelracing.com'], array['eBarrelRacing'], array['ebr-'], '{}'),
  ('Better Barrel Races', 'association', array['betterbarrelraces.com'], array['BBR'], array['bbr-'], '{}'),
  ('NBHA', 'association', array['nbha.com'], array['NBHA'], array['nbha-'], '{}'),
  ('NextGen Rodeo', 'platform', array['nextgenrodeo.com'], array['NextGen'], '{}', '{}'),
  ('Wild West Promotions', 'producer', array['wildwestpromotions.com'], '{}', '{}', '{}'),
  ('Texan Barrel Race', 'producer', array['texanbarrelrace.com'], '{}', '{}', '{}'),
  ('Premier Women''s Rodeo', 'producer', array['premierwomensrodeo.com'], '{}', '{}', '{}'),
  ('Producers'' Google Sheets', 'other', array['docs.google.com'], array['google_sheets'], '{}', '{}'),
  ('IBRA', 'association', array['ibra.us'], array['IBRA'], array['ibra-'], '{}'),
  ('Barrel racing Italy (bpitaly)', 'association', array['bpitaly.eu'], array['bpitaly'], '{}', '{}'),
  ('Split Timing', 'platform', array['jvalz6oba5.execute-api.sa-east-1.amazonaws.com'], array['split_timing'], array['st-'], '{}'),
  ('Manitoba Barrel Racing Association', 'association', array['mbra.ca'], array['Manitoba Barrel Racing Association (MBRA)'], array['mbra-'], '{}'),
  ('SportEntry (Elite Youth Rodeo Association)', 'platform', array['sportentry.org'], array['SportEntry (Elite Youth Rodeo Association)'], array['sportentry-'], '{}'),
  ('Barrel Futurities of America', 'association', array['bfaworld.com'], array['BFA'], array['bfa-'], '{}'),
  ('SADDL', 'platform', array['saddl.app'], array['SADDL'], array['saddl-'], '{}'),
  ('Western Fortunes', 'producer', array['westernfortunes.com'], array['Western Fortunes'], array['wf-'], '{}'),
  ('Australian Professional Rodeo Association', 'association', array['prorodeo.com.au'], array['APRA', 'Australia: APRA, ABCRA, SCA, ASHS, AQHA Australia, Reining Australia (raw.abcra_apra)'], array['apra_'], '{}'),
  ('Australian Bushmen''s Campdraft and Rodeo', 'association', array['abcra.com.au'], array['ABCRA'], array['abcra_'], '{}'),
  ('Stockyard Events', 'producer', array['stockyardevents.com'], array['Stockyard'], '{}', '{}'),
  ('RodeoSystem', 'platform', array['rodeosystem.com'], array['RodeoSystem'], array['rs-'], '{}'),
  ('Barrel Entry Pro', 'platform', array['barrelentrypro.com'], array['BarrelEntryPro'], '{}', '{}'),
  ('AQHA Australia', 'association', '{}', array['AQHA Australia'], '{}', '{}'),
  ('Australian Stock Horse Society', 'association', '{}', array['ASHS'], '{}', '{}'),
  ('Keeneland', 'sale_company', array['keeneland.com'], array['keeneland', 'Keeneland'], '{}', '{}'),
  ('Fasig-Tipton', 'sale_company', array['fasigtipton.com'], array['fasigtipton', 'Fasig-Tipton'], '{}', '{}'),
  ('Arqana', 'sale_company', array['arqana.com'], array['arqana'], '{}', '{}'),
  ('Heritage Place', 'sale_company', array['heritageplace.com'], array['heritageplace'], '{}', '{}'),
  ('Pink Buckle', 'sale_company', array['pinkbuckle.com'], array['pinkbuckle', 'Pink Buckle'], '{}', '{}'),
  ('Western Bloodstock', 'sale_company', array['westernbloodstock.com'], array['westernbloodstock'], '{}', '{}'),
  ('Older sale records', 'other', '{}', array['equine_db sales'], '{}', '{}'),
  ('All Breed Pedigree', 'other', array['allbreedpedigree.com'], '{}', '{}', array['horsegpt_horse_', 'horsegpt_name_check']),
  ('Business directory', 'other', '{}', '{}', '{}', array['horsegpt_business_']),
  ('NRCHA', 'association', array['nrcha.com'], array['NRCHA results (already in yalls-backend raw."45col")'], array['eq_reined_cow_horse'], '{}'),
  ('NRHA', 'association', array['nrha.com'], array['NRHA show results (already in yalls-backend raw.cutting_racing)', 'nrha history (wave 2 pull)'], array['eq_reining'], '{}'),
  ('NCHA', 'association', array['nchacutting.com'], array['NCHA show results (already in yalls-backend raw.cutting_racing)'], array['eq_cutting'], '{}'),
  ('Scottsdale Arabian Show', 'association', '{}', array['scottsdale (wave 2 pull)'], '{}', '{}'),
  ('Wikipedia', 'other', array['wikipedia.org'], array['Wikipedia race/championship tables (CC BY-SA 4.0)', 'Wikipedia - Winnemucca Mule Race article'], '{}', '{}'),
  ('Wikidata', 'other', array['wikidata.org'], array['wikidata racing (wave 2 pull)'], '{}', '{}'),
  ('NIRA college rodeo', 'association', array['collegerodeo.com'], array['NIRA college rodeo standings + CNFR'], '{}', '{}'),
  ('Appaloosa Horse Club', 'association', array['appaloosa.com'], array['aphc more (wave 2 pull)', 'ApHC National Show class PDFs (laramuellerph.com, sub.appaloosa.com)'], '{}', '{}'),
  ('Quarter Horse Congress', 'association', array['quarterhorsecongress.net', 'quarterhorsecongress.com'], array['All American Quarter Horse Congress results + Super Sale'], '{}', '{}'),
  ('Ranch sorting and penning', 'association', '{}', array['ranch sorting penning (wave 2 pull)'], '{}', '{}'),
  ('Morgan shows', 'association', '{}', array['morgan (wave 2 pull)'], '{}', '{}'),
  ('IPRA', 'association', array['ipra-rodeo.com'], array['IPRA monthly results', 'IPRA monthly rodeo results'], '{}', '{}'),
  ('Palomino Horse Breeders', 'association', '{}', array['phba (wave 2 pull)'], '{}', '{}'),
  ('Thoroughbred graded stakes (TOBA)', 'association', array['toba.org'], array['TOBA graded stakes lists'], '{}', '{}'),
  ('Icelandic Horse Congress', 'association', '{}', array['usihc (wave 2 pull)'], '{}', '{}'),
  ('StartBox and EventingScores', 'platform', array['startboxscoring.com', 'eventingscores.com'], array['StartBox / EventingScores eventing archives', 'StartBox Scoring - eventing archives', 'StartBox Scoring - dressage shows'], '{}', '{}'),
  ('Gaited horse shows', 'association', '{}', array['gaited (wave 2 pull)'], '{}', '{}'),
  ('US Trotting Association', 'association', array['ustrotting.com'], array['usta harness (wave 2 pull)'], array['eq_racing_harness'], '{}'),
  ('National Steeplechase Association', 'association', array['nationalsteeplechase.com'], array['National Steeplechase Association results + standings'], array['eq_racing_steeplechase'], '{}'),
  ('Canadian Professional Rodeo Association', 'association', array['rodeocanada.com'], array['CPRA (Canada) results + standings'], '{}', '{}'),
  ('AERC endurance rides', 'association', array['aerc.org'], array['AERC endurance ride results'], '{}', '{}'),
  ('Working Ranch Cowboys Association', 'association', array['wrca.org'], array['WRCA ranch rodeo archives'], '{}', '{}'),
  ('State racing reports', 'other', '{}', array['state racing reports (wave 2 pull)', 'state racing commission annual reports (wave 2 pull)'], '{}', '{}'),
  ('Tevis Cup', 'association', array['teviscup.org'], array['Tevis Cup past results', 'Tevis Cup past ride results'], '{}', '{}'),
  ('Standardbred Canada', 'association', array['standardbredcanada.ca'], array['standardbred canada (wave 2 pull)'], '{}', '{}'),
  ('KWPN North America', 'association', '{}', array['kwpn na (wave 2 pull)'], '{}', '{}'),
  ('American Miniature Horse Association', 'association', '{}', array['amha minis (wave 2 pull)'], '{}', '{}'),
  ('American Paint Horse Association', 'association', array['apha.com'], array['APHA World Show / Halter Million (press.apha.com)', 'American Paint Horse Association - mounted shooting results/news'], '{}', '{}'),
  ('Racing history', 'other', '{}', array['racing history (wave 2 pull)'], '{}', '{}'),
  ('Percheron shows', 'association', '{}', array['percheron (wave 2 pull)'], '{}', '{}'),
  ('Saddlebred shows', 'association', '{}', array['saddlebred (wave 2 pull)'], '{}', '{}'),
  ('Western dressage', 'association', '{}', array['western dressage (wave 2 pull)'], '{}', '{}'),
  ('Friesian Horse Association', 'association', '{}', array['fhana (wave 2 pull)'], '{}', '{}'),
  ('Select Stallion Stakes', 'association', array['selectstallionstakes.com'], array['Select Stallion Stakes'], '{}', '{}'),
  ('Colorado Classic', 'association', array['coloradoclassicstallions.com'], array['Colorado Classic'], '{}', '{}'),
  ('Future Fortunes', 'association', array['futurefortunesinc.com'], array['Future Fortunes'], '{}', '{}'),
  ('Royal Crown', 'association', array['royalcrownrace.com'], array['Royal Crown'], '{}', '{}'),
  ('Cowboy State Stallions', 'association', array['cowboystatestallions.com'], array['Cowboy State Stallions'], '{}', '{}'),
  ('Riata Buckle', 'association', array['riatabuckle.com'], array['Riata Buckle'], '{}', '{}'),
  ('TQHA', 'association', array['tqha.com'], array['TQHA'], '{}', '{}'),
  ('C-N Futurity', 'association', array['cbarnquarterhorses.com'], array['C-N Futurity'], '{}', '{}'),
  ('Legendary Stakes', 'association', array['legendarystakes.com'], array['Legendary Stakes'], '{}', '{}'),
  ('Royal Crown Canada', 'association', array['royalcrowncanada.com'], array['Royal Crown Canada'], '{}', '{}'),
  ('VGBRA', 'association', array['vgbra.org', 'vgbrastallionincentive.com'], array['VGBRA'], '{}', '{}'),
  ('Blue Collar Breeders', 'association', array['bluecollarbreeders.com'], array['Blue Collar Breeders'], '{}', '{}'),
  ('Gold Buckle Futurities', 'association', array['goldbucklefuturities.com'], array['Gold Buckle Futurities'], '{}', '{}'),
  ('Tomorrow''s Legends', 'association', array['tomorrowslegendsllc.com'], array['Tomorrow''s Legends'], '{}', '{}'),
  ('Breeders Challenge', 'association', array['breederschallenge.com'], array['Breeders Challenge'], '{}', '{}'),
  ('Italian Incentive Futurity Sire', 'association', array['nbhaitaly.com'], array['Italian Incentive Futurity Sire'], '{}', '{}'),
  ('Top Shelf Breeders', 'association', array['topshelfbreeders.com'], array['Top Shelf Breeders'], '{}', '{}'),
  ('Ruby Buckle', 'association', array['therubybuckle.com'], array['Ruby Buckle'], '{}', '{}'),
  ('Gold Rush', 'association', array['goldrushincentive.com'], array['Gold Rush'], '{}', '{}'),
  ('5-State Breeders', 'association', array['5-statebreedersfuturity.com'], array['5-State Breeders'], '{}', '{}'),
  ('Legends of the South', 'association', array['thelegendsofthesouth.com'], array['Legends of the South'], '{}', '{}'),
  ('Triple Crown 100', 'association', array['triplecrown100.com'], array['Triple Crown 100'], '{}', '{}'),
  ('Cornhusker Futurity', 'association', array['cornhuskerfuturity.com'], array['Cornhusker Futurity'], '{}', '{}'),
  ('Ropers Classic', 'association', array['ropersclassic.net'], array['Ropers Classic'], '{}', '{}'),
  ('FHI', 'association', array['goforbrokeproductions.com'], array['FHI'], '{}', '{}'),
  ('Southwest Desert Classic', 'association', array['swdclassic.com'], array['Southwest Desert Classic'], '{}', '{}'),
  ('Solo Select Incentive', 'association', array['soloselecthorses.com'], array['Solo Select Incentive'], '{}', '{}'),
  ('Breeders Elite', 'association', array['thebreederselite.com'], array['Breeders Elite'], '{}', '{}'),
  ('Young Guns League', 'association', array['younggunsleague.com'], array['Young Guns League'], '{}', '{}'),
  ('JJBI', 'association', array['jjclassic.com', 'ubra.org', 'doczz.net'], array['JJBI'], '{}', '{}'),
  ('BRN4D Incentive', 'association', array['brn4dif.org'], array['BRN4D Incentive'], '{}', '{}'),
  ('Gridiron Futurity', 'association', array['thproductionsllc.com'], array['Gridiron Futurity'], '{}', '{}'),
  ('Top Gun Breeders', 'association', array['americanropehorse.com'], array['Top Gun Breeders'], '{}', '{}'),
  ('BRIF', 'association', array['barrelbash.com'], array['BRIF'], '{}', '{}'),
  ('ABHA (Australia)', 'association', array['stocklive.com.au'], array['ABHA (Australia)'], '{}', '{}'),
  ('Horse Hotline', 'association', array['horsehotline.net'], array['Horse Hotline'], '{}', '{}'),
  ('Nexus Incentive', 'association', array['nexusincentive.com'], array['Nexus Incentive'], '{}', '{}'),
  ('3-Rivers Futurity and Out West', 'association', array['proudfit323.wixsite.com'], array['3-Rivers Futurity', 'Out West Stallion Incentive'], '{}', '{}')
on conflict (name) do update set match_hosts = excluded.match_hosts, match_labels = excluded.match_labels,
  match_refs = excluded.match_refs, match_reads = excluded.match_reads;

-- Off or on, with a reason in the audit log. Nothing is deleted, so on brings every record back.
create or replace function horsegpt.admin_source_switch(p_source uuid, p_off boolean, p_reason text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_was boolean;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can switch a source' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.setting_int('audit_reason_min') then raise exception 'Write a longer reason' using errcode = '22023'; end if;
  select d.killed into v_was from horsegpt.data_sources d where d.id = p_source for update;
  if v_was is null then raise exception 'That source is not on the list' using errcode = 'P0002'; end if;
  if v_was = p_off then return false; end if;
  update horsegpt.data_sources set killed = p_off, killed_at = case when p_off then now() end where id = p_source;
  perform horsegpt.audit_write(case when p_off then 'source.off' else 'source.on' end, 'data_source', p_source::text,
    jsonb_build_object('off', v_was), jsonb_build_object('off', p_off), p_reason);
  return true;
end $$;

-- A site that isn't on the list yet, known by its web address.
create or replace function horsegpt.admin_source_add(p_name text, p_host text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_host text := regexp_replace(lower(btrim(coalesce(p_host, ''))), '^(https?://)?(www\.)?([^/:?#]+).*$', '\3');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can add a source' using errcode = '42501'; end if;
  if v_host !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then raise exception 'That is not a web address' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.data_sources d where v_host = any (d.match_hosts)) then raise exception 'That web address is already on the list' using errcode = '23505'; end if;
  insert into horsegpt.data_sources (name, kind, match_hosts) values (btrim(p_name), 'other', array[v_host]) returning id into v_id;
  perform horsegpt.audit_write('source.add', 'data_source', v_id::text, null, jsonb_build_object('name', btrim(p_name), 'host', v_host), null);
  return v_id;
end $$;

-- The app's own events obey the switch like its results already do. Admins still see them.
create or replace function horsegpt.source_shown(p_source uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.data_sources d where d.id = p_source and d.killed) or horsegpt.is_admin();
$$;
drop policy if exists events_source_on on horsegpt.events;
create policy events_source_on on horsegpt.events as restrictive for select to authenticated
  using (data_source_id is null or horsegpt.source_shown(data_source_id));

revoke all on function horsegpt.admin_source_switch(uuid, boolean, text), horsegpt.admin_source_add(text, text), horsegpt.source_shown(uuid) from public, anon, authenticated;
grant execute on function horsegpt.admin_source_switch(uuid, boolean, text), horsegpt.admin_source_add(text, text), horsegpt.source_shown(uuid) to authenticated;
