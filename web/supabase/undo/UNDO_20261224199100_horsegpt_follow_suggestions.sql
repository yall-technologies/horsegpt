-- Undoes 20261224199100. Nobody's follows change.
drop function if exists horsegpt.follow_suggestions();
delete from horsegpt.setting_definitions where key = 'follow_suggestions_shown';
delete from horsegpt.system_settings where key = 'follow_suggestions_shown';
