import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, PASSWORD, signUpMember, sql } from "./helpers";

// Admin's switch for Meet. Off: Meet is closed and says so, nothing links to it, and a member who already has a card
// can still leave, delete it, and report or block a match from their chat. On: Meet is as it was.
const meetSwitch = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'app_meet'`, [on]);
const shot = (page: Page, name: string) => page.screenshot({ path: `/tmp/meet-switch/${name}-${test.info().project.name}.png`, fullPage: true });
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;
const count = async (q: string, p: unknown[]) => Number((await sql<{ n: string }>(q, p))[0].n);
const closed = (page: Page) => page.getByRole("heading", { name: "Meet is turned off right now" });
const section = (page: Page) => page.getByRole("region", { name: "Meet horse people" });

type Person = { page: Page; id: string; email: string; about: string };
async function join(page: Page, tag: string): Promise<Person> {
  const email = await signUpMember(page, tag);
  const id = await idOf(email);
  const about = `Trail rides on weekends ${randomUUID().slice(0, 8)}.`;
  await page.goto("/meet");
  await page.getByLabel("About you").fill(about);
  await page.getByRole("button", { name: "Switch on Meet" }).click();
  await expect(page.getByRole("link", { name: "Matches", exact: true })).toBeVisible();
  return { page, id, email, about };
}
const card = (page: Page, p: Person) => page.getByRole("article").filter({ hasText: p.about });

/** Two members who matched and have a chat, made through the screens while Meet is on. */
async function matched(page: Page, browser: Browser) {
  await meetSwitch(true);
  const a = await join(page, "swa");
  const ctx = await browser.newContext();
  const b = await join(await ctx.newPage(), "swb");
  await card(b.page, a).getByRole("button", { name: /^Interested in / }).click();
  await expect(card(b.page, a)).toHaveCount(0);
  await a.page.goto("/meet");
  await card(a.page, b).getByRole("button", { name: /^Interested in / }).click();
  await expect(a.page).toHaveURL(/\/meet\?show=matches&new=1/);
  await card(a.page, b).getByRole("button", { name: /^Message / }).click();
  await expect(a.page).toHaveURL(/\/messages\/[0-9a-f-]{36}/);
  return { a, b, chat: new URL(a.page.url()).pathname, close: () => ctx.close() };
}

test.afterEach(async () => { await meetSwitch(false); });

test("off: a member with a match sees Meet is off, and can still report, block, leave and delete", async ({ page, browser }) => {
  test.slow();
  const { a, b, chat, close } = await matched(page, browser);
  await b.page.goto("/meet"); // still open in b's browser when the switch goes off
  await meetSwitch(false);

  await page.goto("/meet?show=matches");
  await expect(closed(page)).toBeVisible();
  await expect(page.getByText("Your chats are still in Messages.")).toBeVisible();
  await expect(page.getByText(b.about)).toHaveCount(0);
  await checkA11y(page, "meet-closed");
  await shot(page, "closed");

  // a page left open can't choose or save either
  await b.page.locator("summary", { hasText: "Your card and settings" }).click();
  await b.page.getByRole("button", { name: "Save changes" }).click();
  await expect(b.page.getByText("Meet is turned off right now.")).toBeVisible();

  await page.goto(chat);
  const safety = page.getByRole("region", { name: "Safety" });
  await safety.locator("summary", { hasText: "Report this member" }).click();
  await safety.getByRole("radio").first().check();
  await safety.getByRole("button", { name: "Send report" }).click();
  await safety.getByRole("button", { name: "Tap again to send the report" }).click();
  await expect(safety.getByText("Your report about this member was sent.")).toBeVisible();
  expect(await count(`select count(*) n from horsegpt.reports where reporter = $1 and target_id = $2`, [a.id, b.id])).toBe(1);
  await safety.getByRole("button", { name: "Block this member" }).click();
  await safety.getByRole("button", { name: /^Tap again to block/ }).click();
  await expect.poll(() => count(`select count(*) n from horsegpt.blocks where blocker = $1 and blocked = $2`, [a.id, b.id])).toBe(1);

  await page.goto("/meet");
  await page.getByRole("link", { name: "Leave Meet" }).click();
  await expect(page).toHaveURL(/\/settings#meet$/);
  await expect(section(page)).toContainText("You can still leave.");
  await checkA11y(page, "settings-meet");
  await expect.poll(async () => (await section(page).boundingBox())?.y).toBeGreaterThanOrEqual(64); // not under the top bar
  await shot(page, "settings-in");
  await section(page).getByRole("button", { name: "Leave Meet" }).click();
  await expect(section(page)).toContainText("You left Meet.");
  await shot(page, "settings-left");
  expect(await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1 and is_on`, [a.id])).toBe(0);
  await section(page).getByRole("button", { name: "Delete my card" }).click();
  await section(page).getByRole("button", { name: "Tap again to delete" }).click();
  await expect(section(page)).toHaveCount(0);
  expect(await count(`select (select count(*) from horsegpt.meet_profiles where user_id = $1) + (select count(*) from horsegpt.meet_choices where chooser = $1) n`, [a.id])).toBe(0);
  expect(await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1`, [b.id])).toBe(1);
  await close();
});

test("off: a member who never joined can't get in, and nothing links to Meet", async ({ page }) => {
  await meetSwitch(false);
  await signUpMember(page, "swnew");
  await page.goto("/meet");
  await expect(closed(page)).toBeVisible();
  await expect(page.getByRole("link", { name: "See all apps" })).toBeVisible();
  await expect(page.getByLabel("About you")).toHaveCount(0);
  await shot(page, "closed-new");
  for (const place of ["/community", "/groups"]) {
    await page.goto(place);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('main a[href="/meet"]')).toHaveCount(0);
  }
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Phone calendar link" })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
  await meetSwitch(true);
  await page.goto("/community");
  await expect(page.locator('main a[href="/meet"]')).toBeVisible();
  await page.goto("/groups");
  await expect(page.locator('main a[href="/meet"]').first()).toBeVisible();
});

test("off: a member whose age is corrected to under 18 can only delete the card, and reads nothing about Meet", async ({ page, context, baseURL }) => {
  await meetSwitch(true);
  const kid = await join(page, "swage");
  // the age field is locked for members; triggers off for this one test update
  await sql(`set session_replication_role = replica;
    update horsegpt.accounts set adult_on = current_date + 400 where user_id = '${kid.id}';
    set session_replication_role = origin;`);
  await meetSwitch(false);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Tu tarjeta de perfil" })).toBeVisible();
  await expect(page.getByText("Los demás miembros no pueden verla. Puedes eliminarla aquí.")).toBeVisible();
  await context.addCookies([{ name: "hg_lang", value: "en", url: baseURL! }]);
  await page.goto("/settings");
  const saved = page.getByRole("region", { name: "Your profile card" });
  await expect(saved.getByRole("button")).toHaveCount(1);
  await expect(page.locator("main")).not.toContainText("Meet");
  await saved.scrollIntoViewIfNeeded();
  await shot(page, "settings-under-18");
  await saved.getByRole("button", { name: "Delete my card" }).click();
  await saved.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(saved).toHaveCount(0);
  expect(await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1`, [kid.id])).toBe(0);
});

