// The payment drill: plays Stripe against a TEST COPY of HorseGPT and sends the notices that go wrong in real life.
// Needs the local stand-in (scripts/local-stack.mjs) and the app started with STRIPE_API_BASE=http://127.0.0.1:$STRIPE_PORT,
// STRIPE_SECRET_KEY=sk_test_drill, STRIPE_MODE=test, STRIPE_WEBHOOK_SECRET=whsec_drill. Then:
//   LOCAL_DB_URL=postgresql://... BASE_URL=http://127.0.0.1:3000 STRIPE_PORT=54340 node scripts/payment-drill.mjs
// Exits 1 when any notice is lost, counted twice, or believed without proof.
import pg from "pg";
import { randomUUID } from "node:crypto";
import { fakeStripe } from "./payment-drill/fake-stripe.mjs";
import { giftCases, planCases, doorCases } from "./payment-drill/cases.mjs";

const url = process.env.LOCAL_DB_URL ?? "";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error("The payment drill only runs on a database on this computer.");
const db = new pg.Client({ connectionString: url });
await db.connect();
const stripe = await fakeStripe({ port: Number(process.env.STRIPE_PORT ?? 54340), app: process.env.BASE_URL ?? "http://127.0.0.1:3000", secret: process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_drill" });
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

let bad = 0;
async function check(name, fn) {
  try { await fn(); console.log("ok  ", name); } catch (e) { bad++; console.log("BAD ", name, "\n       ", e.message); }
}
function same(got, want, what) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
const member = randomUUID(), email = `drill-${member}@example.test`;
const invite = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
await one(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [member, email,
  { invite_code: invite, first_name: "Sample", last_name: "Rider", residence_state: "TX", is_18_plus: true }]);
const run = { db, one, stripe, check, same, member, tag: randomUUID().replace(/-/g, "").slice(0, 12) };
for (const cases of [doorCases, planCases, giftCases]) await cases(run);
await db.end();
stripe.close();
console.log(bad ? `${bad} went wrong` : "every notice was handled right");
process.exit(bad ? 1 : 0);
