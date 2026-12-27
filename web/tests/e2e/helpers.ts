import { expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import pg from "pg";
import { randomUUID } from "node:crypto";

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try { return (await c.query(text, params)).rows as T[]; } finally { await c.end(); }
}

// A setup invite (as an admin would make at launch), straight in the test database.
export async function setupInvite(email: string): Promise<string> {
  // Every browser here shares one address, and the join pages allow only a few tries per address per 10 minutes
  // (migration 20261216220000). Clear the counters so the many sign-ups in one run don't trip a real limit.
  await sql(`delete from horsegpt_lockbox.rate_hits`);
  const [row] = await sql<{ id: string; code: string }>(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning id, code`, [email]);
  await sql(`insert into horsegpt_lockbox.invite_contacts (invite_id, email) values ($1, lower($2))`, [row.id, email]);
  return row.code;
}

export const uniqueEmail = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@example.test`;
export const uniqueUsername = (tag = "u") =>
  `${tag.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 8) || "u"}_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
export const PASSWORD = "test-password-1234";

async function leaveClaim(page: Page, next: "/setup" | "/chat") {
  if (new URL(page.url()).pathname !== "/setup/claim") return;
  if (next === "/setup") {
    await page.getByRole("link", { name: "Back to setup" }).click();
    return;
  }
  await page.goto("/chat");
}

export async function joinWithCode(page: Page, code: string, email: string, first = "Casey", last = "Rider") {
  // Phone sign-in is on by default, so email join tests ask for the email form.
  await page.goto(`/join/${code}?method=email`);
  await expect(page.getByRole("heading", { name: "You’ve been invited to HorseGPT" })).toBeVisible();
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill(last);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Username").fill(uniqueUsername("rider"));
  await page.getByLabel("18 or older").check();
  await page.getByLabel("Create password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/setup(\/claim)?$/);
  await leaveClaim(page, "/setup");
  await expect(page).toHaveURL(/\/setup$/);
}

export async function finishSetup(page: Page) {
  await page.getByRole("button", { name: "Save profile and finish" }).click();
  await expect(page).toHaveURL(/\/(chat|setup\/claim)$/);
  await leaveClaim(page, "/chat");
  await expect(page).toHaveURL(/\/chat/);
}

export async function signUpMember(page: Page, tag = "member") {
  const email = uniqueEmail(tag);
  await joinWithCode(page, await setupInvite(email), email);
  await finishSetup(page);
  return email;
}

// Go to one of the main places the way a person would: the sidebar or tab bar, or (on a phone, where the chat
// screen has no tab bar) the menu button first.
export async function openPlace(page: Page, name: string) {
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name, exact: true });
  // Sidebar groups fold up; open them all so the place is reachable wherever it lives.
  const showAll = async (scope: Page | Locator) => {
    const b = scope.getByRole("button", { name: "Show all places" });
    if (await b.first().isVisible()) await b.first().click();
  };
  if (!(await link.first().isVisible())) {
    const sideAll = page.locator("aside").getByRole("button", { name: "Show all places" });
    if (await sideAll.first().isVisible()) await sideAll.first().click();
  }
  if (!(await link.first().isVisible())) {
    await page.getByRole("button", { name: "Open menu" }).click();
    const dlg = page.getByRole("dialog", { name: "Menu" });
    await showAll(dlg);
    await dlg.getByRole("link", { name, exact: true }).click();
  } else {
    await link.first().click();
  }
  await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}`));
}

// The page's own error or status alert. Next.js keeps an empty role="alert" route announcer on every page,
// so a bare getByRole("alert") matches two elements.
export const pageAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

// Automatic accessibility check (WCAG 2.2 AA rules). Fails on serious or critical problems.
export async function checkA11y(page: Page, label: string) {
  // Next.js streams the page title in after the first paint; check the finished page.
  await expect(page).toHaveTitle(/\S/, { timeout: 10_000 });
  // A button that appears under the pointer fades into its hover colours; checked mid-fade, the text reads as low
  // contrast. Let running transitions finish so the check sees the colours people see.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => undefined))));
  // The inside of a YouTube/Vimeo player is their markup, not ours (CI loads it; it reports aria-allowed-attr there).
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude('iframe[src*="youtube"]').exclude('iframe[src*="vimeo"]').analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

// Real-data runs on a deployed preview with an existing test account (no local database):
//   REAL_EMAIL, REAL_PASSWORD (from the MacBook's local file, never printed), REAL_SHARE (Vercel share token),
//   REAL_HORSES = JSON {"Sample Pepper": "<uuid>", ...} for sample horses already on that account.
// Tests that need direct database access (admins, seeded rows) skip themselves in this mode.
export const REAL = process.env.REAL_EMAIL ?? "";
export const realHorses = (): Record<string, string> => JSON.parse(process.env.REAL_HORSES ?? "{}");
export async function signInReal(page: Page, base: string) {
  if (process.env.REAL_SHARE) await page.goto(`${base}/?_vercel_share=${process.env.REAL_SHARE}`);
  await page.context().addCookies([{ name: "tz", value: "America/Chicago", url: base }]);
  await page.goto(`${base}/sign-in?method=email`);
  await page.fill("#email", REAL);
  await page.fill("#password", process.env.REAL_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/, { timeout: 20_000 });
}

/** Nothing may run off the side of the screen. The app scrolls inside its own frame, so the frame is measured too. */
export async function checkFits(page: Page, label: string) {
  const over = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll("body *")]
    .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientWidth > window.innerWidth / 2 || e === document.documentElement)
    .filter((e) => /^(HTML|MAIN|DIV|SECTION)$/.test(e.tagName) && e.querySelector("h1"))
    .map((e) => e.scrollWidth - e.clientWidth).filter((n) => n > 1));
  expect(over, `${label}: pixels past the side of the screen`).toEqual([]);
}
