import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { horseHref, matchHotPath, NAVIGATE, HOT_PATH_KEYS } from "../../src/features/chat-ai/domain/hot-paths.ts";
import { applySafeWrite, decideTier, undoSafeWrite } from "../../src/features/chat-ai/domain/tool-tiers.ts";
import { toolIsLive, twoStepLoad, pickApps } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { TIER_HIGH_RISK } from "../../src/features/chat-ai/domain/lane5-limits.ts";
import { runSpecialists, SPECIALIST_SLUGS } from "../../src/features/chat-ai/domain/specialists.ts";
import { stopAiDegrades, bl12Allows } from "../../src/features/chat-ai/domain/bl12-isolation.ts";

const HORSE = "11111111-1111-4111-8111-111111111111";

test("voice or chat navigates to /horses/[id]", () => {
  const hit = matchHotPath("open this horse status", HORSE);
  assert.equal(hit?.result.type === NAVIGATE && hit.result.href === horseHref(HORSE), true);
});

test("Tier 1 write logs and 1-tap Undo reverts cleanly", () => {
  const before = { note: "old" };
  const after = { note: "new" };
  const log = applySafeWrite("log_care_or_feed", before, after);
  const undone = undoSafeWrite(log);
  assert.equal(log.status === "done" && undone.log.status === "undone" && undone.state.note === "old", true);
});

test("Tier 2 money or entry action blocks until explicit confirm", () => {
  assert.equal(decideTier(TIER_HIGH_RISK, true, false).run, "confirm");
  assert.equal(decideTier(TIER_HIGH_RISK, true, true).run, "now");
});

test("Admin Studio tool kill switch disables a tool immediately", () => {
  const live = [{ tool_key: "open_screen", app_id: "chat-ai", enabled: true, risk_tier: "navigate" }];
  const killed = [{ tool_key: "open_screen", app_id: "chat-ai", enabled: false, risk_tier: "navigate" }];
  assert.equal(toolIsLive(live, "open_screen"), true);
  assert.equal(toolIsLive(killed, "open_screen"), false);
});

test("2-step loader picks at most 2 apps and 8 hot paths exist", () => {
  assert.equal(HOT_PATH_KEYS.length, 8);
  const rows = [
    { tool_key: "check_horse_status", app_id: "my-horses", enabled: true, risk_tier: "read", words: ["horse"] },
    { tool_key: "log_care_or_feed", app_id: "horse-health", enabled: true, risk_tier: "safe_write", words: ["feed", "care"] },
    { tool_key: "add_expense_or_split", app_id: "money", enabled: true, risk_tier: "high_risk_write", words: ["bill"] },
    { tool_key: "search_graph", app_id: "chat-ai", enabled: true, risk_tier: "read", words: ["search", "graph"] },
  ];
  assert.deepEqual(pickApps("log feed and care for this horse and bill it", rows), ["horse-health", "money"]);
  assert.deepEqual(pickApps("hello", rows, 2, "/money"), ["chat-ai"]);
  const loaded = twoStepLoad("search the graph", rows);
  assert.equal(loaded.tools.every((t) => loaded.apps.includes(t.app_id)), true);
});

test("Spanish questions load the same apps as English ones, with or without accents", () => {
  const file = readFileSync(new URL("../../supabase/migrations/20261223087000_horsegpt_ai_tools_as_settings.sql", import.meta.url), "utf8");
  const rows = [...file.matchAll(/\('(\w+)', (?:true|false),\s*'\{[^}]*\}'(?:::text\[\])?,\s*'\{([^}]*)\}'/g)]
    .map(([, key, words]) => ({ tool_key: key, app_id: key, enabled: true, risk_tier: "read", words: words.split(",").filter(Boolean) }));
  assert.equal(rows.length, 13);
  for (const [en, es] of [
    ["Remind me to deworm the mare", "Recuérdame desparasitar la yegua"],
    ["I spent $40 on a saddle", "Gasté $40 en una montura"],
    ["How many horses do I have", "¿Cuántos caballos tengo?"],
    ["Which barrel race can I enter", "¿A qué carrera de barriles me puedo inscribir?"],
    ["Share this with my vet", "Comparte esto con mi veterinario"],
  ]) {
    const [a, b] = [pickApps(en, rows, rows.length), pickApps(es, rows, rows.length)];
    assert.ok(a.every((app) => b.includes(app)), `${es}: ${b} instead of ${a}`);
    assert.deepEqual(pickApps(es.normalize("NFD").replace(/\p{M}/gu, ""), rows, rows.length), b);
  }
  assert.deepEqual(pickApps("hello there", [{ tool_key: "x", app_id: "money", enabled: true, risk_tier: "read", words: ["-", " "] }]), ["chat-ai"]);
  assert.ok(!pickApps("How long is turnout", rows, rows.length).includes("draft_show_entry"));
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
