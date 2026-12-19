// Settings of the local Supabase stand-in (database, port, keys, storage folder).
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const DB_URL = process.env.LOCAL_DB_URL ?? "postgresql://postgres@127.0.0.1:55433/horsegpt_e2e";
export const PORT = Number(process.env.LOCAL_STACK_PORT ?? 54321);
export const SECRET = process.env.LOCAL_JWT_SECRET ?? "local-test-jwt-secret-not-for-production";
export const ANON_KEY = process.env.LOCAL_ANON_KEY ?? "local-anon-key";
export const SERVICE_KEY = process.env.LOCAL_SERVICE_KEY ?? "local-service-key";
export const FILES = process.env.LOCAL_STORAGE_DIR ?? "/tmp/horsegpt-local-storage";
export const SCHEMAS = ["public", "horsegpt", "graphql_public"];
