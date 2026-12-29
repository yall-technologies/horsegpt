import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { SEED_MEMBER, checkA11y, signInAsMember } from "./flows/member";
import { sql } from "./helpers";

// Admin, AI & Cost: how fast the AI is, how often it is right, before and after, beside the targets (change file 20261226169960).
// Every row here is test data under its own made-up model names, taken out again at the end.
const tag = () => randomUUID().replace(/-/g, "").slice(0, 8);
const TITLE = "AI speed, accuracy and cost";
const memberId = async () => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]))[0].id;
const makeAdmin = (id: string) => sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'", [id]);
const noAdmin = (id: string) => sql("delete from horsegpt.admins where user_id = $1", [id]);
const tries = (model: string, job: string, outcome: string, ms: number[]) =>
  sql("insert into horsegpt.ai_usage (job, model, conversation_id, outcome, ms, output_tokens) select $2, $1, '00000000-0000-4000-8000-0000000000aa', $3, m, 100 from unnest($4::int[]) m", [model, job, outcome, ms]);
// The times of a whole answer come from their own change file (20261226169950). With it, one try here is an answer with its times; without it, the page has to say so.
const timesKept = async () => (await sql<{ n: number }>("select count(*)::int n from information_schema.columns where table_schema = 'horsegpt' and table_name = 'ai_usage' and column_name = 'first_sign_ms'"))[0].n === 1;
const saveRun = (model: string, kind: string, real: boolean, agoMinutes: number, [right, handed, unproven, wrong]: number[]) =>
  sql(`insert into horsegpt.answer_test_runs (kind, model, code_version, test_set, real_ai, started_at, finished_at, passed, total, right_count, handed_on, unproven, wrong)
    values ($1, $2, 'abc1234', 'Test data 100', $3, now() - make_interval(mins => $4), now(), $5::int, $5::int + $6::int + $7::int + $8::int, $5, $6, $7, $8)`, [kind, model, real, agoMinutes, right, handed, unproven, wrong]);
const cleanUp = async (model: string) => {
  await sql("delete from horsegpt.ai_usage where model like $1", [`${model}%`]);
  await sql("delete from horsegpt.answer_test_runs where model like $1", [`${model}%`]);
};

test("an ordinary member can't open the AI speed and accuracy page", async ({ page }) => {
  await signInAsMember(page);
  await noAdmin(await memberId());
  await page.goto("/admin/ai");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toHaveCount(0);
  await expect(page.getByText("Target:")).toHaveCount(0);
});

