import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../config/env.ts";
import type { FilePlace, ProgressOptions, SendTrouble, StorageProvider } from "./types.ts";

// Files in Supabase Storage. Who may open or save a file is decided there, by the storage policies in web/supabase/migrations,
// from the sign-in the client carries. Every bucket is private.

const TOO_BIG = 413;
const OK_FROM = 200;
const OK_BELOW = 300;
type Client = Pick<SupabaseClient, "storage" | "auth">;

/** supabase-js can't report progress, so big files are sent with the browser's own request. */
function sendWithProgress(token: string, place: string, key: string, body: Blob, o: ProgressOptions): Promise<SendTrouble | null> {
  const { url, key: appKey } = supabaseConfig();
  return new Promise((done) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${url}/storage/v1/object/${place}/${key.split("/").map(encodeURIComponent).join("/")}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", appKey);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", o.contentType);
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) o.onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= OK_FROM && xhr.status < OK_BELOW) { o.onProgress(1); done(null); return; }
      done(xhr.status === TOO_BIG ? "too_big" : /not found/i.test(xhr.responseText) ? "no_place" : "failed");
    };
    xhr.onerror = () => done("failed");
    xhr.onabort = () => done("stopped");
    o.signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

export const supabaseFiles: StorageProvider<Client> = {
  name: "supabase",
  open({ storage, auth }) {
    const place = (name: string): FilePlace => {
      const files = storage.from(name);
      return {
        upload: (key, body, options) => files.upload(key, body, options),
        uploadWithProgress: async (key, body, options) => {
          const token = (await auth.getSession()).data.session?.access_token;
          return token ? sendWithProgress(token, name, key, body, options) : "signed_out";
        },
        download: (key) => files.download(key),
        createSignedUrl: (key, seconds) => files.createSignedUrl(key, seconds),
        createSignedUrls: (keys, seconds) => files.createSignedUrls(keys, seconds),
        copy: (from, to) => files.copy(from, to),
        remove: (keys) => files.remove(keys),
        list: (folder, options) => files.list(folder, options),
      };
    };
    return { from: place, working: async () => !(await storage.listBuckets()).error };
  },
};
