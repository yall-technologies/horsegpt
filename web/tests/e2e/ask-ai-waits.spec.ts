import { test, expect } from "@playwright/test";
import pg from "pg";
import { signUpMember, sql } from "./helpers";

// With Admin's switch chat_guided_flow on, everything the AI does for a member waits for their tap, and tapping twice saves once.
// Code reads this order without the AI's help (the stand-in AI gives no usable pick); the save is real, in the test database.

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const flow = (on: boolean) => sql("update horsegpt.system_settings set value = to_jsonb($1::boolean) where key = 'chat_guided_flow'", [on]);
test.beforeAll(() => flow(true));
test.afterAll(() => flow(false));

test("a private action waits on its card, and two taps on Confirm at the same moment save it once", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "waits");
  const saved = () => sql<{ n: number }>("select count(*)::int as n from horsegpt.expenses e join auth.users u on u.id = e.created_by where u.email = $1 and e.amount_cents = 4500", [email]).then((r) => r[0].n);
  const cards = () => sql<{ id: string; status: string }>("select a.id, a.status from horsegpt.agent_actions a join auth.users u on u.id = a.user_id where u.email = $1", [email]);

  await page.goto("/money", { waitUntil: "networkidle" });
  await page.getByTestId("page-helper-open").first().click();
  const panel = page.getByTestId("page-helper");
  await panel.getByPlaceholder("Ask, or tell me what to do").fill("I spent $45 on feed today");
  await panel.getByRole("button", { name: "Send" }).click();
  const card = panel.getByTestId("agent-card").first();
  await expect(card).toHaveAttribute("data-status", "pending", { timeout: 30_000 });
  await expect(card).toContainText("Nothing happens until you tap Confirm");
  const made = await cards();
  expect(made.map((c) => c.status)).toEqual(["pending"]);
  expect(await saved(), "nothing saved before the tap").toBe(0);

  // The same card open in two places, both tapped at once.
  const other = await page.context().newPage();
  await other.goto(`/ai/do/${made[0].id}`, { waitUntil: "networkidle" });
  const second = other.getByTestId("agent-card").first();
  await expect(second).toHaveAttribute("data-status", "pending");
  // The database holds the card until both taps have read it as waiting, so they really do meet.
  const hold = new pg.Client({ connectionString: DB });
  await hold.connect();
  try {
    await hold.query("begin");
    await hold.query("select 1 from horsegpt.agent_actions where id = $1 for update", [made[0].id]);
    await Promise.all([card, second].map((c) => c.getByRole("button", { name: "Confirm" }).click()));
    const meeting = () => sql<{ n: number }>("select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like '%agent_actions%'").then((r) => r[0].n);
    await expect.poll(meeting, { message: "both taps are waiting for the card", timeout: 30_000 }).toBe(2);
    await hold.query("commit");
  } finally { await hold.end(); }
  await expect.poll(async () => (await cards())[0].status, { timeout: 30_000 }).toBe("done");
  await other.reload({ waitUntil: "networkidle" });
  await expect(second).toHaveAttribute("data-status", "done");
  expect(await saved(), "saved once").toBe(1);
  await other.close();
});

test("a day typed too loosely to read is asked for with days to tap, and the tap puts that day on the card", async ({ page }) => {
  test.setTimeout(90_000);
  const email = await signUpMember(page, "loose-day");
  await page.goto("/money", { waitUntil: "networkidle" });
  await page.getByTestId("page-helper-open").first().click();
  const panel = page.getByTestId("page-helper");
  await panel.getByPlaceholder("Ask, or tell me what to do").fill("I spent $45 on feed lastnght");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(panel).toContainText("I can't tell which day \"lastnght\" is", { timeout: 30_000 });
  await expect(panel).not.toContainText("<<");
  await expect(panel.getByTestId("agent-card")).toHaveCount(0);
  await panel.getByRole("button", { name: "Yesterday", exact: true }).click();
  await expect(panel.getByTestId("agent-card").first()).toHaveAttribute("data-status", "pending", { timeout: 30_000 });
  const [{ args }] = await sql<{ args: { amount: number; date: string } }>("select a.args from horsegpt.agent_actions a join auth.users u on u.id = a.user_id where u.email = $1", [email]);
  const day = (back: number) => new Date(Date.now() - back * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  // The member's day may turn while the test runs, so either side of it is fine. Today never is, unless it just turned.
  expect(args.amount).toBe(45);
  expect([day(1), day(2)]).toContain(args.date);
});

test("a card whose first tap never finished says so, and offers no Confirm", async ({ page }) => {
  test.setTimeout(90_000);
  const email = await signUpMember(page, "tapped");
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.agent_actions (user_id, action, risk, status, summary, args, decided_at)
    select id, 'add_expense', 'confirm', 'pending', 'TEST Log $45', '{"amount":45,"kind":"feed"}', now() from auth.users where email = $1 returning id`, [email]);
  await page.goto(`/ai/do/${id}`, { waitUntil: "networkidle" });
  const card = page.getByTestId("agent-card").first();
  await expect(card).toContainText("Being worked on");
  await expect(card.getByRole("button", { name: "Confirm" })).toHaveCount(0);
  await card.getByRole("button", { name: "Check again" }).click();
  await expect(card).toContainText("Your first tap is still being worked on");
  await sql("update horsegpt.agent_actions set decided_at = now() - interval '16 minutes' where id = $1", [id]);
  await card.getByRole("button", { name: "Check again" }).click();
  await expect(card).toHaveAttribute("data-status", "failed", { timeout: 15_000 });
  await expect(card).toContainText("Look for it on its page first");
});