test("an admin sees the speed of each AI, a missed target, and what nobody measured", async ({ page }) => {
  const model = `test-${tag()}`;
  await signInAsMember(page);
  const id = await memberId();
  await makeAdmin(id);
  try {
    await tries(model, "chat:tools", "ok", [2000, 9000, 20000]);
    await tries(model, "chat:tools", "failed", [90000]);
    const kept = await timesKept();
    if (kept) await sql("update horsegpt.ai_usage set total_ms = 21000, first_word_ms = 2500, first_sign_ms = 300, before_ai_ms = 900, lookup_ms = 1200, ai_steps = 2, lookups = 1, tries = 1, answered_from = 'ai' where model = $1 and ms = 20000", [model]);
    await tries(`${model}-eyes`, "read:vision", "ok", [4000]);
    await saveRun(model, "chat", true, 1, [70, 20, 8, 2]);
    await page.goto("/admin/ai?days=7");
    await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
    const target = (name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
    const steps = page.getByRole("table", { name: "Where the time goes in an answer" });
    if (kept) await expect(steps.getByRole("row", { name: /^Something on the screen/ })).not.toContainText("Not recorded yet");
    else {
      await expect(target("Chat: something on the screen")).toContainText("Not recorded yet");
      await expect(target("Chat: something on the screen").getByText(/Target (met|missed)/)).toHaveCount(0);
      await expect(steps.getByText("Not recorded yet")).toHaveCount(10);
    }
    await expect(target("Chat: wrong answers, newest test")).toContainText("Target missed");
    const row = page.getByRole("region", { name: "Speed by AI model" }).getByRole("row").filter({ has: page.getByRole("link", { name: model, exact: true }) });
    await expect(row.getByRole("cell")).toHaveText([...(kept ? ["21 s", "21 s", "2.5 s", "2.5 s"] : Array<string>(4).fill("Not recorded yet")), "9 s", "18.9 s", "4", "1"]);
    await checkA11y(page, "AI speed and accuracy");
    await row.getByRole("link").click();
    await expect(page.getByRole("link", { name: "Show all models" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Speed by day, newest first" }).getByRole("row")).toHaveCount(2);
    await page.getByRole("navigation", { name: "Which AI work" }).getByRole("link", { name: "Paper reader" }).click();
    await expect(page.getByRole("link", { name: `${model}-eyes` })).toBeVisible();
    await page.getByRole("link", { name: "Change the targets" }).click();
    const group = page.locator("details", { has: page.getByRole("heading", { name: "AI targets", exact: true }) });
    await expect(group.locator("summary")).toBeInViewport();
    await group.locator("summary").click(); // the settings groups are closed until they are tapped
    await expect(group.getByLabel("Something on the screen")).toBeVisible();
  } finally {
    await cleanUp(model);
    await noAdmin(id);
  }
});

test("an admin saves a test run, sees before and after, and a pretend AI never counts toward a target", async ({ page }) => {
  const model = `test-${tag()}`;
  await signInAsMember(page);
  const id = await memberId();
  await makeAdmin(id);
  try {
    await saveRun(model, "chat", true, 2, [60, 20, 17, 3]);
    await saveRun(`${model}-pretend`, "chat", false, 0, [99, 0, 0, 1]);
    await page.goto("/admin/ai");
    const fill = async (wrong: string) => {
      await page.getByText("Save a test run", { exact: true }).click();
      await page.getByRole("combobox", { name: "What was tested" }).selectOption("chat");
      await page.getByRole("combobox", { name: "Who answered" }).selectOption("true");
      await page.getByRole("textbox", { name: "AI model" }).fill(model);
      await page.getByRole("textbox", { name: "Test questions" }).fill("Test data 100");
      await page.getByRole("textbox", { name: "Code version" }).fill("def5678");
      await page.getByLabel("When it ran (UTC)").fill(new Date().toISOString().slice(0, 16));
      for (const [name, n] of [["Got right", "80"], ["Handed on", "15"], ["Unproven", "5"], ["Wrong", wrong]]) await page.getByRole("spinbutton", { name, exact: true }).fill(n);
      await page.getByRole("textbox", { name: /^Reason/ }).fill("Saving a test run in a click test");
      await page.getByRole("button", { name: "Save the test run" }).click();
    };
    await fill("0");
    await expect(page.getByText("Saved. It is in the list of test runs now.")).toBeVisible();
    const [saved] = await sql<{ id: string; total: number }>("select id, total from horsegpt.answer_test_runs where model = $1 and code_version = 'def5678'", [model]);
    expect(saved.total).toBe(100);
    const [before] = await sql<{ id: string }>("select id from horsegpt.answer_test_runs where model = $1 and code_version = 'abc1234'", [model]);
    await page.goto(`/admin/ai?chat_before=${before.id}&chat_after=${saved.id}`);
    const both = page.getByRole("table", { name: "Before and after, side by side" }).first();
    await expect(both.getByRole("row", { name: /^Got right/ }).getByRole("cell")).toHaveText(["6060%", "8080%"]);
    await expect(both.getByRole("row", { name: /^Wrong/ }).getByRole("cell")).toHaveText(["3 wrong", "0"]);
    // The pretend AI's run is in the list, marked, and the target reads the real one.
    await expect(page.getByRole("region", { name: "All test runs, newest first" }).getByRole("row").filter({ hasText: `${model}-pretend` })).toContainText("Pretend AI");
    await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Chat: wrong answers, newest test" }) })).toContainText("Target met");
  } finally {
    await cleanUp(model);
    await noAdmin(id);
  }
});

test("the page is in Spanish", async ({ page, context, baseURL }) => {
  const model = `test-${tag()}`;
  await signInAsMember(page);
  const id = await memberId();
  await makeAdmin(id);
  try {
    await tries(model, "chat:tools", "ok", [2000]);
    await saveRun(model, "chat", true, 1, [70, 20, 8, 2]);
    await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
    await page.goto("/admin/ai");
    await expect(page.getByRole("heading", { name: "Velocidad, aciertos y costo de la IA" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Metas", exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Intento completo, lo típico" }).first()).toBeVisible();
    await expect(page.getByText("Meta no cumplida").first()).toBeVisible();
    for (const english of ["Target:", "Not recorded yet", "Whole try, typical", "Handed on", "Got right"]) await expect(page.getByText(english, { exact: true })).toHaveCount(0);
  } finally {
    await cleanUp(model);
    await noAdmin(id);
  }
});
