-- Undo: remove only the world source rows that still have no client and were never pulled.
delete from pipeline.sources where client_module is null and last_pulled_at is null and slug in (
  'fei_database',
  'equipe_online',
  'racing_australia',
  'british_horseracing_authority',
  'france_galop',
  'jra_and_hkjc',
  'pbr_global',
  'abqm_brazil_quarter_horse',
  'tres_tambores_and_lnr_rodeo_barretos_etc',
  'abcra_campdraft_rodeo',
  'apra_australian_pro_rodeo',
  'national_rodeo_association',
  'nbha_international_affiliates',
  'canadian_barrel_and_reining_associations',
  'nz_rodeo_cowboys_association',
  'ewu_european_western',
  'federacion_mexicana_de_charreria',
  'horsetelex_and_rimondo'
);
