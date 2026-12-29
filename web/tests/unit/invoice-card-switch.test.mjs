// Paying a barn's bill by card: the switch money_card_pay is read by the route itself, so with it off no card page opens, whoever sends the form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import "./harness/app-modules.mjs";

const stub = {
  "@core/supabase/server": "export const getMe=async()=>({userId:'u1'});export const supabaseServer=async()=>null;",
  "@core/idempotency": "export const rememberIdempotency=async()=>{};",
  "@core/policy/live-flag": "export const readLiveFlag=async(k)=>{globalThis.asked.push(k);return globalThis.flags[k]===true;};",
  "@/lib/data/invoices": "export const getMyBill=async(id)=>({id,barnId:'b1',kind:'invoice',status:'sent',number:'S-1',paidCents:0,lines:[{id:'l1',description:'Sample board',qty:1,unitCents:5000,cents:5000}]});export const pageNames=async()=>new Map([['b1','Sample Barn']]);",
  "./stripe-request": "export const stripe=async(...a)=>{globalThis.sent.push(a);return {id:'cs_test_1',url:'https://card.example/pay'};};",
  "./stripe-ready": "export const stripeReady=()=>true;",
};
registerHooks({ resolve: (name, ctx, next) => (Object.hasOwn(stub, name) ? { url: `data:text/javascript,${encodeURIComponent(stub[name])}`, shortCircuit: true } : next(name === "next/server" ? "next/server.js" : name, ctx)) });
const { invoiceCheckoutRoute } = await import("../../src/features/plans-billing/services/invoice-checkout-route.ts");

const send = async (flags) => {
  Object.assign(globalThis, { flags, asked: [], sent: [] });
  const body = new URLSearchParams({ invoice: "11111111-1111-4111-8111-111111111111" });
  const res = await invoiceCheckoutRoute(new Request("https://horsegpt.com/api/billing/invoice-checkout", { method: "POST", body }));
  return { to: res.headers.get("location"), sent: globalThis.sent, asked: globalThis.asked };
};

test("switched off, or not there at all: back to the bills, and the card company hears nothing", async () => {
  for (const flags of [{ money_card_pay: false }, {}]) {
    const r = await send(flags);
    assert.match(r.to, /\/money\/bills\?problem=off$/);
    assert.equal(r.sent.length, 0);
    assert.deepEqual(r.asked, ["money_card_pay"]);
  }
});

test("switched on: the test card page opens for what is owed", async () => {
  const r = await send({ money_card_pay: true });
  assert.equal(r.to, "https://card.example/pay");
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0][1], "/checkout/sessions");
});
