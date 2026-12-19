-- Dec 19 2026: hand EWU and APRA to the scheduled runner now that their first full pulls are loaded
-- (load runs 44, 45, 49). Next pull a week out, since both were just pulled in full.
-- Undo: UNDO_20261219_pipeline_ewu_apra_runner.sql.
update pipeline.sources set client_module = 'ewu', next_pull_at = now() + interval '7 days'
 where slug = 'ewu_european_western' and client_module is null;
update pipeline.sources set client_module = 'apra', next_pull_at = now() + interval '7 days'
 where slug = 'apra_australian_pro_rodeo' and client_module is null;
