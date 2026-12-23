// Show check-in scans a rider's QR with the live camera, so the site header must let our own pages open it.
import { test } from "node:test";
import assert from "node:assert/strict";
import config from "../../next.config.ts";

test("our own pages may use the camera, microphone and location; no other site may", async () => {
  const everyPage = (await config.headers()).find((rule) => rule.source === "/(.*)");
  const policy = everyPage.headers.find((h) => h.key === "Permissions-Policy").value;
  assert.equal(policy, "camera=(self), microphone=(self), geolocation=(self)");
});