test("off: calls that skip the screen are refused too, and leaving that way still works", async ({ page, browser, request }) => {
  test.slow();
  const { a, b, close } = await matched(page, browser);
  await meetSwitch(false);
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const signedIn = await request.post(`${api}/auth/v1/token?grant_type=password`, { headers: { apikey }, data: { email: a.email, password: PASSWORD } });
  const headers = { apikey, authorization: `Bearer ${(await signedIn.json()).access_token}`, "accept-profile": "horsegpt", "content-profile": "horsegpt" };
  const rpc = async (fn: string, data: object) => { const r = await request.post(`${api}/rest/v1/rpc/${fn}`, { headers, data }); return { status: r.status(), body: await r.text() }; };
  expect((await rpc("meet_status", {})).body).toContain("on"); // the calls below are really signed in as a
  for (const fn of ["meet_cards", "meet_matches"]) expect(await rpc(fn, {})).toEqual({ status: 200, body: "[]" });
  for (const [fn, data] of [["meet_choose", { p_user: b.id, p_choice: "interested" }], ["meet_message", { p_user: b.id }], ["meet_set", { p_on: true }]] as const) {
    expect((await rpc(fn, data)).status, fn).toBe(403);
  }
  const table = `${api}/rest/v1/meet_profiles`;
  const seen = (await (await request.get(`${table}?select=user_id`, { headers })).json()) as { user_id: string }[];
  expect(seen).toEqual([{ user_id: a.id }]);
  expect((await request.patch(`${table}?user_id=eq.${a.id}`, { headers, data: { is_on: false } })).ok()).toBe(true);
  expect((await request.patch(`${table}?user_id=eq.${a.id}`, { headers, data: { is_on: true } })).status()).toBe(403);
  expect(await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1 and is_on`, [a.id])).toBe(0);
  await close();
});

test("off in Spanish, and turning it back on brings cards and matches back", async ({ page, browser, context, baseURL }) => {
  test.slow();
  const { a, b, close } = await matched(page, browser);
  await meetSwitch(false);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/meet");
  await expect(page.getByRole("heading", { name: "Conocer está desactivado en este momento" })).toBeVisible();
  await expect(page.getByText("Tus chats siguen en Mensajes.")).toBeVisible();
  await shot(page, "closed-es");
  await page.getByRole("link", { name: "Salir de Conocer" }).click();
  await expect(page.getByRole("button", { name: "Salir de Conocer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Eliminar mi tarjeta" })).toBeVisible();
  await expect(page.getByText("Aun así puedes salir.")).toBeVisible();
  await expect(page.getByText("Tus chats se quedan en Mensajes.")).toBeVisible();
  await shot(page, "settings-es");
  await context.addCookies([{ name: "hg_lang", value: "en", url: baseURL! }]);

  await meetSwitch(true);
  await page.goto("/meet?show=matches");
  await expect(card(page, b)).toBeVisible();
  await shot(page, "back-on");
  await page.goto("/settings");
  await expect(section(page)).toHaveCount(0);
  expect(a.id).not.toBe(b.id);
  await close();
});
