import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Faults found on the first signed-in look at the live site, each opened the way it was found (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
/** Every part stands inside the box around it: nothing is cut off and nothing lies over its neighbour. */
const inside = (page: Page, outer: string, inner: string) => page.evaluate(([o, i]) => {
  const box = document.querySelector(o!)!.getBoundingClientRect();
  return [...document.querySelectorAll(i!)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1)).length;
}, [outer, inner]);
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0]!.id;
const horseOf = async (owner: string, name: string, visibility = "members") =>
  (await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, visibility) values ($1, $2, 'mare', $3) returning id`, [owner, name, visibility]))[0]!.id;

test("the vet page sends an owner to the horse's own records, and tells anybody else how to get on the list", async ({ page, browser }) => {
  const me = await idOf(await signUpMember(page, "look-vet"));
  const mine = await horseOf(me, "Sample Vet Horse");
  await page.goto(`/vet/${mine}`);
  await expect(page).toHaveURL(new RegExp(`/care/${mine}\\?tab=vet`));
  await expect(page.getByText("Sample Vet Horse").filter({ visible: true }).first()).toBeVisible();
  const other = await (await browser.newContext(test.info().project.use)).newPage();
  const theirs = await horseOf(await idOf(await signUpMember(other, "look-own")), "Sample Hidden Horse", "private");
  const says = "This horse isn't on your patient list";
  for (const id of [theirs, "00000000-0000-4000-8000-00000000dead"]) { // the same words, so the page doesn't say which horses exist
    await page.goto(`/vet/${id}`);
    await expect(page.getByRole("heading", { name: says })).toBeVisible();
    await expect(page.getByText("Sample Hidden Horse")).toHaveCount(0);
  }
  await fits(page);
  await checkA11y(page, "vet, not a patient");
  await other.context().close();
});

test("a ranch page made in HorseGPT opens from its business address", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "look-ranch"));
  const slug = `sample-ranch-${Math.random().toString(36).slice(2, 8)}`;
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', $1, 'Sample Look Ranch', $2)`, [slug, me]);
  await page.goto(`/businesses/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/profiles/${slug}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Sample Look Ranch" })).toBeVisible();
});

test("a page that isn't there keeps the menu, and nothing lies over anything", async ({ page }) => {
  await signUpMember(page, "look-lost");
  await page.goto("/businesses/no-such-sample-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  // The cookie notice stays, as on every page that isn't there, and sits under the words instead of over them.
  const words = await page.getByRole("heading", { name: "Page not found" }).boundingBox();
  const notice = await page.getByRole("region", { name: "Cookies" }).boundingBox();
  expect(notice!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
  await expect(page.getByText(/Yall/)).toHaveCount(0);
  await fits(page);
  await checkA11y(page, "member page not found");
});

test("a shared results link takes a signed-in member to the whole page", async ({ page, browser }) => {
  await signUpMember(page, "look-share");
  await page.goto("/open/results/event/barrel/962");
  await expect(page).toHaveURL(/\/results\/event\/barrel\/962$/);
  await expect(page.getByRole("heading", { level: 1, name: /SGP Barrel Race/ })).toBeVisible();
  const visitor = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await visitor.goto("/open/results/event/barrel/962"); // the switch for everyone is off
  await expect(visitor).toHaveURL(/\/sign-in\?next=/);
  await expect(visitor.getByText(/Yall/)).toHaveCount(0);
  await visitor.context().close();
});

test("ride progress and the hauling form fit their boxes", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "look-fit"));
  await sql(`insert into horsegpt.training_logs (rider_id, kind, on_date, minutes) values ($1, 'ride', (now() at time zone 'America/Chicago')::date, 45)`, [me]);
  await page.goto("/ride/progress");
  await expect(page.getByText("Best run time", { exact: true })).toBeVisible();
  expect(await inside(page, "#main", "#main p.num")).toBe(0);
  expect(await page.evaluate(() => { const m = document.getElementById("main")!; return m.scrollWidth - m.clientWidth; })).toBeLessThanOrEqual(1);
  await checkA11y(page, "ride progress");
  await page.goto("/travel/haul");
  await expect(page.getByLabel("Leaving on")).toBeVisible();
  const [date, spaces] = await Promise.all(["Leaving on", "Spaces open (optional)"].map((l) => page.getByLabel(l).boundingBox()));
  const apart = date!.x + date!.width <= spaces!.x || date!.y + date!.height <= spaces!.y;
  expect(apart).toBe(true);
  expect(await inside(page, "section[aria-labelledby=post-h]", "section[aria-labelledby=post-h] .input")).toBe(0);
  await checkA11y(page, "hauling board");
});

test("sale results open on the newest sales, before anything is searched", async ({ page }) => {
  await signUpMember(page, "look-sales");
  await page.goto("/sales");
  await expect(page.getByRole("heading", { name: "No sale results yet" })).toHaveCount(0);
  await expect(page.getByText("Latest sale results").first()).toBeAttached();
  await fits(page);
});

test("a horse's people page names the owner on record, as the shares page does", async ({ page }) => {
  const id = await horseOf(await idOf(await signUpMember(page, "look-people")), "Sample People Horse");
  await sql(`delete from horsegpt.animal_ties where animal_id = $1`, [id]); // horses added before owner lines were kept have none
  await page.goto(`/horses/a-${id}/people`);
  await expect(page.getByTestId("on-record")).toContainText("You (owner on record)");
  await expect(page.getByTestId("on-record")).toContainText("100%");
  await expect(page.getByText("Nobody is listed yet")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Change owner shares" })).toBeVisible();
  await fits(page);
  await checkA11y(page, "people, owner on record");
});

test("the laptop menu shows the places, not only past chats", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const me = await idOf(await signUpMember(page, "look-menu"));
  await sql(`with link as (insert into horsegpt_lockbox.links (user_id) values ($1) on conflict (user_id) do update set user_id = excluded.user_id returning link_id)
    insert into horsegpt_lockbox.conversations (link_id, title) select link_id, 'Sample chat ' || n from link, generate_series(1, 6) n`, [me]);
  await page.goto("/today");
  const menu = page.getByRole("complementary");
  await expect(menu.locator("[data-nav-group]")).toHaveCount(7);
  await expect(menu.getByRole("button", { name: "Show all 6 chats" })).toBeVisible();
  const seen = await menu.locator("[data-nav-group] a:visible").evaluateAll((links) => {
    const box = links[0]!.closest("[role=region]")!.getBoundingClientRect();
    return links.filter((l) => l.getBoundingClientRect().bottom <= box.bottom).length;
  });
  expect(seen).toBeGreaterThanOrEqual(5);
});

test("plans says invite earnings are coming soon, and names the program that pays them", async ({ page }) => {
  await signUpMember(page, "look-plans");
  await page.goto("/plans");
  const earn = page.getByRole("region", { name: "Earn from invites" });
  await expect(earn.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(earn.getByRole("link", { name: "Yalls Affiliates" })).toHaveAttribute("href", "/legal/invite-program");
});
