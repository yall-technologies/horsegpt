import { test } from "node:test";
import assert from "node:assert/strict";
import { proofNavigateHorse, proofTier1Undo, proofTier2Blocks, proofKillSwitch } from "../../src/features/chat-ai/domain/safety-proof.ts";
import { twoStepLoad, pickApps } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { runSpecialists, SPECIALIST_SLUGS } from "../../src/features/chat-ai/domain/specialists.ts";
import { stopAiDegrades, bl12Allows } from "../../src/features/chat-ai/domain/bl12-isolation.ts";
import { HOT_PATH_KEYS } from "../../src/features/chat-ai/domain/hot-paths.ts";

const HORSE = "11111111-1111-4111-8111-111111111111";

test("voice or chat navigates to /horses/[id]", () => {
  assert.equal(proofNavigateHorse(HORSE), true);
});

test("Tier 1 write logs and 1-tap Undo reverts cleanly", () => {
  assert.equal(proofTier1Undo(), true);
});

test("Tier 2 money or entry action blocks until explicit confirm", () => {
  assert.equal(proofTier2Blocks(false).run, "confirm");
  assert.equal(proofTier2Blocks(true).run, "now");
});

test("Admin Studio tool kill switch disables a tool immediately", () => {
  const live = [{ tool_key: "open_screen", app_id: "chat-ai", enabled: true, risk_tier: "navigate" }];
  const killed = [{ tool_key: "open_screen", app_id: "chat-ai", enabled: false, risk_tier: "navigate" }];
  assert.equal(proofKillSwitch(live, "open_screen"), true);
  assert.equal(proofKillSwitch(killed, "open_screen"), false);
});

test("2-step loader picks at most 2 apps and 8 hot paths exist", () => {
  assert.equal(HOT_PATH_KEYS.length, 8);
  assert.equal(pickApps("log feed for this horse").length <= 2, true);
  const loaded = twoStepLoad("search the graph", [
    { tool_key: "search_graph", app_id: "chat-ai", enabled: true, risk_tier: "read" },
    { tool_key: "add_reminder", app_id: "today-reminders", enabled: true, risk_tier: "safe_write" },
  ]);
  assert.equal(loaded.tools.every((t) => loaded.apps.includes(t.app_id)), true);
});

test("7 specialists can run 1 to 3 in parallel", async () => {
  assert.equal(SPECIALIST_SLUGS.length, 7);
  const rows = SPECIALIST_SLUGS.map((slug) => ({
    slug, label: slug, system_prompt: "p", model_route: "fast", allowed_tool_keys: [], max_hops: 1,
    enabled: true, owner_only: slug === "admin_ops", host: slug === "admin_ops" ? "admin.horsegpt.com" : "horsegpt.com",
  }));
  const out = await runSpecialists(rows, async (row) => row.slug);
  assert.equal(out.length, 3);
});

test("stop_ai leaves screens working and BL-12 blocks lockbox tables", () => {
  assert.deepEqual(stopAiDegrades(true), { ai: false, screens: true });
  assert.equal(bl12Allows("vetvault_access_grants", false), false);
  assert.equal(bl12Allows("animals", false), true);
});
