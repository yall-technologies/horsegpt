import { randomUUID } from "node:crypto";
import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { loadSamples } from "../fixtures/screens/samples";
import { checkA11y, finishSetup, joinWithCode, setupInvite, sql, uniqueEmail } from "./helpers";

// Events and Entries: no note from an adult to a teen through a handed-over entry, and a new rider's age in a class by age.
// Everyone here is made up; the show is the sample one with fresh ids, like in events-day.spec.ts.
const IDS = ["aaaaaaaa", "bbbbbbbb", "cccccccc", "dddddddd", "eeeeeeee", "ffffffff", "99999999"];
const tag = `h${randomUUID().slice(0, 6)}`;
const fresh = new Map(IDS.map((i) => [i, randomUUID().slice(0, 8)]));
const uid = (head: string, n: number) => `${fresh.get(head)}-0000-4000-8000-00000000000${n}`;
const show = `${tag}-winter-classic`, EVENT = uid("bbbbbbbb", 1), OPEN = uid("cccccccc", 1), RELAY = uid("cccccccc", 3), FIRST = uid("eeeeeeee", 1);

test.describe.configure({ mode: "serial" });
let rider: Page, office: Page, taker: Page;
const who = { taker: "" };

async function join(browser: Browser, info: TestInfo, first: string, last: string): Promise<{ page: Page; id: string }> {
  const ctx = await browser.newContext({ ...info.project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage(), email = uniqueEmail("events-handover");
  await joinWithCode(page, await setupInvite(email), email, first, last);
  await finishSetup(page);
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return { page, id };
}
const one = async <T>(text: string, params: unknown[] = []) => (await sql<T>(text, params))[0]!;
const entryCard = (page: Page, words: string) => page.locator("#enter li").filter({ hasText: words });

test.beforeAll(async ({ browser }, info) => {
  test.setTimeout(180_000);
  const r = await join(browser, info, "Riley", "Rider"), o = await join(browser, info, "Olive", "Office"), t = await join(browser, info, "Taylor", "Teen");
  [rider, office, taker] = [r.page, o.page, t.page];
  who.taker = t.id;
  let text = loadSamples()["/events/[slug]"]!.make![0]!.replaceAll(":member", `'${r.id}'::uuid`);
  for (const [old, now] of fresh) text = text.replaceAll(old, now);
  text = text.replaceAll(uid("aaaaaaaa", 1), o.id); // the sample show's office is the member who signed up
  await sql(text.replaceAll("sample-", `${tag}-`).replaceAll("Sample ", `${tag} `).replaceAll("'sample ", `'${tag} `).replaceAll("sample.", `${tag}.`));
  await sql("insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)", [r.id, t.id]);
  // Straight in, past the entry rules and the sign-up: one more entry, and Taylor is a teen.
  await sql(`set session_replication_role = replica; update horsegpt.accounts set adult_on = current_date + 900 where user_id = '${t.id}';
    insert into horsegpt.entries (id, event_id, class_id, entrant_id, rider_name, horse_name, status, fee_cents) values ('${uid("eeeeeeee", 7)}', '${EVENT}', '${RELAY}', '${r.id}', 'Riley Rider', 'STILL OWED', 'pending', 4000)`);
});
test.afterAll(async () => { for (const p of [rider, office, taker]) await p?.context().close(); });

test("a note doesn't go along to a teen the rider can't message", async () => {
  await rider.goto(`/events/${show}`);
  const card = entryCard(rider, "Partner Relay · STILL OWED");
  await card.locator("summary", { hasText: "Hand this entry to someone" }).click();
  await expect(card.getByText("Goes along only if the two of you can message each other here.")).toBeVisible();
  await card.getByLabel("Who gets it").selectOption(who.taker);
  await card.getByLabel("Note (optional)").last().fill("Text me tonight.");
  await card.getByRole("button", { name: /^Ask them/ }).click();
  await expect(card.getByText("Asked, without your note", { exact: false })).toBeVisible();
  await taker.goto(`/events/${show}`);
  const offer = taker.locator("#enter li").filter({ hasText: "wants to hand you Partner Relay" });
  await expect(offer).toBeVisible();
  await expect(offer).not.toContainText("Text me tonight.");
  await offer.getByRole("button", { name: /^No thanks/ }).click();
  await expect(offer).toHaveCount(0);
});

test("in a class by age a new rider's name asks for the age, and the office sees it", async () => {
  await sql("update horsegpt.classes set min_age = 10, max_age = 17 where id = $1", [OPEN]);
  await rider.goto(`/events/${show}`);
  const card = entryCard(rider, "Open 4D · SAMPLE STREAK");
  await card.locator("summary", { hasText: "Change rider or note" }).click();
  await card.getByLabel("Rider", { exact: true }).fill("Robin Rider");
  await card.getByRole("button", { name: "Save change" }).click();
  await expect(card.getByRole("alert")).toContainText("Add the new rider's age");
  await card.getByLabel("Rider", { exact: true }).fill("Robin Rider");
  await card.getByLabel("New rider's age on show day").fill("12");
  await card.getByRole("button", { name: "Save change" }).click();
  await expect.poll(async () => one("select rider_name, rider_age from horsegpt.entries where id = $1", [FIRST])).toEqual({ rider_name: "Robin Rider", rider_age: 12 });
  await office.goto(`/producer/events/${EVENT}?tab=entries`);
  await expect(office.locator("li").filter({ hasText: "Robin Rider on" }).first()).toContainText("Rider's age 12");
  await checkA11y(office, "office entries with the rider's age");
});
