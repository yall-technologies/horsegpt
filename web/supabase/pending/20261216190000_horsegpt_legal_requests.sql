-- NOT APPLIED. Needs Kinnon's yes, and a backup from today of HorseGPT APP first (his rule, Dec 16 01:46Z).
-- Kept outside supabase/migrations on purpose so nothing applies it by accident.
-- Undo: supabase/pending/UNDO_20261216030000_horsegpt_legal_requests.sql
--
-- What it does:
-- 1. horsegpt.legal_requests: privacy/data requests, copyright notices, record corrections and parent
--    account requests sent from the public /legal forms. Row security forced; nobody can read rows
--    except HorseGPT admins. Anyone (signed in or not) can only add rows, through one checked function.
-- 2. horsegpt.accounts.age_group: the sign-up age group (13_17 or 18_plus). Under-13 sign-ups never reach
--    the database (the app stops them and points to a parent).

create table if not exists horsegpt.legal_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('privacy', 'copyright', 'correction', 'parent')),
  email text not null check (length(email) between 3 and 200),
  payload jsonb not null check (pg_column_size(payload) < 16000),
  status text not null default 'new' check (status in ('new', 'confirmed', 'in_review', 'done', 'refused', 'spam')),
  submitted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  admin_note text
);
create index if not exists legal_requests_email_day on horsegpt.legal_requests (lower(email), created_at);
alter table horsegpt.legal_requests enable row level security;
alter table horsegpt.legal_requests force row level security;
revoke all on horsegpt.legal_requests from anon, authenticated;
grant select, update on horsegpt.legal_requests to authenticated;
create policy legal_requests_admin_read on horsegpt.legal_requests for select to authenticated
  using (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())));
create policy legal_requests_admin_update on horsegpt.legal_requests for update to authenticated
  using (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())));

create or replace function horsegpt.submit_legal_request(p_kind text, p_email text, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_recent int;
begin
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
revoke all on function horsegpt.submit_legal_request(text, text, jsonb) from public;
grant execute on function horsegpt.submit_legal_request(text, text, jsonb) to anon, authenticated;

-- 2. Age group on accounts, written by the sign-up trigger.
alter table horsegpt.accounts add column if not exists age_group text check (age_group in ('13_17', '18_plus'));
comment on column horsegpt.accounts.age_group is 'Sign-up answer: 13_17 or 18_plus. Under 13 never makes an account (parent-managed accounts instead).';

create or replace function horsegpt.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := v_meta ->> 'invite_code';
  v_age text := v_meta ->> 'age_group';
  v_inv horsegpt.invite_links%rowtype;
begin
  if v_code is null or v_code = '' then
    raise exception 'HG_INVITE_REQUIRED: HorseGPT is invite-only' using errcode = 'P0001';
  end if;
  if v_age = 'under_13' then
    raise exception 'HG_UNDER_13: a parent or guardian sets up accounts for riders under 13' using errcode = 'P0001';
  end if;
  select * into v_inv from horsegpt.invite_links i where i.code = v_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = 'P0001';
  end if;
  if v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(new.email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = 'P0001';
  end if;
  insert into horsegpt.accounts (user_id, first_name, last_name, residence_state, is_18_plus, invited_by, invite_id, age_group)
  values (new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
          nullif(upper(v_meta ->> 'residence_state'), ''), null, v_inv.created_by, v_inv.id,
          case when v_age in ('13_17', '18_plus') then v_age end);
  update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_inv.id;
  insert into horsegpt_lockbox.links (user_id) values (new.id);
  return new;
end $$;
