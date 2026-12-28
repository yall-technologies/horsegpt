import { expect, test, type Browser, type BrowserContext, type Page, type Route } from "@playwright/test";
import { rpc, shop } from "./business-seed";
import { sql } from "./helpers";
import { another } from "./social-seed";

// Visit sheets that wait on the phone: whose they are, what an open sheet shows, and what happens to one the server turns down.
test.setTimeout(120_000);

/** A vet with one horse and one finished visit that says "First words". */
async function visitOf(page: Page, tag: string) {
  const me = await shop(page, tag);
  await rpc(me.id, `horsegpt.pro_desk_save('${me.pageId}', 'vet', null, null)`);
  const horse = await rpc(me.id, `horsegpt.pro_horse_save('${me.pageId}', null, '{"name":"Sample Dot"}')`);
  const visit = await rpc(me.id, `horsegpt.pro_visit_save('${me.pageId}', null, '{"horse_id":"${horse}","found":"First words"}', true)`);
  return {
    me, horse, visit, url: `/pro/visit?page=${me.pageId}&visit=${visit}`, day: `/pro?page=${me.pageId}`,
    saved: async () => (await sql<{ found: string }>("select found from horsegpt.pro_visits where id = $1", [visit]))[0]?.found,
  };
}
const words = (page: Page) => page.locator('textarea[name="found"]');
/** How many things this browser keeps for one member. */
const kept = (page: Page, member: string) => page.evaluate((who) => (JSON.parse(localStorage.getItem(`horsegpt:pro-waiting:${who}`) ?? "[]") as unknown[]).length, member);
/** Sends fail, pages still open: a barn with a weak signal. */
async function noSends(page: Page): Promise<() => Promise<void>> {
  const stop = (r: Route) => (r.request().method() === "POST" ? r.abort() : r.continue());
  await page.route("**/*", stop);
  return () => page.unroute("**/*", stop);
}
async function change(page: Page, url: string, to: string) {
  await page.goto(url);
  await expect(words(page)).toHaveValue("First words");
  // Typing in the moment the screen comes alive can land beside the old words, so type again until the box says just this.
  await expect(async () => { await words(page).fill(to); await expect(words(page)).toHaveValue(to, { timeout: 500 }); }).toPass();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Saved on this phone/).first()).toBeVisible();
}
/** Signs this browser in as somebody else, and gives back the way to return. */
async function swapLogin(context: BrowserContext, browser: Browser, name: string) {
  const mine = await context.cookies(), b = await another(browser, name), theirs = await b.page.context().cookies();
  const become = async (jar: typeof mine) => { await context.clearCookies(); await context.addCookies(jar); };
  return { id: b.id, there: () => become(theirs), back: () => become(mine), close: b.close };
}

test("a visit waiting on the phone is sent only by the member who wrote it", async ({ page, browser, context }) => {
  const x = await visitOf(page, "waitmine"), other = await swapLogin(context, browser, "waitother");
  const letSend = await noSends(page);
  await change(page, x.url, "Written with no signal");
  await other.there();
  await letSend();
  // The first member's tab is still open when the signal comes back under somebody else's login.
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText(/sends when the person who wrote it signs in|Not saved/).first()).toBeVisible();
  expect(await kept(page, x.me.id)).toBe(1);
  await expect(page.getByText(/Not saved/)).toHaveCount(0);
  expect(await x.saved()).toBe("First words");
  await other.back();
  await page.goto(x.url);
  await expect.poll(x.saved, { timeout: 20_000 }).toBe("Written with no signal");
  await expect.poll(() => kept(page, x.me.id)).toBe(0);
  await expect(words(page)).toHaveValue("Written with no signal");
  await other.close();
});

test("a sheet opened again shows the words still waiting, and the next save keeps them", async ({ page }) => {
  const x = await visitOf(page, "waitopen"), letSend = await noSends(page);
  await change(page, x.url, "Second words");
  await page.goto(x.url);
  await expect(words(page)).toHaveValue("Second words");
  expect(await x.saved()).toBe("First words");
  await letSend();
  await page.goto(x.url);
  await expect.poll(x.saved, { timeout: 20_000 }).toBe("Second words");
  await expect(words(page)).toHaveValue("Second words");
  await page.getByLabel("Price in dollars").fill("50");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Visit saved.").first()).toBeVisible();
  const [v] = await sql<{ found: string; charge_cents: string }>("select found, charge_cents::text from horsegpt.pro_visits where id = $1", [x.visit]);
  expect(v).toEqual({ found: "Second words", charge_cents: "5000" });
});

test("a visit the server turns down stays on the phone with its words until it is cleared", async ({ page }) => {
  const x = await visitOf(page, "waitno"), letSend = await noSends(page);
  await change(page, x.url, "Words to keep");
  await sql("delete from horsegpt.pro_visits where id = $1", [x.visit]);
  await sql("delete from horsegpt.pro_horses where id = $1", [x.horse]);
  await letSend();
  const box = page.getByRole("alert").filter({ hasText: "Not saved: Visit for Sample Dot" });
  await page.goto(x.day);
  await expect(box).toContainText("Words to keep");
  await page.reload();
  await expect(box).toContainText("Words to keep");
  await box.getByRole("button", { name: "OK, clear this" }).click();
  await expect(box).toHaveCount(0);
  expect(await kept(page, x.me.id)).toBe(0);
});
