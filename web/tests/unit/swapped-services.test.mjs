// The app's own code with every outside service swapped for a pretend one: nothing that calls them changes.   node --test tests/unit/swapped-services.test.mjs
import "./harness/app-modules.mjs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { pretendCards } from "./fixtures/card-companies.mjs";
import { pretendMessages } from "./fixtures/message-services.mjs";

const { PaymentError } = await import("../../src/features/plans-billing/domain/payment-provider.ts");
const cards = pretendCards(PaymentError), messages = pretendMessages();
globalThis.swapped = { stripePayments: cards.provider, resendEmail: messages.email, supabaseText: messages.text, webPushAlert: messages.alert };
const IN_PLACE = { "./stripe-payments": "stripePayments", "./resend-email": "resendEmail", "./supabase-text": "supabaseText", "./web-push-alert": "webPushAlert" };
registerHooks({ resolve: (name, context, next) => (Object.hasOwn(IN_PLACE, name) ? { url: `data:text/javascript,export const ${IN_PLACE[name]}=globalThis.swapped.${IN_PLACE[name]};`, shortCircuit: true } : next(name, context)) });
globalThis.fetch = () => assert.fail("a real service was asked");
process.env.NEXT_PUBLIC_SITE_URL = "https://horsegpt.com";
const billing = (f) => import(`../../src/features/plans-billing/services/${f}.ts`);

test("gifts, card holds and refunds run on the second card company", async () => {
  const [{ createGiftCheckout }, { startCardHold }, { sendRefund }, { giftPaymentsReady }] = await Promise.all(["create-gift-checkout", "start-card-hold", "send-refund", "gift-payments-ready"].map(billing));
  assert.equal(giftPaymentsReady(), true);
  assert.match((await createGiftCheckout({ amountCents: 1000, name: "Hay fund", successUrl: "https://horsegpt.com/a", cancelUrl: "https://horsegpt.com/b", metadata: { donation_id: "d1" } })).url, /other\.example/);
  assert.match(await startCardHold({ auctionId: "a1", userId: "u1", cents: 5000, title: "Dusty", origin: "https://horsegpt.com" }), /other\.example/);
  const saved = [];
  globalThis.app = { service: { rpc: async (name, args) => { saved.push([name, args]); return { error: null }; } } };
  const { answer } = await sendRefund({ refund_id: "r1", charge: null, payment_intent: "p1", amount_cents: 500 });
  assert.equal(answer.status, "succeeded");
  assert.deepEqual(saved, [["svc_refund_answer", { p_refund: "r1", p_ref: answer.ref, p_status: "succeeded" }]]);
});

test("invites, reminders and phone alerts go out by the second services", async () => {
  const { emailConfigured, sendInviteEmail, sendNoticeEmail } = await import("../../src/core/email/send.ts");
  const { sendPush } = await import("../../src/features/app-shell/services/send-push.ts");
  assert.equal(emailConfigured(), true);
  assert.equal((await sendInviteEmail("pat@example.com", "https://horsegpt.com/join/x", "i1")).ok, true);
  assert.equal((await sendNoticeEmail({ to: "pat@example.com", title: "Farrier Tuesday", path: "/reminders", asked: true }, "n1")).ok, true);
  assert.deepEqual(messages.box.email.map((m) => m.subject), ["You're invited to HorseGPT", "Farrier Tuesday"]);
  assert.match(messages.box.email[1].text, /Change that here: https:\/\/horsegpt\.com\/reminders/, "the way to stop it stays in the email");
  const due = { id: "q1", endpoint: "https://phone.example/1", p256dh: "k", auth: "a", notification_id: "n1", title: "Vet at 3", body: null, link: "/today" };
  assert.equal(await sendPush(due, { public_key: "a", private_key: "b" }), "sent");
  assert.deepEqual(messages.box.alert, [{ to: "https://phone.example/1", words: JSON.stringify({ id: "n1", title: "Vet at 3", body: "", link: "/today" }) }]);
});
