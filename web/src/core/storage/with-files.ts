import type { SupabaseClient } from "@supabase/supabase-js";
import { keysOnly } from "./file-key.ts";
import { supabaseFiles } from "./supabase-files.ts";
import type { FileStore, StorageProvider } from "./types.ts";

type Client = Pick<SupabaseClient, "storage" | "auth">;
type Provider = StorageProvider<Client>;

// To add a service: write its provider next to supabase-files.ts and name it here.
const PROVIDERS: Record<string, Provider> = { [supabaseFiles.name]: supabaseFiles };

/** The service named in NEXT_PUBLIC_STORAGE_PROVIDER (a name, not a secret; phones need it too). Empty means Supabase. */
function chosen(): Provider {
  const name = process.env.NEXT_PUBLIC_STORAGE_PROVIDER || supabaseFiles.name;
  const found = PROVIDERS[name];
  // Never fall back quietly: files would be saved in one service and looked for in another.
  if (!found) throw new Error(`NEXT_PUBLIC_STORAGE_PROVIDER names a file service this app doesn't have: ${name}`);
  return found;
}

const opened = new WeakMap<object, FileStore>();

/** The same client, with `storage` answering through our own interface. The browser hands out one shared client, so doing this twice is safe. */
export function withFiles<C extends Client>(client: C, provider?: Provider): Omit<C, "storage"> & { storage: FileStore } {
  let store = opened.get(client);
  if (!store) {
    const own = { storage: client.storage, auth: client.auth } as Client;
    let inner: FileStore | undefined;
    const get = () => (inner ??= (provider ?? chosen()).open(own));
    store = { from: (place) => keysOnly(get().from(place)), working: () => get().working() };
    opened.set(client, store);
  }
  return Object.assign(client, { storage: store });
}
