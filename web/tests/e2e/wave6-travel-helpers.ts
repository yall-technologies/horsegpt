import { expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { finishSetup, joinWithCode, setupInvite, sql, uniqueEmail } from "./helpers";

// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
export const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Same rules as helpers.checkA11y, but leaves out the app shell's chat-history list: its scroll box has a
// known shell issue (scrollable-region-focusable, on every signed-in page including /care), reported to job F.
export async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/);
  // Let hover and color transitions settle so contrast is measured on the resting colors.
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude(".overflow-y-auto:has(> nav[aria-label='Your chats'])").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}


const PROOF = process.env.PROOF_DIR ?? "test-results/proof/wave6/travel"; // CI runners have no /home/claude
export async function shot(page: Page, info: TestInfo, name: string) {
  // The app scrolls inside #main, so a full-page picture needs a window as tall as what's in it. Put it back after.
  const size = page.viewportSize();
  const tall = await page.evaluate(() => { const m = document.getElementById("main"); return m ? m.scrollHeight - m.clientHeight : 0; });
  if (size) await page.setViewportSize({ width: size.width, height: size.height + tall });
  await page.screenshot({ path: `${PROOF}/${name}-${info.project.name}.png`, fullPage: true });
  if (size) await page.setViewportSize(size);
}
export async function userId(email: string) {
  const [u] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return u.id;
}
export async function addHorse(email: string, name: string, barnName: string | null = null) {
  const uid = await userId(email);
  const [h] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, barn_name, breed, sex) values ($1, $2, $3, 'Quarter Horse', 'gelding') returning id", [uid, name, barnName]);
  return h.id;
}
export const inDays = (n: number) => chicagoYmd(new Date(Date.now() + n * 86_400_000));
export async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

/** A member whose first name nobody else has, so a search finds only them. */
export async function joinAs(page: Page, first: string) {
  const letters = Array.from({ length: 6 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
  const email = uniqueEmail(first.toLowerCase()), name = `${first}${letters}`;
  await joinWithCode(page, await setupInvite(email), email, name, "Sample");
  await finishSetup(page);
  return { email, first: name };
}
export async function makeAdmin(email: string) {
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [await userId(email)]);
}
