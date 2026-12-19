-- Dec 19 2026: world source rows (added by f152164) - two corrected addresses and what each site allows.
-- Touches only pipeline.sources url and note on these rows. Undo: UNDO_20261219_pipeline_world_source_notes.sql.
-- NZ: nzrca.co.nz was checked and is a racing club, not rodeo; url left as nzrodeo.co.nz with a note.
update pipeline.sources set note = note || ' | Dec 19: nzrca.co.nz turned out to be a racing club, not rodeo; nzrodeo.co.nz does not answer; right address unknown.' where slug = 'nz_rodeo_cowboys_association';
update pipeline.sources set url = 'https://ewu-bund.com' where slug = 'ewu_european_western';
update pipeline.sources set note = note || ' | Dec 19: BLOCKED - bot wall (DataDome captcha, 403); not evaded.' where slug = 'fei_database';
update pipeline.sources set note = note || ' | Dec 19: robots.txt disallows all readers except search engines; not pulled.' where slug = 'racing_australia';
update pipeline.sources set note = note || ' | Dec 19: robots.txt disallows /feeds/ (the results feed) and asks 10s between requests; not pulled.' where slug = 'british_horseracing_authority';
update pipeline.sources set note = note || ' | Dec 19: results are per-meeting pages /fr/courses/reunion/YYYYMMDD/ID; robots allows; reader not built yet.' where slug = 'france_galop';
update pipeline.sources set note = note || ' | Dec 19: HKJC results page (racing.hkjc.com/en-us/local/information/localresults) fills in by script; reader not built yet. JRA not checked.' where slug = 'jra_and_hkjc';
update pipeline.sources set note = note || ' | Dec 19: robots.txt disallows all and the home page returns 403; not pulled.' where slug = 'abqm_brazil_quarter_horse';
update pipeline.sources set note = note || ' | Dec 19: lnr.com.br does not answer (no connection); right address unknown.' where slug = 'tres_tambores_and_lnr_rodeo_barretos_etc';
update pipeline.sources set note = note || ' | Dec 19: site has news and rule PDFs only; no results files found in its media feed.' where slug = 'abcra_campdraft_rodeo';
update pipeline.sources set note = note || ' | Dec 19: robots.txt disallows /_uploads/ and /_docs/, where its files live; not pulled.' where slug = 'national_rodeo_association';
update pipeline.sources set note = note || ' | Dec 19: canadianbarrelracing.com does not answer; right address unknown.' where slug = 'canadian_barrel_and_reining_associations';
update pipeline.sources set note = note || ' | Dec 19: site returns 522 (server down).' where slug = 'federacion_mexicana_de_charreria';
