// The admin home reads in plain words, and each service state has one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plainStatus } from "../../src/features/admin-studio/domain/plain-status.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("service states show as plain words", () => {
  assert.equal(plainStatus("no_heartbeat"), "Not heard from");
  assert.equal(plainStatus("READY"), "Working");
  assert.equal(plainStatus("failure"), "checks failed");
  assert.equal(plainStatus("some_NEW_state"), "some new state");
  assert.equal(plainStatus(null), "no checks yet");
});

test("the admin home has no developer words", () => {
  for (const file of ["app/(studio)/layout.tsx", ...["studio-home", "telemetry-strip", "studio-tabs", "command-palette", "ai-chats-page", "ai-chats-client"].map((f) => `src/features/admin-studio/components/${f}.tsx`),
    "src/features/admin-support/components/evening-report-page.tsx", "components/admin/RealTimeCommandCenter.tsx", "app/api/admin/command-center/route.ts"])
    assert.doesNotMatch(read(file), /Founder OS|command plane|Token unset|DLQ|Drift \$|"PII|PII Red|No SHA|Merge Train|Latency<|heartbeat recorded|published to/, file);
});
