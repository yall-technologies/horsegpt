-- Undoes 20261226090000. Put the older web version back first: the new one reads these rows.
delete from horsegpt.setting_definitions where key in ('coggins_pdf_pages', 'coggins_pdf_letters', 'coggins_pdf_enough');
delete from horsegpt.system_settings where key in ('coggins_pdf_pages', 'coggins_pdf_letters', 'coggins_pdf_enough');
