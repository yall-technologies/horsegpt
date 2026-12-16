-- Test for 20261217093000_horsegpt_phone_first_v2. Run INSIDE begin ... rollback (nothing is kept):
--   psql -v ON_ERROR_STOP=1 -1 -f test/phone_first_v2.sql   with a final ROLLBACK (the runner appends it).
-- Uses one existing non-admin member as the inviter. Every check raises on failure.
\set member '39cbb18a-cde3-4619-b025-5810c5ba5997'
create temp table t_out(k text, v text) on commit drop;
grant all on t_out to authenticated, anon;

do $$ begin
  assert horsegpt.phone_e164('(406) 555-0142') = '+14065550142', 'e164 us 10';
  assert horsegpt.phone_e164('1-406-555-0142') = '+14065550142', 'e164 us 11';
  assert horsegpt.phone_e164('+1 406 555 0142') = '+14065550142', 'e164 plus';
  assert horsegpt.phone_e164('+44 7700 900123') = '+447700900123', 'e164 uk';
  assert horsegpt.phone_hash('(406) 555-0142') = horsegpt.phone_hash('+14065550142'), 'hash same';
  assert horsegpt.phone_hash('+' || '14065550142') = horsegpt.phone_hash('406.555.0142'), 'hash supabase form';
  assert horsegpt.phone_valid('406-555-0142'), 'valid us';
  assert not horsegpt.phone_valid('555-0142'), 'too short';
  assert not horsegpt.phone_valid('(106) 555-0142'), 'bad area code';
  raise notice 'PASS 1 number format';
end $$;

-- member makes a phone invite
select set_config('request.jwt.claims', json_build_object('sub', :'member', 'role', 'authenticated')::text, true);
select set_config('request.jwt.claim.sub', :'member', true);
set local role authenticated;
insert into t_out select 'code', code from horsegpt.create_phone_invite('(406) 555-0142', 'test v2', 'text');
insert into t_out select 'code2', code from horsegpt.create_phone_invite('406 555 0143', 'test v2 b', 'text');
insert into t_out select 'mine', email from horsegpt.my_invites() where label = 'test v2';
do $$ begin
  begin perform horsegpt.create_phone_invite('12345', null, 'text'); raise exception 'bad phone accepted';
  exception when others then if sqlerrm not like 'HG_BAD_PHONE%' then raise; end if; end;
end $$;
reset role;
do $$ begin
  assert (select v from t_out where k = 'mine') = '+14065550142', 'my_invites shows number';
  assert (select phone from horsegpt_lockbox.invite_contacts c join horsegpt.invite_links i on i.id = c.invite_id
          where i.code = (select v from t_out where k='code')) = '+14065550142', 'lockbox phone';
  raise notice 'PASS 2 phone invite made, shows in my_invites';
end $$;

-- signed-out checks
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
insert into t_out select 'ok_right', horsegpt.invite_phone_ok((select v from t_out where k='code'), '406-555-0142')::text;
insert into t_out select 'ok_wrong', horsegpt.invite_phone_ok((select v from t_out where k='code'), '406-555-0199')::text;
insert into t_out select 'hint', horsegpt.invite_phone_hint((select v from t_out where k='code'));
do $$ begin
  begin perform horsegpt.create_phone_invite('4065550150', null, 'text'); raise exception 'anon made invite';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select v from t_out where k='ok_right') = 'true', 'phone ok right';
  assert (select v from t_out where k='ok_wrong') = 'false', 'phone ok wrong';
  assert (select v from t_out where k='hint') = '42', 'hint last 2';
  raise notice 'PASS 3 signed-out match, hint, no anon invites';
end $$;

