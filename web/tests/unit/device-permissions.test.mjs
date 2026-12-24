import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// horsegpt.com may use the camera, microphone and location of a member who says yes. No other site inside a page may.
test("the site can ask for the camera, microphone and location, and only for itself", () => {
  const config = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
  const policy = /key: "Permissions-Policy", value: "([^"]+)"/.exec(config)?.[1];
  assert.deepEqual(policy?.split(", ").sort(), ["camera=(self)", "geolocation=(self)", "microphone=(self)"]);
});
