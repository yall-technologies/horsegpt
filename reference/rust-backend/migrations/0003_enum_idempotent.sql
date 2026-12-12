-- Guard enum type creation for re-runs (P1-6 idempotency).
-- Safe after 0001_initial + 0002_rls_hardening.

do $$ begin
  create type public.profile_kind as enum ('person', 'business', 'animal');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.profile_status as enum (
    'ghost', 'claimed', 'verified', 'merged', 'suspended'
  );
exception
  when duplicate_object then null;
end $$;
