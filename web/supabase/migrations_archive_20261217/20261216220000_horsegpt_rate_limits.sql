-- Rate limits on the sign-in-free functions (Kinnon, Dec 16 02:40Z).
-- invite_email_ok(code, email): at most 20 tries per IP and 10 per invite code in 10 minutes. Over the limit it
--   answers false, exactly like a wrong guess.
-- invite_preview(code): at most 30 per IP in 10 minutes. Over the limit it answers status 'unknown', exactly like
--   a code that does not exist.
-- submit_legal_request: at most 10 per IP per hour (on top of the existing 5 per email per day). Over the limit it
--   raises the same HG_LEGAL_LIMIT error as the email limit.
-- IP = first address in the x-forwarded-for header the API passes to the database; calls without it share one
-- 'no-ip' bucket. Only a sha256 of the IP and of the code/email is stored, kept 1 day, in the lockbox.
--
-- UNDO:
--   re-run horsegpt.invite_email_ok from 20261215230000_horsegpt_invites_profiles.sql,
--   horsegpt.invite_preview from 20261216170000_horsegpt_close_public_names.sql,
--   horsegpt.submit_legal_request from 20261216190000_horsegpt_legal_requests.sql; then
--   select cron.unschedule('horsegpt-rate-hits-cleanup');
--   drop function horsegpt_lockbox.rate_ok(text, text, int, interval); drop function horsegpt_lockbox.client_ip();
--   drop table horsegpt_lockbox.rate_hits;

create table if not exists horsegpt_lockbox.rate_hits (
  bucket text not null,
  key_hash text not null,
  hit_at timestamptz not null default now()
);
create index if not exists rate_hits_lookup on horsegpt_lockbox.rate_hits (bucket, key_hash, hit_at);
alter table horsegpt_lockbox.rate_hits enable row level security;
alter table horsegpt_lockbox.rate_hits force row level security;
revoke all on horsegpt_lockbox.rate_hits from public, anon, authenticated;

create or replace function horsegpt_lockbox.client_ip()
returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(btrim(split_part(
    coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'x-forwarded-for', ',', 1)), ''), 'no-ip');
$$;

-- Records the try and says whether it is still inside the limit.
create or replace function horsegpt_lockbox.rate_ok(p_bucket text, p_key text, p_max int, p_window interval)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_hash text := encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'); v_n int;
begin
  select count(*) into v_n from horsegpt_lockbox.rate_hits
   where bucket = p_bucket and key_hash = v_hash and hit_at > now() - p_window;
  insert into horsegpt_lockbox.rate_hits (bucket, key_hash) values (p_bucket, v_hash);
  return v_n < p_max;
end $$;
revoke all on function horsegpt_lockbox.rate_ok(text, text, int, interval), horsegpt_lockbox.client_ip()
  from public, anon, authenticated;

create or replace function horsegpt.invite_email_ok(p_code text, p_email text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_ip_ok boolean := horsegpt_lockbox.rate_ok('invite_email_ok:ip', horsegpt_lockbox.client_ip(), 20, interval '10 minutes');
        v_code_ok boolean := horsegpt_lockbox.rate_ok('invite_email_ok:code', coalesce(p_code, ''), 10, interval '10 minutes');
begin
  if not (v_ip_ok and v_code_ok) then
    return false;
  end if;
  return horsegpt.invite_status(p_code) = 'ok'
     and exists (select 1 from horsegpt.invite_links i
                 where i.code = p_code and i.invitee_email_hash = horsegpt.email_hash(coalesce(p_email, '')));
end $$;

create or replace function horsegpt.invite_preview(p_code text)
returns table (status text, inviter_name text, note text, team_page text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt_lockbox.rate_ok('invite_preview:ip', horsegpt_lockbox.client_ip(), 30, interval '10 minutes') then
    return query select 'unknown'::text, null::text, null::text, null::text;
    return;
  end if;
  return query
  select horsegpt.invite_status(p_code), null::text, null::text,
         case when horsegpt.invite_status(p_code) = 'ok' then (select p.name from horsegpt.profiles p where p.id = i.team_profile_id) end
  from (select 1) one
  left join horsegpt.invite_links i on i.code = p_code;
end $$;

create or replace function horsegpt.submit_legal_request(p_kind text, p_email text, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_recent int;
begin
  if not horsegpt_lockbox.rate_ok('submit_legal_request:ip', horsegpt_lockbox.client_ip(), 10, interval '1 hour') then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  if p_kind not in ('privacy', 'copyright', 'correction', 'parent') then
    raise exception 'HG_LEGAL_KIND' using errcode = 'P0001';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then
    raise exception 'HG_LEGAL_EMAIL' using errcode = 'P0001';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) >= 16000 then
    raise exception 'HG_LEGAL_PAYLOAD' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from horsegpt.legal_requests
    where lower(email) = lower(p_email) and created_at > now() - interval '1 day';
  if v_recent >= 5 then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  insert into horsegpt.legal_requests (kind, email, payload, submitted_by)
  values (p_kind, lower(p_email), p_payload, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.invite_email_ok(text, text), horsegpt.invite_preview(text),
  horsegpt.submit_legal_request(text, text, jsonb) from public;
grant execute on function horsegpt.invite_email_ok(text, text), horsegpt.invite_preview(text),
  horsegpt.submit_legal_request(text, text, jsonb) to anon, authenticated;

-- Hourly cleanup of tries older than 1 day (only if pg_cron is installed).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-rate-hits-cleanup', '17 * * * *',
      $c$delete from horsegpt_lockbox.rate_hits where hit_at < now() - interval '1 day'$c$);
  end if;
end $$;
