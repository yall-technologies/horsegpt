// Twilio's reports on texts: only signed ones count, both shapes are read, no phone number is kept (SAAS-190).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { twilioSigned } from "../../src/features/admin-support/domain/twilio-signature.ts";
import { readTextOutcomes, textFailReason } from "../../src/features/admin-support/domain/text-outcome.ts";

const SID = `SM${"a1".repeat(16)}`;

test("matches the signature Twilio's own library makes", () => {
  // Made with twilio.getExpectedTwilioSignature (npm package twilio) for this address, form and made-up token.
  const call = { url: "https://example.test/api/webhooks/twilio", body: "To=%2B15550100&MessageStatus=undelivered&MessageSid=SM123&ErrorCode=30007", json: false, token: "test-token", signature: "J1nutoaIYlih305n5NsX7jwP/rU=" };
  assert.equal(twilioSigned(call), true);
  assert.equal(twilioSigned({ ...call, body: call.body.replace("undelivered", "delivered") }), false);
  assert.equal(twilioSigned({ ...call, token: "other" }), false);
  assert.equal(twilioSigned({ ...call, signature: null }), false);
  assert.equal(twilioSigned({ ...call, token: "" }), false);
});

test("a JSON report also needs the right body fingerprint", () => {
  const body = "[]";
  const url = `https://example.test/api/webhooks/twilio?bodySHA256=${createHash("sha256").update(body).digest("hex")}`;
  const signature = createHmac("sha1", "t").update(url).digest("base64");
  assert.equal(twilioSigned({ url, body, json: true, token: "t", signature }), true);
  assert.equal(twilioSigned({ url, body: "[{}]", json: true, token: "t", signature }), false);
});

test("reads both report shapes and leaves the phone number behind", () => {
  const form = readTextOutcomes(`To=%2B15550100&MessageSid=${SID}&MessageStatus=undelivered&ErrorCode=30034`, false);
  assert.deepEqual(form, [{ ref: SID, outcome: "failed", error: 30034 }]);
  const stream = readTextOutcomes(JSON.stringify([{ data: { attempt_sid: SID, message_status: "DELIVERED", to: "+15550100" } }, { data: {} }]), true);
  assert.deepEqual(stream, [{ ref: SID, outcome: "delivered", error: null }]);
  assert.deepEqual(readTextOutcomes("not json", true), []);
  assert.deepEqual(readTextOutcomes(`MessageSid=${SID}&MessageStatus=mystery`, false), []);
});

test("blocked and unregistered numbers are named in plain words", () => {
  assert.match(textFailReason(30007), /spam/);
  assert.match(textFailReason(30034), /registered/);
  assert.equal(textFailReason(null), "No reason given");
});
