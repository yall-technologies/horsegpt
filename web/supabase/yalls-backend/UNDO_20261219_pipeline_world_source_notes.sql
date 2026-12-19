-- Undo for 20261219_pipeline_world_source_notes.sql: puts back the url and note each row had before.
update pipeline.sources set url = 'https://www.abcra.com.au', note = 'world; region Australia; address to verify' where slug = 'abcra_campdraft_rodeo';
update pipeline.sources set url = 'https://www.abqm.com.br', note = 'world; region Brazil; address to verify' where slug = 'abqm_brazil_quarter_horse';
update pipeline.sources set url = 'https://www.britishhorseracing.com', note = 'world; region UK + Ireland; address to verify' where slug = 'british_horseracing_authority';
update pipeline.sources set url = 'https://www.canadianbarrelracing.com', note = 'world; region Canada; address to verify' where slug = 'canadian_barrel_and_reining_associations';
update pipeline.sources set url = 'https://www.ewu-bund.de', note = 'world; region Europe; address to verify' where slug = 'ewu_european_western';
update pipeline.sources set url = 'https://www.fmcharreria.com', note = 'world; region Mexico; address to verify' where slug = 'federacion_mexicana_de_charreria';
update pipeline.sources set url = 'https://data.fei.org', note = 'world; region World' where slug = 'fei_database';
update pipeline.sources set url = 'https://www.france-galop.com', note = 'world; region France; address to verify' where slug = 'france_galop';
update pipeline.sources set url = 'https://www.hkjc.com', note = 'world; region Japan + Hong Kong; address to verify' where slug = 'jra_and_hkjc';
update pipeline.sources set url = 'https://www.nationalrodeoassociation.com.au', note = 'world; region Australia' where slug = 'national_rodeo_association';
update pipeline.sources set url = 'https://www.nzrodeo.co.nz', note = 'world; region New Zealand; address to verify' where slug = 'nz_rodeo_cowboys_association';
update pipeline.sources set url = 'https://www.racingaustralia.horse', note = 'world; region Australia; address to verify' where slug = 'racing_australia';
update pipeline.sources set url = 'https://www.lnr.com.br', note = 'world; region Brazil; address to verify' where slug = 'tres_tambores_and_lnr_rodeo_barretos_etc';