-- sign-up the way Supabase does it (phone stored as digits with country code, no +)
do $$ declare v_id uuid := gen_random_uuid(); v_code text := (select v from t_out where k='code'); begin
  insert into auth.users (instance_id, id, aud, role, phone, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', '14065550142',
          jsonb_build_object('invite_code', v_code, 'first_name', 'Test', 'last_name', 'Phone', 'age_group', '18_plus', 'residence_state', 'MT'),
          '{"provider":"phone","providers":["phone"]}', now(), now());
  assert exists (select 1 from horsegpt.accounts where user_id = v_id), 'account made';
  assert (select used_by from horsegpt.invite_links where code = v_code) = v_id, 'invite used';
  insert into t_out values ('uid', v_id::text);
  raise notice 'PASS 4 phone sign-up with invite';
end $$;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
insert into t_out select 'resume', horsegpt.invite_phone_resume_ok((select v from t_out where k='code'), '(406) 555-0142')::text;
insert into t_out select 'resume_wrong', horsegpt.invite_phone_resume_ok((select v from t_out where k='code'), '(406) 555-0143')::text;
insert into t_out select 'status_used', horsegpt.invite_status((select v from t_out where k='code'));
reset role;
do $$ begin
  assert (select v from t_out where k='resume') = 'true', 'resume half-done';
  assert (select v from t_out where k='resume_wrong') = 'false', 'resume other number';
  assert (select v from t_out where k='status_used') = 'used', 'status used';
  update auth.users set phone_confirmed_at = now() where id = (select v from t_out where k='uid')::uuid;
  raise notice 'PASS 5 resume only for same number, unconfirmed';
end $$;
set local role anon;
insert into t_out select 'resume_after', horsegpt.invite_phone_resume_ok((select v from t_out where k='code'), '(406) 555-0142')::text;
reset role;
do $$ begin
  assert (select v from t_out where k='resume_after') = 'false', 'no resume once confirmed';
  raise notice 'PASS 6 no resume after code typed';
end $$;

-- one account per number; wrong number on an invite is refused
do $$ begin
  begin
    insert into auth.users (instance_id, id, aud, role, phone, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '14065550142',
            jsonb_build_object('invite_code', (select v from t_out where k='code2'), 'first_name','A','last_name','B','age_group','18_plus'), now(), now());
    raise exception 'second account on same number allowed';
  exception when unique_violation then null; when raise_exception then if sqlerrm not like 'HG_%' then raise; end if; end;
  begin
    insert into auth.users (instance_id, id, aud, role, phone, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '14065550177',
            jsonb_build_object('invite_code', (select v from t_out where k='code2'), 'first_name','A','last_name','B','age_group','18_plus'), now(), now());
    raise exception 'wrong number accepted';
  exception when raise_exception then if sqlerrm not like 'HG_INVITE_EMAIL%' then raise; end if; end;
  begin
    insert into auth.users (instance_id, id, aud, role, phone, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '14065550188',
            jsonb_build_object('first_name','A','last_name','B','age_group','18_plus'), now(), now());
    raise exception 'no-invite sign-up accepted';
  exception when raise_exception then if sqlerrm not like 'HG_INVITE_REQUIRED%' then raise; end if; end;
  raise notice 'PASS 7 one account per number, wrong number refused, no invite refused';
end $$;

-- the second invite still works with the right number written another way
do $$ begin
  insert into auth.users (instance_id, id, aud, role, phone, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '14065550143',
          jsonb_build_object('invite_code', (select v from t_out where k='code2'), 'first_name','A','last_name','B','age_group','18_plus'), now(), now());
  raise notice 'PASS 8 second phone invite works';
end $$;

-- grants: only the approved signed-out functions
do $$ declare v text; begin
  select string_agg(p.proname, ',' order by p.proname) into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'horsegpt' and has_function_privilege('anon', p.oid, 'execute');
  assert v = 'invite_email_hint,invite_email_ok,invite_open,invite_phone_hint,invite_phone_ok,invite_phone_resume_ok,invite_preview,invite_status,share_open,submit_legal_request', 'anon list: ' || v;
  raise notice 'PASS 9 signed-out functions: %', v;
end $$;
