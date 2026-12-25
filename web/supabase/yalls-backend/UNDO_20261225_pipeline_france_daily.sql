-- Puts France Galop back to every 7 days.
update pipeline.sources set repull_every = interval '7 days', updated_at = now()
where client_module = 'france_galop' and repull_every = interval '1 day';
