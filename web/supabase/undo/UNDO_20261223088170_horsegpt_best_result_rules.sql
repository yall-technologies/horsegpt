-- Undo of 20261223088170_horsegpt_best_result_rules.sql. Put the older web version back first: the new one reads these settings.
delete from horsegpt.setting_definitions where key in ('best_fastest_sports', 'best_highest_sports', 'best_lowest_sports', 'best_skip_sources');
delete from horsegpt.system_settings where key in ('best_fastest_sports', 'best_highest_sports', 'best_lowest_sports', 'best_skip_sources');
