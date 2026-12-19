-- Worldwide result sources (Kinnon Dec 19 21:04 UTC). Add-only: new pipeline.sources rows with no client yet,
-- so the hourly run skips them until the Mac session adds <dir>/runbook.yaml and sets client_module.
-- CPRA (rank 47 in targets.yaml) already has its own row 'cpra'.
insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, fields_wanted, note) values
  ('fei_database', 'FEI database', 'https://data.fei.org', 'Olympic-sport results + horse/rider ids (jumping, dressage, eventing, endurance, reining, vaulting, driving)', 'none', 40, interval '7 days', 'events, results, horses, athletes', 'world; region World'),
  ('equipe_online', 'Equipe Online', 'https://online.equipe.com', 'show jumping + dressage live results (Europe, many national shows)', 'none', 41, interval '7 days', 'shows, classes, results, horses, riders', 'world; region Europe'),
  ('racing_australia', 'Racing Australia', 'https://www.racingaustralia.horse', 'thoroughbred racing results + horse records', 'none', 42, interval '7 days', 'meetings, results, horses, trainers', 'world; region Australia; address to verify'),
  ('british_horseracing_authority', 'British Horseracing Authority', 'https://www.britishhorseracing.com', 'racing results + horse records', 'none', 43, interval '7 days', 'results, horses', 'world; region UK + Ireland; address to verify'),
  ('france_galop', 'France Galop', 'https://www.france-galop.com', 'racing results + horse records', 'none', 44, interval '7 days', 'results, horses', 'world; region France; address to verify'),
  ('jra_and_hkjc', 'JRA and HKJC', 'https://www.hkjc.com', 'racing results', 'none', 45, interval '7 days', 'results, horses', 'world; region Japan + Hong Kong; address to verify'),
  ('pbr_global', 'PBR global', 'https://pbr.com', 'bull riding results all tours', 'none', 46, interval '7 days', 'events, rounds, riders, bulls', 'world; region US Brazil Canada Australia Mexico; address to verify'),
  ('abqm_brazil_quarter_horse', 'ABQM (Brazil Quarter Horse)', 'https://www.abqm.com.br', 'breed registry + show results (barrels, reining, cutting)', 'none', 48, interval '7 days', 'results, horses', 'world; region Brazil; address to verify'),
  ('tres_tambores_and_lnr_rodeo_barretos_etc', 'Tres Tambores and LNR rodeo (Barretos etc)', 'https://www.lnr.com.br', 'barrel racing + rodeo results', 'none', 49, interval '7 days', 'results, standings', 'world; region Brazil; address to verify'),
  ('abcra_campdraft_rodeo', 'ABCRA (campdraft + rodeo)', 'https://www.abcra.com.au', 'campdraft, rodeo and barrel results', 'none', 50, interval '7 days', 'results, standings', 'world; region Australia; address to verify'),
  ('apra_australian_pro_rodeo', 'APRA (Australian Pro Rodeo)', 'https://prorodeo.com.au', 'rodeo results PDFs + standings PDFs', 'none', 51, interval '7 days', 'results, standings', 'world; region Australia'),
  ('national_rodeo_association', 'National Rodeo Association', 'https://www.nationalrodeoassociation.com.au', 'rodeo + barrel results PDFs', 'none', 52, interval '7 days', 'results, draws', 'world; region Australia'),
  ('nbha_international_affiliates', 'NBHA international affiliates', 'https://nbha.com', 'barrel results outside the US', 'none', 53, interval '7 days', 'affiliate results', 'world; region Canada Australia Brazil Europe; address to verify'),
  ('canadian_barrel_and_reining_associations', 'Canadian barrel and reining associations', 'https://www.canadianbarrelracing.com', 'barrel + reining results', 'none', 54, interval '7 days', 'results', 'world; region Canada; address to verify'),
  ('nz_rodeo_cowboys_association', 'NZ Rodeo Cowboys Association', 'https://www.nzrodeo.co.nz', 'rodeo results', 'none', 55, interval '7 days', 'results, standings', 'world; region New Zealand; address to verify'),
  ('ewu_european_western', 'EWU and European western sport', 'https://www.ewu-bund.de', 'western sport results Germany/Europe', 'none', 56, interval '7 days', 'results', 'world; region Europe; address to verify'),
  ('federacion_mexicana_de_charreria', 'Federacion Mexicana de Charreria', 'https://www.fmcharreria.com', 'charreria results', 'none', 57, interval '7 days', 'results', 'world; region Mexico; address to verify'),
  ('horsetelex_and_rimondo', 'Horsetelex and Rimondo', 'https://www.horsetelex.com', 'European horse records + results', 'own', 58, interval '7 days', 'horses, pedigrees, results', 'world; region Europe; address to verify')
on conflict (slug) do nothing;
