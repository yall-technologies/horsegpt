// What a made-up Stripe answer about a seller's account means here. Only a full yes from Stripe opens card payments.
import test from "node:test";
import assert from "node:assert/strict";
import { needWords, newSeller, noteOf, SELLER_PROBLEMS, sellerProblem, sellerStatus } from "../../src/features/plans-billing/domain/seller-state.ts";

const ROW = "11111111-1111-4111-8111-000000000001", BY = "11111111-1111-4111-8111-000000000002";
const READY = { id: "acct_x", charges_enabled: true, payouts_enabled: true, details_submitted: true, capabilities: { card_payments: "active", transfers: "active" }, requirements: {} };
const state = (more) => sellerStatus({ ...READY, ...more }).state;

test("ready needs charges, payouts and both abilities, and nothing stopping it", () => {
  assert.equal(state({}), "ready");
  const holes = [{ charges_enabled: false }, { payouts_enabled: false }, { charges_enabled: undefined }, { capabilities: undefined },
    { capabilities: { card_payments: "active", transfers: "pending" } }, { capabilities: { card_payments: "inactive", transfers: "active" } },
    { requirements: { disabled_reason: "requirements.past_due" } }, { requirements: { disabled_reason: "platform_paused" } }];
  for (const hole of holes) assert.notEqual(state(hole), "ready", JSON.stringify(hole));
  assert.equal(sellerStatus({ id: "acct_x" }).state, "started", "an empty answer is not a yes");
});

test("not finished, more needed, being checked and closed are told apart", () => {
  const shut = { charges_enabled: false };
  assert.equal(state({ ...shut, details_submitted: false, requirements: { currently_due: ["external_account"] } }), "started");
  assert.equal(state({ ...shut, requirements: { currently_due: ["external_account"] } }), "needs");
  assert.equal(state({ ...shut, requirements: { disabled_reason: "requirements.pending_verification" } }), "checking");
  for (const why of ["rejected.fraud", "rejected.other"]) {
    assert.deepEqual(sellerStatus({ ...READY, requirements: { disabled_reason: why, currently_due: ["external_account"] } }), { state: "blocked", needs: [], due: null, reason: why });
  }
});

test("what is needed is listed once, overdue first, with its last day", () => {
  const got = sellerStatus({ ...READY, requirements: { currently_due: ["external_account", "individual.dob.day"], past_due: ["individual.dob.day"], current_deadline: 1893456000 } });
  assert.deepEqual(got, { state: "ready", needs: ["individual.dob.day", "external_account"], due: "2030-01-01T00:00:00.000Z", reason: null });
  assert.equal(sellerStatus({ ...READY, requirements: { current_deadline: 1893456000 } }).due, null, "no last day when nothing is needed");
});

test("Stripe's names become plain words, each said once, and an unknown one is still mentioned", () => {
  assert.deepEqual(needWords(["individual.dob.day", "individual.dob.month", "external_account"]), ["Your date of birth", "The bank account your money goes to"]);
  assert.deepEqual(needWords(["individual.verification.document", "individual.ssn_last_4", "company.address.city", "tos_acceptance.date", "business_profile.url"]),
    ["A photo of your ID or a paper that proves your details", "Your Social Security or tax number", "Your address", "Your yes to Stripe's terms", "What you sell, and your website if you have one"]);
  assert.deepEqual(needWords(["something_new"]), ["One more detail Stripe will ask for"]);
  assert.deepEqual(needWords([]), []);
});

test("an account is tied to a row and to who opened it only by the note our server left on it", () => {
  assert.deepEqual(noteOf({ id: "acct_x", metadata: newSeller(ROW, BY, "US").metadata }), { row: ROW, by: BY });
  const whole = { app: "horsegpt", pay_account: ROW, opened_by: BY };
  for (const metadata of [undefined, {}, { ...whole, app: undefined }, { ...whole, app: "another" }, { ...whole, pay_account: "1 or 1=1" }, { app: "horsegpt", pay_account: ROW }, { ...whole, opened_by: "me" }]) assert.equal(noteOf({ id: "acct_x", metadata }), null);
});

test("every refusal has its own words, and anything else says to try again", () => {
  const codes = ["HG_OFF", "HG_PARENT_DOES", "HG_ADULTS_ONLY", "HG_NOT_PARENT", "HG_RATE_LIMIT", "HG_BLOCKED_BY_STRIPE", "HG_OTHER_PERSON"].map((c) => sellerProblem(`${c}: words`));
  assert.deepEqual(codes, ["off", "parent", "adults", "not_yours", "limit", "closed", "other"]);
  assert.equal(sellerProblem("fetch failed"), "failed");
  for (const c of [...codes, "failed"]) assert.ok(SELLER_PROBLEMS[c]);
});
