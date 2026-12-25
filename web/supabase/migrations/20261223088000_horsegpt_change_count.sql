-- Live Numbers can show how many database changes are in. Admins only; nothing else about the list is shared.
create or replace function horsegpt.admin_change_count()
returns integer language plpgsql stable security definer set search_path = '' as $$
declare v_count integer;
begin
  if not horsegpt.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if to_regclass('supabase_migrations.schema_migrations') is null then
    return null;
  end if;
  execute 'select count(*)::integer from supabase_migrations.schema_migrations' into v_count;
  return v_count;
end $$;
revoke all on function horsegpt.admin_change_count() from public, anon;
grant execute on function horsegpt.admin_change_count() to authenticated;
