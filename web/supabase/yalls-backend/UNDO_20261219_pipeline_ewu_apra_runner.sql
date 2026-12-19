-- Undo for 20261219_pipeline_ewu_apra_runner.sql: back to no runner module and the earlier due time.
update pipeline.sources set client_module = null, next_pull_at = '2026-12-19 21:05:44.644962+00'
 where slug in ('ewu_european_western', 'apra_australian_pro_rodeo');
