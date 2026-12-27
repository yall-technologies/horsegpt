// Runs the real Stripe doors and the real commission sender against the test database, with made-up Stripe notices.
// Nothing leaves this computer: Stripe is a list of made-up objects, and the commission system is a list of what it was sent.
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import { db } from "./rls-harness.mjs";
import { asService } from "./billing_admin-helpers.mjs";

const WEB = new URL("../../../", import.meta.url).href;
const SECRET = "whsec_made_up", CRON = "made_up_cron";
Object.assign(process.env, { STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_x" });

const stripeObjects = new Map();
/** What a question to Stripe about this address answers. */
export const stripeHas = (path, answer) => stripeObjects.set(path, answer);

/** Runs one database call as the server. A failed call is undone alone, so the rest of the check goes on. */
async function ask(sql, params) {
  await asService();
  await db.query("savepoint door");
  try {
    return { data: (await db.query(sql, params)).rows, error: null };
  } catch (e) {
    await db.query("rollback to savepoint door");
    return { data: null, error: { message: e.message, code: e.code } };
  }
}
const holes = (list, start = 1) => list.map((_, i) => "$" + (i + start)).join(", ");

async function rpc(name, args) {
  const keys = Object.keys(args);
  const { rows: [{ many }] } = await db.query("select bool_or(p.proretset) many from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = $1", [name]);
  const call = `horsegpt.${name}(${keys.map((k, i) => k + " => $" + (i + 1)).join(", ")})`;
  const got = await ask(many ? `select * from ${call}` : `select ${call} as r`, Object.values(args));
  return many || got.error ? got : { data: got.data[0].r, error: null };
}
const from = (table) => ({
  select: () => ({
    eq: (col, v) => ({
      maybeSingle: async () => {
        const got = await ask(`select * from horsegpt.${table} where ${col} = $1`, [v]);
        return got.error ? got : { data: got.data[0] ?? null, error: null };
      },
    }),
  }),
  insert: (row) => ask(`insert into horsegpt.${table} (${Object.keys(row).join(", ")}) values (${holes(Object.keys(row))})`, Object.values(row)),
  update: (row) => ({
    eq: (col, v) => ask(`update horsegpt.${table} set ${Object.keys(row).map((k, i) => k + " = $" + (i + 2)).join(", ")} where ${col} = $1`, [v, ...Object.values(row)]),
  }),
});
globalThis.stripeDoors = {
  db: { rpc, from },
  stripe: async (_method, path) => {
    if (!stripeObjects.has(path)) throw new Error(`Stripe has no ${path}`);
    return stripeObjects.get(path);
  },
};

const STAND_INS = {
  "server-only": "",
  "next/server": "export const NextResponse = { json: (body, init) => Response.json(body, init) };",
  "@core/supabase/service": "export const supabaseService = () => globalThis.stripeDoors.db;",
  "./stripe-request": "export const stripe = (...a) => globalThis.stripeDoors.stripe(...a);",
  "@core/idempotency": "export const rememberIdempotency = async () => {};",
};
registerHooks({
  resolve(name, ctx, next) {
    if (name in STAND_INS) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    const ours = ["src/", "lib/"].some((dir) => ctx.parentURL?.startsWith(WEB + dir));
    const full = ours && name.startsWith("@/") ? WEB + name.slice(2) : name;
    return next(ours && /^(\.|file:)/.test(full) && !full.endsWith(".ts") ? `${full}.ts` : full, ctx);
  },
});
const { stripeWebhookRoute } = await import("../../../src/features/plans-billing/services/stripe-webhook-route.ts");
const { stripeConnectWebhookRoute } = await import("../../../src/features/plans-billing/services/stripe-connect-webhook-route.ts");

async function knock(door, event) {
  stripeHas(`/events/${event.id}`, event);
  const body = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex");
  const res = await door(new Request("http://localhost/", { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${v1}` } }));
  return { status: res.status, ...(await res.json()) };
}

/** Stripe tells both doors, each one twice: a notice can always come again. Answers what each door said first. */
export async function notice(event) {
  const said = [];
  for (const door of [stripeWebhookRoute, stripeConnectWebhookRoute]) {
    said.push(await knock(door, event));
    await knock(door, event);
  }
  return said;
}
/** A connected seller's own Stripe account: only the second door is told. */
export const sellerNotice = (event) => knock(stripeConnectWebhookRoute, { ...event, account: "acct_madeup00000001" });

const SETTINGS = {
  SUPABASE_URL: "https://database.test", SUPABASE_SERVICE_ROLE_KEY: "made_up", CRON_SECRET: CRON,
  COMMISSION_EVENTS_URL: "https://commissions.test/", COMMISSION_EVENTS_SECRET: "made_up",
};
let run;
globalThis.Deno = { env: { get: (k) => SETTINGS[k] }, serve: (handler) => { run = handler; } };

/** Runs the sender once and answers what the commission system was sent. `reply` is its status, or "down" for no reply. */
export async function sendCommissions(reply = 200) {
  const got = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const at = String(url), body = JSON.parse(init.body);
    if (at.startsWith(SETTINGS.SUPABASE_URL)) {
      const r = await rpc(at.split("/").at(-1), body);
      return r.error ? new Response(r.error.message, { status: 500 }) : Response.json(r.data ?? null);
    }
    if (reply === "down") throw new Error("no reply");
    got.push({ ...body, headers: init.headers });
    return new Response(null, { status: reply });
  };
  try {
    const res = await run(new Request("http://localhost/", { method: "POST", headers: { "x-cron-secret": CRON } }));
    if (res.status !== 200) throw new Error(`the sender answered ${res.status}: ${await res.text()}`);
    return got;
  } finally {
    globalThis.fetch = real;
  }
}
await import("../../functions/commission-events/index.ts");
