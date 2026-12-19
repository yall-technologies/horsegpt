-- Waivers and contracts with e-signature (PRD row 95, "Contracts, waivers and e-signatures").
-- A farm, business, trainer or event page's owner or admins write a form (liability waiver, boarding or lesson
-- agreement). Members open its link and sign by typing their full name and ticking "I agree". A parent or guardian
-- signs for a rider under 18. Each signature keeps a frozen copy of the exact text signed (and its SHA-256), the
-- typed name, the signer's account and the time, so changing the form later never changes what someone signed.
-- Signers see their own signatures; the page owner and admins see every signature on their forms. Nothing is
-- deleted: a form is retired (active = false), signatures stay.
-- Undo: web/supabase/undo/UNDO_20261217350000_horsegpt_waivers.sql

create table if not exists horsegpt.waiver_forms (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text not null check (char_length(btrim(body)) between 20 and 20000),
  kind text not null default 'waiver' check (kind in ('waiver', 'boarding', 'lesson', 'training', 'sale', 'other')),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists waiver_forms_profile_idx on horsegpt.waiver_forms (profile_id, active);

create table if not exists horsegpt.waiver_signatures (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references horsegpt.waiver_forms (id) on delete restrict,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  signer_user_id uuid not null references auth.users (id) on delete restrict,
  typed_name text not null check (char_length(btrim(typed_name)) between 3 and 120),
  for_minor_name text check (for_minor_name is null or char_length(btrim(for_minor_name)) between 2 and 120),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  title_signed text not null,
  body_signed text not null,
  body_sha256 text not null,
  signed_at timestamptz not null default now()
);
create index if not exists waiver_signatures_form_idx on horsegpt.waiver_signatures (form_id, signed_at desc);
create index if not exists waiver_signatures_signer_idx on horsegpt.waiver_signatures (signer_user_id, signed_at desc);

alter table horsegpt.waiver_forms enable row level security;
alter table horsegpt.waiver_forms force row level security;
alter table horsegpt.waiver_signatures enable row level security;
alter table horsegpt.waiver_signatures force row level security;

-- Forms: any member may read an active form (so the sign link works); owners/admins read all of theirs.
drop policy if exists waiver_forms_select on horsegpt.waiver_forms;
create policy waiver_forms_select on horsegpt.waiver_forms for select to authenticated
  using ((active and horsegpt.is_member()) or horsegpt.is_team_admin(profile_id) or horsegpt.is_admin());
-- Signatures: the signer, the page owner/admins, HorseGPT staff.
drop policy if exists waiver_signatures_select on horsegpt.waiver_signatures;
create policy waiver_signatures_select on horsegpt.waiver_signatures for select to authenticated
  using (signer_user_id = (select auth.uid()) or horsegpt.is_team_admin(profile_id) or horsegpt.is_admin());
revoke all on horsegpt.waiver_forms, horsegpt.waiver_signatures from anon;
grant select on horsegpt.waiver_forms, horsegpt.waiver_signatures to authenticated;

-- Save a form (new when p_id is null). Page owner or page admin only.
create or replace function horsegpt.waiver_form_save(p_id uuid, p_profile uuid, p_title text, p_body text, p_kind text default 'waiver', p_active boolean default true)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_profile uuid := p_profile;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is not null then select f.profile_id into v_profile from horsegpt.waiver_forms f where f.id = p_id; end if;
  if v_profile is null or not horsegpt.is_team_admin(v_profile) then raise exception 'HG_NOT_ALLOWED: only the page owner or its admins can do that' using errcode = '42501'; end if;
  if p_id is null then
    insert into horsegpt.waiver_forms (profile_id, title, body, kind, active, created_by)
    values (v_profile, btrim(p_title), btrim(p_body), coalesce(p_kind, 'waiver'), coalesce(p_active, true), v_me) returning id into v_id;
  else
    update horsegpt.waiver_forms set title = btrim(p_title), body = btrim(p_body), kind = coalesce(p_kind, kind),
      active = coalesce(p_active, active), updated_at = now() where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

-- Sign. Typed full name + agree (checked on the screen). p_for_minor = the rider's name when a parent signs for a child.
create or replace function horsegpt.waiver_sign(p_form uuid, p_typed_name text, p_for_minor text default null, p_horse text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.waiver_forms%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.waiver_forms where id = p_form and active;
  if not found then raise exception 'HG_NOT_FOUND: this form is not open for signing' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_typed_name, ''))) < 3 then raise exception 'HG_NAME: type your full name to sign' using errcode = '22023'; end if;
  insert into horsegpt.waiver_signatures (form_id, profile_id, signer_user_id, typed_name, for_minor_name, horse_name, title_signed, body_signed, body_sha256)
  values (f.id, f.profile_id, v_me, btrim(p_typed_name), nullif(btrim(coalesce(p_for_minor, '')), ''), nullif(left(btrim(coalesce(p_horse, '')), 120), ''),
          f.title, f.body, encode(extensions.digest(f.body, 'sha256'), 'hex'))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.waiver_form_save(uuid, uuid, text, text, text, boolean), horsegpt.waiver_sign(uuid, text, text, text) from public, anon;
grant execute on function horsegpt.waiver_form_save(uuid, uuid, text, text, text, boolean), horsegpt.waiver_sign(uuid, text, text, text) to authenticated;
