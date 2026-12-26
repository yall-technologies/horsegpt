-- Undo of 20261226110000_horsegpt_papers_settings.sql: takes the added rows out again.
delete from horsegpt.format_profiles f where f.name = 'Health certificate (CVI), any state'
   and not exists (select 1 from horsegpt.uploads u where u.template_id = f.id);
delete from horsegpt.prompts where key = 'uploads.form';
delete from horsegpt.feature_flags where key in ('paper_reader_on', 'coggins_reader_on', 'paper_forms_reader_on', 'paper_links_on');
delete from horsegpt.setting_definitions where key in ('upload_files_at_once', 'paper_page_size', 'paper_expiring_days', 'paper_share_days', 'paper_required_kinds', 'paper_storage_gb');
delete from horsegpt.system_settings where key in ('upload_files_at_once', 'paper_page_size', 'paper_expiring_days', 'paper_share_days', 'paper_required_kinds', 'paper_storage_gb');
