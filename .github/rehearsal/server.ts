// Rehearsal only, never on main: the real function in front of a local storage, letting in this branch's own rehearsal job.
import { BUCKET, FOLDERS, REPOSITORY } from "../../web/supabase/yalls-backend/functions/cloud-store/folders.ts";
import { handle } from "../../web/supabase/yalls-backend/functions/cloud-store/handle.ts";
import { storage } from "../../web/supabase/yalls-backend/functions/cloud-store/storage.ts";
import { githubKeys } from "../../web/supabase/yalls-backend/functions/cloud-store/token.ts";

const local = "http://127.0.0.1:54321";
const store = storage(local, Deno.env.get("LOCAL_SERVICE_KEY")!, BUCKET);
const ours = { environment: undefined as unknown as string, workflows: ["cloud-rehearsal.yml"] };
const folders = { ...FOLDERS, nightly: { ...FOLDERS.nightly!, ...ours }, "before-changes": { ...FOLDERS["before-changes"]!, ...ours } };
const repo = { ...REPOSITORY, ref: "refs/heads/claude/project-thread-drv7rl" };
Deno.serve({ port: 8099, hostname: "127.0.0.1" }, (req) => {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/storage/v1/")) return handle(req, { storage: store, keys: githubKeys, folders, repo });
  return fetch(`${local}${url.pathname}${url.search}`, { method: req.method, headers: req.headers, body: req.body });
});
