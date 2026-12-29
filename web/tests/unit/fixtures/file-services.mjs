// Two file services for tests: a made-up Supabase that speaks the real one's web calls (the app's own provider and the real supabase-js
// talk to it), and a pretend second service with nothing of Supabase in it. In both, a person can only reach their own folder.
import { createClient } from "@supabase/supabase-js";
import { supabaseFiles } from "../../../src/core/storage/supabase-files.ts";

const ADDRESS = "https://files.example.test";
const mine = (who, key) => Boolean(who) && key.split("/")[0] === who;
const answer = (status, body) => new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: { "content-type": body instanceof Uint8Array ? "application/octet-stream" : "application/json" } });
const refuse = (message = "Object not found") => answer(400, { statusCode: "404", error: "not_found", message });

export function supabaseService() {
  const kept = new Map(), asked = [];
  async function handle(url, method, headers, body) {
    const who = (headers.get("authorization") ?? "").replace("Bearer ", "");
    const path = decodeURIComponent(new URL(url).pathname).replace("/storage/v1/", "");
    asked.push(`${method} ${path}`);
    const json = () => JSON.parse(body);
    if (path === "bucket") return answer(200, []);
    if (path === "object/copy") {
      const { bucketId, sourceKey, destinationKey } = json();
      const file = mine(who, sourceKey) && mine(who, destinationKey) && kept.get(`${bucketId}/${sourceKey}`);
      if (!file) return refuse();
      kept.set(`${bucketId}/${destinationKey}`, file);
      return answer(200, { Key: `${bucketId}/${destinationKey}` });
    }
    const [, kind, rest] = /^object\/(?:(sign|list)\/)?(.+)$/.exec(path);
    const sign = (at, key) => (mine(who, key) && kept.has(`${at}/${key}`) ? { path: key, signedURL: `/object/sign/${at}/${key}?token=t-${json().expiresIn}`, error: null } : { path: key, signedURL: null, error: "Object not found" });
    if (kind === "list") return answer(200, [...kept.keys()].filter((k) => k.startsWith(`${rest}/${json().prefix}/`) && mine(who, json().prefix)).map((k) => ({ name: k.split("/").at(-1), created_at: null })));
    if (kind === "sign" && !rest.includes("/")) return answer(200, json().paths.map((key) => sign(rest, key)));
    const cut = rest.indexOf("/"), place = cut < 0 ? rest : rest.slice(0, cut), key = rest.slice(cut + 1);
    if (kind === "sign") { const one = sign(place, key); return one.error ? refuse() : answer(200, one); }
    if (method === "DELETE") return answer(200, json().prefixes.filter((k) => mine(who, k) && kept.delete(`${place}/${k}`)).map((name) => ({ name })));
    if (method === "GET") return mine(who, key) && kept.has(rest) ? answer(200, kept.get(rest)) : refuse();
    if (place === "gone") return refuse("Bucket not found");
    if (!mine(who, key)) return answer(403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    if (kept.has(rest) && headers.get("x-upsert") !== "true") return answer(409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
    const sent = body instanceof FormData ? [...body.values()].find((v) => v instanceof Blob) : new Blob([body]);
    if (sent.size > 1000) return answer(413, { statusCode: "413", error: "too large", message: "The object exceeded the maximum allowed size" });
    kept.set(rest, new Uint8Array(await sent.arrayBuffer()));
    return answer(200, { Id: "1", Key: rest });
  }
  // The browser's own request, which the provider uses for big files.
  globalThis.XMLHttpRequest = class {
    upload = {}; headers = new Headers(); stopped = false;
    open(method, url) { Object.assign(this, { method, url }); }
    setRequestHeader(name, value) { this.headers.set(name, value); }
    abort() { this.stopped = true; this.onabort?.(); }
    async send(body) {
      this.upload.onprogress?.({ lengthComputable: true, loaded: body.size / 2, total: body.size });
      if (this.stopped) return;
      const res = await handle(this.url, this.method, this.headers, body);
      this.status = res.status; this.responseText = await res.text(); this.onload();
    }
  };
  process.env.NEXT_PUBLIC_SUPABASE_URL = ADDRESS;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "public-key";
  return {
    provider: supabaseFiles, asked,
    client(who) {
      const sb = createClient(ADDRESS, "public-key", {
        auth: { persistSession: false, autoRefreshToken: false }, global: { headers: who ? { Authorization: `Bearer ${who}` } : {}, fetch: async (url, init) => handle(String(url), init.method ?? "GET", new Headers(init.headers), init.body) },
      });
      sb.auth.getSession = async () => ({ data: { session: who ? { access_token: who } : null }, error: null });
      return sb;
    },
  };
}

/** The pretend second service: its own calls, its own errors, its own links. */
export function pretendService() {
  const kept = new Map(), asked = [];
  const no = { data: null, error: { message: "The pretend service said no" } }, yes = (data) => ({ data, error: null });
  const provider = {
    name: "pretend",
    open({ who }) {
      const from = (place) => {
        const at = (key) => `${place}:${key}`;
        const has = (key) => mine(who, key) && kept.has(at(key));
        const link = (key, seconds) => `https://pretend.example/${place}/${key}?until=${seconds}`;
        const noted = (what, act) => { asked.push(what); return Promise.resolve(act()); };
        const upload = (key, body, o) => noted("upload", () => {
          if (!mine(who, key) || (kept.has(at(key)) && !o?.upsert)) return no;
          kept.set(at(key), new Blob([body]));
          return yes({ path: key });
        });
        return {
          upload,
          uploadWithProgress: async (key, body, o) => {
            if (!who) return "signed_out";
            if (place === "gone") return "no_place";
            o.onProgress(0.5);
            if (o.signal?.aborted) return "stopped";
            if (body.size > 1000) return "too_big";
            if ((await upload(key, body)).error) return "failed";
            o.onProgress(1);
            return null;
          },
          download: (key) => noted("download", () => (has(key) ? yes(kept.get(at(key))) : no)),
          createSignedUrl: (key, seconds) => noted("sign", () => (has(key) ? yes({ signedUrl: link(key, seconds) }) : no)),
          createSignedUrls: (keys, seconds) => noted("sign", () => yes(keys.map((key) => (has(key) ? { path: key, signedUrl: link(key, seconds), error: null } : { path: key, signedUrl: null, error: "no" })))),
          copy: (a, b) => noted("copy", () => (has(a) && mine(who, b) ? (kept.set(at(b), kept.get(at(a))), yes({ path: b })) : no)),
          remove: (keys) => noted("remove", () => yes(keys.filter((key) => has(key) && kept.delete(at(key))).map((name) => ({ name })))),
          list: (folder) => noted("list", () => yes([...kept.keys()].filter((k) => mine(who, folder) && k.startsWith(`${at(folder)}/`)).map((k) => ({ name: k.split("/").at(-1) })))),
        };
      };
      return { from, working: async () => true };
    },
  };
  return { provider: { ...provider, open: (c) => provider.open({ who: c.auth.who }) }, asked, client: (who) => ({ storage: null, auth: { who } }) };
}
