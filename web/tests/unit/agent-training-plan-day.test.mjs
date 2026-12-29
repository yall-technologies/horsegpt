// The AI counts a plan's days Monday = 1. A saved plan counts Monday = 0.   node --test tests/unit/agent-training-plan-day.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { barn } from "./fixtures/agent-world.mjs";

const { propose } = await import("../../src/features/chat-ai/services/propose.ts");
const MONDAY = 1, SUNDAY = 7;

test("a plan's Monday and Sunday are saved as Monday and Sunday", async () => {
  const { writes, rows } = barn();
  const items = [{ day: MONDAY, exercise: "Long trot", minutes: 20 }, { day: SUNDAY, exercise: "Walk", minutes: 30 }];
  const made = await propose("add_training_plan", { title: "Winter legs", items }, null);
  assert.equal(made.state, "done", JSON.stringify(made));
  assert.deepEqual(rows[writes.indexOf("training_plans:insert")].items.map((i) => i.day), [0, 6]);
});
