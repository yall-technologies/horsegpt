-- Plain summary: the join page check (invite_preview) can be called before sign-in by anyone holding an invite code.
-- Kinnon's rule is that no personal name or personal text is shown publicly, so it now returns only the invite's
-- status and the team page (a business name). The inviter's name and personal note are no longer returned.
-- UNDO: re-run the invite_preview definition from 20261216140000_horsegpt_profiles_social.sql.
create or replace function horsegpt.invite_preview(p_code text)
returns table (status text, inviter_name text, note text, team_page text)
language sql stable security definer set search_path = '' as $$
  select horsegpt.invite_status(p_code),
         null::text,
         null::text,
         case when horsegpt.invite_status(p_code) = 'ok' then (select p.name from horsegpt.profiles p where p.id = i.team_profile_id) end
  from (select 1) one
  left join horsegpt.invite_links i on i.code = p_code;
$$;
revoke all on function horsegpt.invite_preview(text) from public;
grant execute on function horsegpt.invite_preview(text) to anon, authenticated;
