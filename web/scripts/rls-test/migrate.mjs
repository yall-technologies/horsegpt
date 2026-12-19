// Applies the auth stub and every migration, in file order, to a fresh database (APPLY_MIGRATIONS=1).
import { readFileSync, readdirSync } from "node:fs";
import { db } from "./harness.mjs";

export async function applyMigrations() {
  await db.query(readFileSync(new URL("../../supabase/test/auth_stub.sql", import.meta.url), "utf8"));
  const dir = new URL("../../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(new URL(f, dir), "utf8"));
    console.log("applied", f);
  }
}
