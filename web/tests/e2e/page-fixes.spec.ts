import { test, expect, type Page } from "@playwright/test";
import pg from "pg";
import { signUpMember, sql } from "./helpers";

// Fixes from the owner's click-through (page-fixes batch): menu, titles, unread badge, off pages, settings, coaching,
// the Free plan limit, vet and sires pages, /terms, admin tabs. Runs on phone (390x844) and laptop (1440x900).
// SHOTS=/some/dir/ saves a few screenshots there.
const SHOTS = process.env.SHOTS;
test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize(info.project.name === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
});
const isPhone = (info: { project: { name: string } }) => info.project.name === "phone";
const shot = async (page: Page, name: string, info: { project: { name: string } }) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}-${info.project.name}.png`, fullPage: false });
};
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;

// The menu: on a phone it is the drawer behind the menu button, on a laptop the sidebar.
async function menu(page: Page, info: { project: { name: string } }) {
  if (isPhone(info)) {
    await page.getByRole("button", { name: "Open menu" }).click();
    return page.getByRole("dialog", { name: "Menu" });
  }
  return page.getByRole("complementary", { name: "Sidebar" });
}

test("menu: past chats under New chat, labelled groups, distinct names, unread badge, every page reachable", async ({ page }, info) => {
  const email = await signUpMember(page, "menu");
  const uid = await idOf(email);
  for (const t of ["Wave test one", "Wave test two", "Wave test three"]) {
    await sql(`select horsegpt.notify($1, 'messages', 'test', $2, 'body', '/feed', null, null, null)`, [uid, t]);
  }
  await page.goto("/notifications");
  await expect(page.getByRole("link", { name: /^Unread \(3\)/ })).toBeVisible();
  const m = await menu(page, info);
  // every group starts folded; the toggle opens them all
  await expect(m.locator('[data-nav-group="community"]')).toHaveAttribute("data-open", "false");
  await m.getByRole("button", { name: "Show all places" }).click();
  await expect(m.locator('[data-nav-group="community"]')).toHaveAttribute("data-open", "true");
  // order: New chat, then past chats, then the groups
  const html = await m.innerHTML();
  expect(html.indexOf("New chat")).toBeLessThan(html.indexOf("Your chats"));
  expect(html.indexOf("Your chats")).toBeLessThan(html.indexOf('data-nav-group="today"'));
  for (const g of ["Today", "My horses and barn", "Results and events", "Breeding and market", "Community", "Learn and tools"]) {
    await expect(m.getByRole("heading", { name: g, exact: true })).toBeVisible();
  }
  // unread badge matches the page's "Unread (3)"
  await expect(m.getByTestId("unread-badge")).toHaveText(/^3/);
  // all names are different and none is a duplicate of another
  const names = await m.getByRole("navigation", { name: "Main" }).getByRole("link").allInnerTexts();
  const clean = names.map((n) => n.replace(/\s*\d+\s*unread$/i, "").replace(/^\d+\s*unread$/i, "").trim());
  expect(new Set(clean).size).toBe(clean.length);
  expect(clean).toContain("Find a pro");
  expect(clean).not.toContain("Event auctions"); // folded into Online auctions (/event-auctions redirects to /auctions)
  expect(clean).not.toContain("Vet practice"); // hidden from members who are not vets
  expect(clean.length).toBeGreaterThan(35);
  await shot(page, "menu", info);
});

test("menu names match page titles", async ({ page }, info) => {
  await signUpMember(page, "titles");
  for (const [href, title] of [["/directory", "Find a pro"], ["/sales", "Sale results"], ["/event", "Event visits and live"],
    ["/events", "Events"], ["/sires", "Find a sire"], ["/needs-you", "Invites and requests"], ["/market", "Marketplace"], ["/auctions", "Online auctions"]] as const) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(title));
    const m = await menu(page, info);
    const all = m.getByRole("button", { name: "Show all places" });
    if (await all.isVisible()) await all.click();
    await expect(m.getByRole("navigation", { name: "Main" }).getByRole("link", { name: title, exact: true })).toBeVisible();
    if (isPhone(info)) await page.keyboard.press("Escape");
  }
});

test("switched-off pages hide their buttons and give one way back", async ({ page }, info) => {
  await signUpMember(page, "off");
  const off = async (table: string, run: () => Promise<void>) => {
    await sql(`alter table horsegpt.${table} rename to ${table}_off`);
    try { await run(); } finally { await sql(`alter table horsegpt.${table}_off rename to ${table}`); }
  };
  await off("race_cards", async () => {
    await page.goto("/race-picks");
    await expect(page.getByRole("heading", { level: 2, name: /switched on yet/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Add a race/ })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link", { name: "Back to Events" })).toBeVisible();
  });
  await off("stock_animals", async () => {
    await page.goto("/stock");
    await expect(page.getByRole("heading", { level: 2, name: /switched on yet/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Add an animal/ })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link", { name: "Back to Barn care" })).toBeVisible();
  });
  // Stallions and incentives never send you into each other: the way back is Breeding.
  await page.goto("/stallions");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "See incentive programs" })).toHaveCount(0);
  await page.goto("/incentives");
  await expect(main.getByRole("link", { name: "Find a stallion" })).toHaveCount(0);
});

test("settings save and stay saved; goals open", async ({ page }, info) => {
  await signUpMember(page, "settings");
  await page.goto("/settings");
  await expect(page.getByText("Saving settings isn't switched on yet")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Units" })).toBeVisible();
  await page.getByRole("button", { name: "All metric" }).click();
  await page.getByRole("button", { name: "Save units" }).click();
  await expect(page.getByRole("status").filter({ hasText: /saved/i }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: /kg/i })).toBeChecked();
  await page.goto("/goals");
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  await expect(page.getByText("Goals isn't switched on yet")).toHaveCount(0);
  await shot(page, "settings", info);
});

test("Free members stop at 3 questions a day; admins skip the limit and see the note", async ({ page }, info) => {
  const email = await signUpMember(page, "limit");
  const uid = await idOf(email);
  const c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await c.connect();
  const asMember = async (id: string, q: string) => {
    await c.query("begin");
    await c.query(`set local role authenticated`);
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: id, role: "authenticated" }), id]);
    try { return (await c.query(q)).rows; } finally { await c.query("rollback"); }
  };
  try {
    // 3 questions are allowed, then the plan limit says stop (a member with no plan counts as Free).
    await c.query("begin");
    await c.query(`set local role authenticated`);
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: uid, role: "authenticated" }), uid]);
    const conv = (await c.query(`select horsegpt.chat_new('limit test') as id`)).rows[0].id;
    for (let i = 0; i < 3; i++) await c.query(`select horsegpt.chat_add_message('${conv}', 'user', 'question ${i}')`);
    const quota = (await c.query(`select horsegpt.chat_quota() as q, horsegpt.chat_unlimited() as u`)).rows[0];
    expect(quota).toEqual({ q: "plan", u: false });
    await expect(c.query(`select horsegpt.chat_add_message('${conv}', 'user', 'question 4')`)).rejects.toThrow(/HG_CHAT_LIMIT/);
    await c.query("rollback");
    expect((await asMember(uid, `select horsegpt.chat_quota() as q`))[0].q).toBe("ok");
  } finally { await c.end(); }
  // Admins: no plan limit, and the Plans page says so.
  await page.goto("/plans");
  await expect(page.getByTestId("admin-no-limit")).toHaveCount(0);
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [uid]);
  await page.goto("/plans");
  await expect(page.getByTestId("admin-no-limit")).toContainText("Admin: no limit");
  await shot(page, "plans-admin", info);
  // admin tabs: every tab is fully on screen (the row wraps)
  await page.goto("/admin/audit");
  const w = page.viewportSize()!.width;
  for (const a of await page.getByRole("navigation", { name: "Admin sections" }).getByRole("link").all()) {
    const b = (await a.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(w + 1);
  }
  await shot(page, "admin-tabs", info);
  await sql(`delete from horsegpt.admins where user_id = $1`, [uid]);
});

test("vet page is for vets; sires page waits for a search; /terms works", async ({ page }, info) => {
  await signUpMember(page, "vet");
  await page.goto("/vet");
  await expect(page.getByRole("heading", { name: "This page is for vets" })).toBeVisible();
  await expect(page.getByText("bill the owner")).toHaveCount(0);
  await shot(page, "vet-for-vets", info);
  await page.goto("/sires");
  await expect(page.getByText(/Check the spelling/)).toHaveCount(0);
  await page.getByLabel("Sire name").fill("zzzqqq");
  await page.getByRole("button", { name: "Find sire" }).click();
  await expect(page.getByText(/Check the spelling/)).toBeVisible();
  const res = await page.request.get("/terms", { maxRedirects: 0 });
  expect([301, 307, 308]).toContain(res.status());
  await page.goto("/terms");
  await expect(page).toHaveURL(/\/legal\/terms$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("coaching: find a coach by name, and the video limit says 500 MB", async ({ page, browser }, info) => {
  await signUpMember(page, "rider");
  const other = await browser.newPage();
  await other.setViewportSize(page.viewportSize()!);
  await signUpMember(other, "coach");
  await other.close();
  await page.goto("/coaching");
  await expect(page.getByText(/up to 500 MB/)).toBeVisible();
  await expect(page.getByLabel("Coach's member number")).toHaveCount(0);
  // the picker searches as you type (no Search button since the @handle search change)
  await page.getByLabel("Your coach", { exact: true }).fill("Casey");
  const hit = page.getByRole("list", { name: "Members found" }).getByRole("button").first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page.getByRole("status").filter({ hasText: "Casey" })).toBeVisible();
  await shot(page, "coaching", info);
});
