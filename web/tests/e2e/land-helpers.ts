import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// Shared by the land and ranch click tests.
const TZ = "America/Chicago", DAY_MS = 86_400_000, LETTERS = 10, TALLEST = 6000, ROOM = 160;
/** The member's calendar day, some days from today: "2026-01-31". */
export const dayFrom = (n: number) => new Date(Date.now() + n * DAY_MS).toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, LETTERS);
/** A picture of the whole page: the app scrolls inside itself, so the window grows to fit first. */
export async function shot(page: Page, name: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll("main, main *, body")].map((el) => el.scrollHeight)));
  await page.setViewportSize({ width: size.width, height: Math.min(TALLEST, Math.max(size.height, height + ROOM)) });
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  await page.setViewportSize(size);
}
/** The map's street style and photos come from outside; a plain one stands in, so the app's own drawing is what is tested. */
export async function plainMaps(page: Page) {
  await page.route("https://tiles.openfreemap.org/**", (r) => (r.request().url().includes("/styles/")
    ? r.fulfill({ json: { version: 8, sources: {}, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", layers: [{ id: "ground", type: "background", paint: { "background-color": "#e8efe2" } }] } })
    : r.fulfill({ status: 204, body: "" })));
  await page.route("https://basemap.nationalmap.gov/**", (r) => r.fulfill({ status: 204, body: "" }));
}
export const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

export async function landMember(browser: Browser, tag: string) {
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  await plainMaps(page);
  const email = await signUpMember(page, tag);
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return { page, id };
}
/** An account's age can't be edited, so the test writes it past the guard. */
export const makeTeen = (id: string) => sql(`begin; set local session_replication_role = replica; update horsegpt.accounts set is_18_plus = false, age_group = '13_17', adult_on = current_date + 900 where user_id = '${id}'; commit`);
/** The first account becomes the linked parent of the second. */
export const linkParent = (parent: string, teen: string) => sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt where gp.user_id = $1 and gt.user_id = $2`, [parent, teen]);
/** A farm the first member runs, with the second one on its team. */
export async function farmFor(owner: string, helper: string, rights: { edit: boolean; money: boolean }, name = "Sample Creek Farm") {
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, $3) returning id", [owner, `land-${Date.now().toString(36)}-${helper.slice(0, 6)}`, name]);
  await sql(`insert into horsegpt.barn_members (barn_id, user_id, role, can_edit, can_see_money, accepted_at) values ($1, $2, 'staff', $3, $4, now())`, [id, helper, rights.edit, rights.money]);
  return id;
}
/** Opens a folded box by its title, inside `where` when several share one. */
export async function unfold(page: Page, title: string, where = page.locator("main")) {
  const box = where.locator("details").filter({ has: page.locator("summary", { hasText: title }) }).last();
  if ((await box.getAttribute("open")) === null) await box.locator("summary").first().click();
  return box;
}
/** Taps a remove button twice, as it asks. */
export async function removeTwice(page: Page, label: string, sure: string, where = page.locator("main")) {
  await where.getByRole("button", { name: label }).first().click();
  await where.getByRole("button", { name: sure }).first().click();
}
/** The app's own screen is no wider than the phone, inside the part that scrolls too. Rows made to slide sideways, like tabs, are fine. */
export const fits = async (page: Page) => {
  const wide = await page.locator("main").first().evaluate((el) => {
    const over = el.scrollWidth - el.clientWidth, edge = el.getBoundingClientRect().left + el.clientWidth;
    const what = [...el.querySelectorAll("*")].filter((x) => x.getBoundingClientRect().right > edge + 1).slice(-3).map((x) => `${x.tagName} "${(x.textContent ?? "").slice(0, 60)}"`);
    return { over, what };
  });
  expect(wide.over, `how much wider than the screen it is: ${wide.what.join(", ")}`).toBeLessThanOrEqual(1);
};
/** A new key is random, and one with a hyphen can wrap by luck. This puts one with no place to break in the same spot, then checks the width. */
export async function longKeyFits(page: Page, said: Locator) {
  await said.evaluate((el) => { el.lastChild!.textContent = `Copy this key now, it won't show again: ${"W".repeat(50)}`; });
  await fits(page);
}
