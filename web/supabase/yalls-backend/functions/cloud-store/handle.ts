// POST {"op", "folder", "names"?, "keep"?} with GitHub's pass. The files themselves never pass through here: a job gets a
// link that is good for one file, and what is saved in a backup folder can't be written over.
import { type Folder, FOLDERS, REPOSITORY, tooOld } from "./folders.ts";
import { type Storage, StorageSaidNo } from "./storage.ts";
import { type KeySource, mayUse, readPass, Refused } from "./token.ts";

const MOST_NAMES = 200;
const HTTP = { ok: 200, badRequest: 400, refused: 403, method: 405, conflict: 409, broken: 502 } as const;

export type Parts = {
  storage: Storage;
  keys: KeySource;
  folders?: Readonly<Record<string, Folder>>;
  repo?: { id: string; name: string; ref: string };
};
type Ask = { op?: unknown; folder?: unknown; names?: unknown; keep?: unknown };
class BadAsk extends Error {}

function names(ask: Ask, folder: Folder): string[] {
  const list: unknown = ask.names;
  if (!Array.isArray(list) || list.length === 0 || list.length > MOST_NAMES) throw new BadAsk("names: a short list is needed");
  if (!list.every((n): n is string => typeof n === "string" && folder.name.test(n))) throw new BadAsk("names: not one of ours");
  return list;
}

async function answer(ask: Ask, where: string, folder: Folder, store: Storage): Promise<unknown> {
  const links = (make: (path: string) => Promise<string>) => async (list: string[]) =>
    Object.fromEntries(await Promise.all(list.map(async (n) => [n, await make(`${where}/${n}`)])));
  const replace = folder.keepAtLeast === null;
  switch (ask.op) {
    case "list":
      return { files: await store.list(where) };
    case "put":
      return { links: await links((path) => store.uploadLink(path, replace))(names(ask, folder)) };
    case "get":
      return { links: await links((path) => store.downloadLink(path))(names(ask, folder)) };
    case "remove": {
      if (!replace) throw new BadAsk("a backup is only taken out by trim");
      const gone = names(ask, folder);
      await store.remove(gone.map((n) => `${where}/${n}`));
      return { removed: gone };
    }
    case "trim": {
      const least = folder.keepAtLeast;
      if (least === null || !Number.isInteger(ask.keep) || Number(ask.keep) < least) throw new BadAsk(`keep: at least ${least}`);
      const gone = tooOld((await store.list(where)).map((f) => f.name), Number(ask.keep), folder.last);
      await store.remove(gone.map((n) => `${where}/${n}`));
      return { removed: gone };
    }
    default:
      throw new BadAsk("op: list, put, get, remove or trim");
  }
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export async function handle(req: Request, parts: Parts): Promise<Response> {
  if (req.method !== "POST") return reply(HTTP.method, { error: "POST only" });
  const folders = parts.folders ?? FOLDERS;
  try {
    const claims = await readPass((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""), parts.keys);
    const ask = await req.json().catch(() => null) as Ask | null;
    const where = String(ask?.folder);
    const folder = Object.hasOwn(folders, where) ? folders[where] : undefined;
    if (!ask || !folder || !mayUse(claims, folder, parts.repo ?? REPOSITORY)) throw new Refused("not for this job");
    return reply(HTTP.ok, await answer(ask, where, folder, parts.storage));
  } catch (err) {
    if (err instanceof Refused) return reply(HTTP.refused, { error: err.message });
    if (err instanceof BadAsk) return reply(HTTP.badRequest, { error: err.message });
    if (err instanceof StorageSaidNo) return reply(HTTP.conflict, { error: err.message });
    return reply(HTTP.broken, { error: err instanceof Error ? err.message : "failed" });
  }
}
