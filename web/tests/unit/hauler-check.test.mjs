// The federal hauling record, read into facts: only active hauling permissions count, and only the member's own number is theirs.
// Rows are made up, in the shape data.transportation.gov answers with (Company Census File and Motus Carrier, Dec 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { haulerFacts } from "../../src/features/travel-hauling/domain/hauler-record.ts";
import { haulerIsTheirs } from "../../src/features/travel-hauling/domain/hauler-is-theirs.ts";
import { haulerWords } from "../../src/features/travel-hauling/domain/hauler-words.ts";
import { usdotNumber } from "../../src/features/travel-hauling/domain/usdot-number.ts";

const company = { status_code: "A", legal_name: "SAMPLE HORSE TRANSPORT LLC", phy_state: "UT", phone: "8015550123", email_address: "OFFICE@SAMPLE.TEST" };
const hauls = { op_auth_type: "Motor Carrier of Property (Except Household Goods)", op_auth_status: "Active", min_cov_amount: "750000.000000000000000000", bipd_file: "1000000.000000000000000000", bus_telno: "8015550199" };
const none = "0E-18";
const words = (c, p) => haulerWords(haulerFacts(c, p)).map((l) => `${l.tone}: ${l.text}`);

test("active, allowed and insured", () => {
  assert.deepEqual(words(company, [hauls]), ["ok: USDOT number active", "ok: Allowed to haul for hire", "ok: $1,000,000 liability insurance on file"]);
});

test("a broker's or an inactive permission doesn't count, and neither does its insurance", () => {
  const broker = { ...hauls, op_auth_type: "Broker of Property (Except Household Goods)" };
  for (const p of [[broker], [{ ...hauls, op_auth_status: "Inactive" }], [{ ...hauls, op_auth_status: "Pending" }], []])
    assert.deepEqual(words({ ...company, status_code: "I" }, p), ["warn: USDOT number not active", "warn: No for-hire permission on file", "warn: No liability insurance on file"]);
});

test("too little or no insurance is a warning", () => {
  assert.equal(words(company, [{ ...hauls, bipd_file: "75000.0" }])[2], "warn: Only $75,000 liability insurance on file");
  assert.equal(words(company, [{ ...hauls, bipd_file: none }])[2], "warn: No liability insurance on file");
  assert.equal(words(company, [{ ...hauls, bipd_file: none, min_cov_amount: none }])[2], "warn: No liability insurance on file");
});

test("the number is theirs only with the phone or email on the record", () => {
  assert.equal(haulerIsTheirs({ phone: "18015550123", email: null }, company, []), true);
  assert.equal(haulerIsTheirs({ phone: "+1 801 555 0199", email: null }, company, [hauls]), true);
  assert.equal(haulerIsTheirs({ phone: null, email: "office@sample.test" }, company, []), true);
  assert.equal(haulerIsTheirs({ phone: "18015550000", email: "other@sample.test" }, company, [hauls]), false);
  assert.equal(haulerIsTheirs({ phone: null, email: null }, {}, [{}]), false);
  assert.equal(haulerIsTheirs({ phone: "", email: "" }, { phone: "", email_address: "" }, []), false);
});

test("typed numbers", () => {
  assert.equal(usdotNumber(" USDOT 1234567 "), "1234567");
  assert.equal(usdotNumber("#0123"), "123");
  for (const bad of ["", "0", "MC123", "123456789", "12a"]) assert.equal(usdotNumber(bad), null);
});
