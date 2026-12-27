// Runs the real Stripe doors and the real commission sender against the test database, with made-up Stripe notices.
// Nothing leaves this computer: Stripe is a list of made-up objects, and the commission system is a list of what it was sent.
import { createHmac, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { as, asOwner, db } from "./rls-harness.mjs";
import { asService } from "./billing_admin-helpers.mjs";

const WEB = new URL("../../../", import.meta.url).href;
const SECRET = "whsec_made_up", CRON = "made_up_cron";
Object.assign(process.env, { STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_x" });

const stripeObjects = new Map();
/** What a question to Stripe about this address answers: an object, an Error to throw, or a function of what was sent. A seller's things are found only by asking as that seller, as at Stripe. */
export const stripeHas = (path, answer, seller = "us") => stripeObjects.set(`${seller} ${path}`, answer);

/** Runs one database call as the server, or as whoever `who` makes us. A failed call is undone alone, so the rest of the check goes on. */
async function ask(sql, params, who = asService) {
  await who();
  await db.query("savepoint door");
  try {
    return { data: (await db.query(sql, params)).rows, error: null };
  } catch (e) {
    await db.query("rollback to savepoint door");
    return { data: null, error: { message: e.message, code: e.code } };
  }
}
const holes = (list, start = 1) => list.map((_, i) => "$" + (i + start)).join(", ");

async function rpc(name, args, who = asService) {
  const keys = Object.keys(args);
  const { rows: [{ many }] } = await db.query("select bool_or(p.proretset) many from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = $1", [name]);
  const call = `horsegpt.${name}(${keys.map((k, i) => k + " => $" + (i + 1)).join(", ")})`;
  const got = await ask(many ? `select * from ${call}` : `select ${call} as r`, Object.values(args), who);
  return many || got.error ? got : { data: got.data[0].r, error: null };
}
/** A question or a change with its filters; it runs when it is awaited, as in the real client. */
function ready(begin, args, end = "") {
  const where = [];
  const go = () => ask(`${begin} ${where.length ? `where ${where.join(" and ")}` : ""} ${end}`, args);
  const step = {
    eq: (col, v) => { where.push(`${col} = $${args.push(v)}`); return step; },
    in: (col, list) => { where.push(`${col} = any($${args.push(list)})`); return step; },
    select: () => { end = "returning *"; return step; },
    maybeSingle: async () => { const got = await go(); return got.error ? got : { data: got.data[0] ?? null, error: null }; },
    then: (done, failed) => go().then(done, failed),
  };
  return step;
}
const from = (table) => ({
  select: () => ready(`select * from horsegpt.${table}`, []),
  insert: (row) => ask(`insert into horsegpt.${table} (${Object.keys(row).join(", ")}) values (${holes(Object.keys(row))})`, Object.values(row)),
  update: (row) => ready(`update horsegpt.${table} set ${Object.keys(row).map((k, i) => k + " = $" + (i + 1)).join(", ")}`, Object.values(row)),
});
globalThis.stripeDoors = {
  db: { rpc, from },
  stripe: async (_method, path, params, once, seller = "us") => {
    if (!stripeObjects.has(`${seller} ${path}`)) throw new Error(`Stripe has no ${path} for ${seller}`);
    const answer = stripeObjects.get(`${seller} ${path}`);
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(params, once) : answer;
  },
  me: null,
  later: [],
  asMember: { rpc: (name, args = {}) => rpc(name, args, () => as("authenticated", globalThis.stripeDoors.me)) },
  setting: async (key) => (await ask("select value #>> '{}' v from horsegpt.system_settings where key = $1", [key], asOwner)).data[0].v,
};

const STAND_INS = {
  "server-only": "",
  "next/server": "export const NextResponse = { json: (body, init) => Response.json(body, init), redirect: (url, status) => new Response(null, { status, headers: { location: String(url) } }) }; export const after = (what) => { globalThis.stripeDoors.later.push(what); };",
  "@core/supabase/service": "export const supabaseService = () => globalThis.stripeDoors.db;",
  "@core/supabase/server": "export const getMe = async () => { const id = globalThis.stripeDoors.me; return id && { userId: id }; }; export const supabaseServer = async () => globalThis.stripeDoors.asMember;",
  "@core/policy/live": "export const liveText = (key) => globalThis.stripeDoors.setting(key);",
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

const { sellerOpenRoute } = await import("../../../src/features/plans-billing/services/seller-open-route.ts");
const { sellerView } = await import("../../../src/features/plans-billing/services/seller-view.ts");
export { StripeError } from "../../../src/features/plans-billing/domain/stripe-error.ts";

/** Runs something as a signed-in member (null: signed out). */
export async function asMe(uid, what) {
  globalThis.stripeDoors.me = uid;
  try { return await what(); } finally { globalThis.stripeDoors.me = null; await asOwner(); }
}
/** The member presses the sign-up button, or (again) Stripe sends them back for a fresh link. Answers the address they are sent to. */
export const openSignUp = (uid, { child, again = false } = {}) => asMe(uid, async () => {
  const at = `http://localhost/pay/seller/open${again && child ? `?child=${child}` : ""}`;
  const res = await sellerOpenRoute(new Request(at, again ? {} : { method: "POST", body: new URLSearchParams(child ? { child } : {}) }));
  return res.headers.get("location");
});
export const seeSeller = (uid, child = null) => asMe(uid, () => sellerView(child));

async function knock(door, event) {
  stripeHas(`/events/${event.id}`, event, event.account);
  return deliver(door, event);
}
async function deliver(door, event) {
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
export const SELLER = "acct_madeup00000001";
/** Puts a seller's Stripe account on our books, as joining as a seller will. */
export async function joinSeller(account = SELLER) {
  await asOwner();
  await db.query("insert into horsegpt.pay_accounts (owner_id, kind, stripe_account_id) values ($1, 'seller', $2)", [randomUUID(), account]);
}
/** A connected seller's own Stripe account: only the second door is told. */
export const sellerNotice = (event, account = SELLER) => knock(stripeConnectWebhookRoute, { ...event, account });
/** Staff run a failed notice again: the door gets the notice's name only, not whose it was. */
export const runAgain = (id) => deliver(stripeConnectWebhookRoute, { id, livemode: false });

const SETTINGS = {
  SUPABASE_URL: "https://database.test", SUPABASE_SERVICE_ROLE_KEY: "made_up", CRON_SECRET: CRON,
  COMMISSION_EVENTS_URL: "https://commissions.test/", COMMISSION_EVENTS_SECRET: "made_up",
};
let run;
globalThis.Deno = { env: { get: (k) => SETTINGS[k] }, serve: (handler) => { run = handler; } };

/** Moves the clock past every wait, so each message still in line is due now. */
export async function waitOver() {
  await asOwner();
  await db.query("update horsegpt.lane4_outbox set next_try_at = now()");
  await db.query("update horsegpt.outbound_events set next_try_at = now()");
}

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
