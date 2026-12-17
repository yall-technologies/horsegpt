do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'horsegpt-purge-closed-accounts') then
    perform cron.unschedule('horsegpt-purge-closed-accounts');
  end if;
end $$;
drop function if exists horsegpt.my_children_ai_training();
