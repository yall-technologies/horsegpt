// yalls-backend cloud-store (Supabase Edge Function): lets main's own GitHub jobs keep locked backups and half-done
// results pulls in this project's private bucket, so none of it depends on one computer. It holds no key for GitHub:
// the job shows the pass GitHub signs for it. Supabase's own token check is off, because that pass is not a Supabase one.
// Deploy to yalls-backend with verify_jwt off, after 20261226_cloud_store_bucket.sql.
import { BUCKET } from "./folders.ts";
import { handle } from "./handle.ts";
import { storage } from "./storage.ts";
import { githubKeys } from "./token.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): unknown;
};

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`missing setting ${name}`);
  return value;
}

const store = storage(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), BUCKET);
Deno.serve((req) => handle(req, { storage: store, keys: githubKeys }));
