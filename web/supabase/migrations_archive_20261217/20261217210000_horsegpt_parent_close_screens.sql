-- Parent and close-account screens (thread "Build parent view and account close screens", Dec 16).
-- 1. my_children_ai_training(): which of my child riders have my AI-training yes, so the parent can see and change it.
-- 2. Daily job: remove accounts closed more than inviter_reactivate_days (90) ago, via service_purge_closed_accounts().
-- Nothing else changes. Undo: web/supabase/undo/UNDO_20261217210000_horsegpt_parent_close_screens.sql

create or replace function horsegpt.my_children_ai_training()
returns table (child_id uuid)
language sql stable security definer set search_path = '' as $$
  select c.id from horsegpt_lockbox.child_riders c
  where c.guardian_link = horsegpt_lockbox.my_link() and c.moved_at is null
    and exists (select 1 from horsegpt_lockbox.consent_records r
                where r.child_id = c.id and r.purpose = 'ai_training' and r.withdrawn_at is null);
$$;
revoke all on function horsegpt.my_children_ai_training() from public, anon;
grant execute on function horsegpt.my_children_ai_training() to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-purge-closed-accounts', '20 9 * * *', 'select horsegpt.service_purge_closed_accounts(500)');
  end if;
end $$;
