// Opens every screen this branch changes on the working test copy, takes its picture and notes what is blank on it.
// CHANGED_SCREENS is worked out from the code (scripts/playbook/changed_screens.py); the gate checks the pictures
// against the proof record (scripts/playbook/saas_screens.py). A screen that won't open turns this job red.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { seedTestMember, SEED_MEMBER } from "../../fixtures/seed";
import { SEED_PARENT } from "../../fixtures/seed-parent";
import { blankParts } from "../../fixtures/screens/blank-words";
import { showWholePage } from "../../fixtures/screens/whole-page";
import { belongs, loadSamples, lookerOf, type Who } from "../../fixtures/screens/samples";
import { sql } from "../helpers";

const SCREENS = JSON.parse(process.env.CHANGED_SCREENS || "[]") as string[];
const OUT = process.env.SCREENS_DIR ?? "/tmp/changed-screens";
const STAFF = { ...SEED_MEMBER, email: "screens.staff@example.test", first: "Morgan", last: "Sample" };
const SETTLE_MS = 8000;
const FIRST_ERROR = 400;
const LOST = "/not-found";
const NOT_THERE = /^(Page not found|This page didn.t load)/;
const samples = loadSamples();
const signedIn: Partial<Record<Who, Awaited<ReturnType<BrowserContext["storageState"]>>>> = {};

async function signIn(page: Page, who: Who) {
  if (who === "visitor") return;
  const kept = signedIn[who];
  if (kept) return page.context().addCookies(kept.cookies);
  const person = { member: SEED_MEMBER, parent: SEED_PARENT, admin: STAFF }[who];
  if (who === "admin") {
    const { userId } = await seedTestMember(STAFF);
    await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [userId]);
  }
  await page.goto("/sign-in?method=email&next=%2Fchat");
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/chat/);
  signedIn[who] = await page.context().storageState();
}

async function addressOf(screen: string): Promise<string> {
  if (screen === LOST) return "/no-such-screen";
  const sample = samples[screen];
  if (sample?.under) return `${await addressOf(sample.under)}${screen.slice(sample.under.length)}`;
  if (!sample?.address) {
    if (screen.includes("[")) throw new Error(`${screen} needs a sample: add a file in web/tests/fixtures/screens`);
    return screen;
  }
  const [me] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const run = (text: string) => sql<Record<string, string>>(text.replaceAll(":member", `'${me.id}'::uuid`));
  for (const row of sample.make ?? []) await run(row);
  const address = Object.values((await run(sample.address))[0] ?? {})[0] ?? "";
  if (!belongs(screen, address)) throw new Error(`the sample for ${screen} gave '${address}', which is another screen`);
  return address;
}

for (const screen of SCREENS) {
  test(`picture of ${screen}`, async ({ page, baseURL }, info) => {
    await signIn(page, lookerOf(screen, samples));
    const address = await addressOf(screen);
    const failed = new Set<string>();
    page.on("response", (r) => {
      const url = new URL(r.url());
      if (r.status() >= FIRST_ERROR && url.origin === new URL(baseURL!).origin) failed.add(`request that failed: ${url.pathname} (${r.status()})`);
    });
    page.on("pageerror", (e) => failed.add(`error on the page: ${e.message.slice(0, 120)}`));
    const answer = await page.goto(address);
    await page.waitForLoadState("networkidle", { timeout: SETTLE_MS }).catch(() => undefined);
    if (screen !== LOST) expect(answer?.status(), `${address} opens`).toBeLessThan(FIRST_ERROR);
    const landed = new URL(page.url()).pathname;
    if (!screen.startsWith("/sign-in")) expect(landed, `${screen} asks for a sign-in`).not.toMatch(/^\/sign-in/);
    await expect(page.getByRole("heading", { name: NOT_THERE }), `${address} shows the screen itself`).toHaveCount(screen === LOST ? 1 : 0);

    const cut = await showWholePage(page);
    const found = [...await blankParts(page), ...failed, ...(cut ? [cut] : [])];
    if (screen !== LOST && !belongs(screen, landed)) found.push(`opens another screen: ${landed}`);
    const name = `${SCREENS.indexOf(screen)}`;
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });
    const scale = await page.evaluate(() => window.devicePixelRatio);
    writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ screen, size: info.project.name, scale, found }));
  });
}
