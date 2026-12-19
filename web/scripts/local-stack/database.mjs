// Database set-up: drop and re-create the database, apply the stub, every migration and the seed.
import { DB_URL, ROOT, FILES } from "./config.mjs";
import pg from "pg";
import { readFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- database set-up
export async function resetDatabase(url = DB_URL, { seed = true } = {}) {
  const u = new URL(url);
  const name = u.pathname.slice(1);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString() });
  await admin.connect();
  await admin.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()`, [name]);
  await admin.query(`drop database if exists "${name}"`);
  await admin.query(`create database "${name}"`);
  await admin.end();
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query(readFileSync(join(ROOT, "supabase/test/auth_stub.sql"), "utf8"));
  // The auth columns GoTrue keeps that the stub leaves out.
  await db.query(`alter table auth.users add column if not exists encrypted_password text,
    add column if not exists phone text, add column if not exists email_confirmed_at timestamptz,
    add column if not exists last_sign_in_at timestamptz, add column if not exists instance_id uuid, add column if not exists aud text, add column if not exists role text, add column if not exists updated_at timestamptz default now(),
    add column if not exists raw_app_meta_data jsonb default '{"provider":"email","providers":["email"]}'::jsonb`);
  const dir = join(ROOT, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try { await db.query(readFileSync(join(dir, f), "utf8")); } catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
  // Supabase grants these to the API roles in every project.
  await db.query(`grant usage on schema public, horsegpt to anon, authenticated, service_role;
    grant all on all tables in schema horsegpt to service_role; grant all on all functions in schema horsegpt to service_role;
    grant all on all sequences in schema horsegpt to service_role; grant usage on schema storage to service_role;
    grant all on storage.objects, storage.buckets to service_role; grant select on storage.buckets to anon, authenticated`);
  if (seed && existsSync(join(ROOT, "supabase/seed/e2e_seed.sql"))) await db.query(readFileSync(join(ROOT, "supabase/seed/e2e_seed.sql"), "utf8"));
  await db.end();
  rmSync(FILES, { recursive: true, force: true });
}
