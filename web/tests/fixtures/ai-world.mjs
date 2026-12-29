// A pretend outside world for the AI tests: the settings, switches and AI accounts the database would answer with, one
// AI on our own computer and the cloud one. Every address the app calls is written down, so a test can prove who was
// never asked. Sample answers only; nothing leaves this machine.
import { createServer } from "node:net";
import { readFileSync, readdirSync } from "node:fs";

const OWN = "https://1.1.1.1/v1", OWN_MODEL = "ours"; // any public address: the pretend world answers it, nothing is sent
const OWN_ID = "00000000-0000-4000-8000-0000000000a1";
// The settings as the change files set them, so the test starts from the values the app starts from.
const DIR = new URL("../../supabase/migrations/", import.meta.url);
const SETTING = /\('([a-z0-9_]+)', '([^']*)'::jsonb, (?:true|false), (?:true|false), '/g;
const started = { research_cost_per_search_usd: 0.005, ...Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => [...readFileSync(new URL(f, DIR), "utf8").matchAll(SETTING)].map((m) => [m[1], JSON.parse(m[2])]))) };

export const world = {};
/** Back to how the app starts: cloud off, no account added. `how` changes any part. */
export function setWorld(how = {}) {
  Object.assign(world, { cloud: false, own: false, ownAnswers: true, cloudAnswers: true, say: "Sample answer.", file: "Sample paper", ownAddress: OWN, ownModel: OWN_MODEL, presets: null, inLine: 1, ownThere: false, upload: {}, failsAs: true, untold: [], jobs: [], asked: [], sent: [], stored: [], rpc: [], ...how });
  world.settings = { ...started, ai_own_hosts: "1.1.1.1", ai_own_models: "ours, second", ...how.settings };
  skew += 10 * 60_000; // past every short memory the app keeps of its settings
}
let skew = 0;
const clock = Date.now.bind(Date);
Date.now = () => clock() + skew;

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sample";
process.env.SUPABASE_SECRET_KEY = "sample";
process.env.OLLAMA_API_KEY = "sample-main";
delete process.env.OLLAMA_API_KEY_BACKUP;
delete process.env.SEARCH_PERPLEXITY;

// An address where nothing listens, so "can't be reached" is a real refused connection.
const nobody = await new Promise((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(`http://127.0.0.1:${port}/`)); }); });

// A computer that takes the whole question and then drops the line, as one does when what it was sent knocks it over.
let droppingAt;
async function hangsUp() {
  droppingAt ??= await new Promise((done) => { const s = createServer((c) => c.once("data", () => c.destroy())); s.listen(0, "127.0.0.1", () => { s.unref(); done(`http://127.0.0.1:${s.address().port}/`); }); });
  return droppingAt;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const one = (row, headers) => (String(new Headers(headers).get("accept")).includes("object") ? json(row) : json([row]));

function database(url, init) {
  const name = url.pathname.split("/").pop();
  if (url.pathname.startsWith("/storage/")) {
    if ((init.method ?? "GET") === "GET") return new Response(world.file);
    world.stored.push(url.pathname.split("/object/")[1]); // a file sent to storage is answered with its address, never with a file
    return json({ Key: "sample", Id: "sample" });
  }
  if (url.pathname.includes("/rpc/")) {
    const body = JSON.parse(init.body ?? "{}");
    world.rpc.push([name, body]);
    if (name === "ai_pool") return json(world.own && (world.presets?.includes(body.p_preset) ?? true) ? [{ account_id: OWN_ID, account_label: "Ours", kind: "ollama", base_url: world.ownAddress, share_of_traffic: 100, model_id: world.ownModel, priority: 1, api_key: "sample" }] : []);
    if (name === "upload_read_again") return json(world.inLine);
    if (name === "ai_reader_use") return json("ok");
    if (name === "extraction_claim_next") return json(world.jobs.splice(0, 1));
    if (name === "extraction_fail") {
      if (world.failsAs === "failed" && world.upload.file_as) world.untold.push({ job_id: body.p_job, file_as: world.upload.file_as, timed_out: false });
      return json(world.failsAs);
    }
    if (name === "papers_untold") return json(world.untold);
    if (name === "ai_search_accounts") return json([]);
    return json(name === "svc_ai_month_cost" ? 0 : true);
  }
  if (name === "system_settings") {
    const key = url.searchParams.get("key");
    if (key?.startsWith("eq.")) return one({ value: world.settings[key.slice(3)] }, init.headers);
    return json(Object.entries(world.settings).map(([k, value]) => ({ key: k, value })));
  }
  if (name === "feature_flags") return one({ enabled: world.cloud }, init.headers);
  if (name === "ai_accounts") return json(world.own ? [{ id: OWN_ID, runs_on: "own" }] : []);
  if (name === "prompts") return one({ body: "Sample instructions" }, init.headers);
  if (name === "uploads") return one({ file_name: "paper.csv", file_sha256: "0", extractions: null, ...world.upload }, init.headers);
  return json([]);
}

async function ai(who, answers, init, real) {
  world.asked.push(who);
  if (answers === "dropped") return real(await hangsUp());
  if (typeof answers === "number") return json({ error: { message: "sample trouble" } }, answers);
  if (answers === "refused") return json({ error: { message: "payment required" } }, 402);
  if (!answers) return real(nobody);
  const said = { id: "x", created: 1, model: "sample" };
  world.sent.push(init.body);
  const content = typeof world.say === "function" ? world.say(init.body) : world.say; // a function answers by what was asked
  if (!JSON.parse(init.body).stream) return json({ ...said, choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] });
  const line = (delta, finish_reason = null) => `data: ${JSON.stringify({ ...said, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
  return new Response(line({ role: "assistant", content }) + line({}, "stop") + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
}

const real = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.host === "db.test") return database(url, init);
  // "Are you there?" asks for the list of models. ownAnswers "gone": there when asked that, gone when the question comes.
  if (url.host === "1.1.1.1" && url.pathname.endsWith("/models")) return world.ownAnswers === true || world.ownAnswers === "dropped" || world.ownAnswers === "gone" || world.ownThere ? json({ data: [] }) : real(nobody);
  if (url.host === "1.1.1.1") return ai("own", world.ownAnswers === "gone" ? false : world.ownAnswers, init, real);
  if (url.pathname.endsWith("/web_search")) { world.asked.push("cloud search"); return json({ results: [] }); }
  if (url.host === "ollama.com") return ai("cloud", world.cloudAnswers, init, real);
  if (url.host.endsWith("wikipedia.org")) { world.asked.push("wikipedia"); return json({}); }
  throw new Error(`the test world has no ${url.host}`);
};
