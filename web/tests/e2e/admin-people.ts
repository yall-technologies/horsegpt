// The people and addresses the Admin click tests share. The pages open under the real admin name, as staff use them,
// so every link on them can be followed. A test file that uses this puts `test.use(ON_ADMIN_SITE)` at the top.
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { ADMIN_HOST } from "../../src/core/hosts";
import { SEED_MEMBER, seedTestMember } from "../fixtures/seed";
import { sql } from "./helpers";

const executablePath = process.env.PW_EXECUTABLE_PATH || process.env.CHROME || undefined;
export const ON_ADMIN_SITE = { launchOptions: { args: [`--host-resolver-rules=MAP ${ADMIN_HOST} 127.0.0.1`], executablePath } };
export const WHY = "Trying it in a click test";

type Person = typeof SEED_MEMBER;
const person = (key: string, first: string, last: string): Person => ({ ...SEED_MEMBER, email: `desk.${key}@example.test`, first, last });
export const OWNER = person("owner", "Olive", "Owner");
export const HELPER = person("helper", "Harper", "Helper");
export const RIDER = person("rider", "Riley", "Rider");
export const FRIEND = person("friend", "Frankie", "Friend");

const ROLE = new Map([[OWNER.email, "owner"], [HELPER.email, "helper"]]);

/** Makes the person when they aren't there yet, gives staff their role again, and says who they are. */
export async function idOf(who: Person): Promise<{ id: string; no: number }> {
  const { userId } = await seedTestMember(who);
  const role = ROLE.get(who.email);
  if (role) await sql("insert into horsegpt.admins (user_id, role) values ($1, $2) on conflict (user_id) do update set role = excluded.role", [userId, role]);
  const [row] = await sql<{ no: string }>("select member_no as no from horsegpt.accounts where user_id = $1", [userId]);
  return { id: userId, no: Number(row.no) };
}

/** Takes the staff roles off again, so later test files see the same staff list as before. */
export const staffGoHome = () => sql(`delete from horsegpt.admins where user_id in (select id from auth.users where email in ($1, $2))`, [OWNER.email, HELPER.email]);

/** A separate browser window with this person signed in on the member site. */
export async function openAs(browser: Browser, who: Person, path = "/support"): Promise<Page> {
  await idOf(who);
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/sign-in?next=${encodeURIComponent(path)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
  return page;
}

const site = (page: Page) => { const u = new URL(page.url()); u.hostname = ADMIN_HOST; return u; };

/** A separate window with a staff person signed in on the admin site. */
export async function openAdminAs(browser: Browser, who: Person, path: string): Promise<Page> {
  const page = await openAs(browser, who);
  const to = site(page);
  const signedIn = await page.context().cookies(page.url());
  await page.context().addCookies(signedIn.map(({ name, value }) => ({ name, value, url: to.origin })));
  await page.goto(new URL(path, to).href);
  return page;
}
export const goAdmin = (page: Page, path: string) => page.goto(new URL(path, site(page)).href);

/** Fills the reason and presses a button. A button that asks twice is pressed twice. */
export async function decide(form: Locator, button: string, again?: string, why = WHY) {
  await form.getByRole("textbox", { name: /^(Reason|Your reason|Why|Your answer|Staff note|What did they)/ }).fill(why);
  await form.getByRole("button", { name: button, exact: true }).click();
  if (again) await form.getByRole("button", { name: again, exact: true }).click();
}
/** The form that holds this button. The words on a button that asks twice change after the first press: name both. */
export function formWith(scope: Page | Locator, ...buttons: string[]) {
  const page = "context" in scope ? scope : scope.page();
  return scope.locator("form").filter({ has: page.locator("button", { hasText: new RegExp(`^(${buttons.join("|")})$`) }) });
}

/** Runs one of the scheduler's own jobs in the database, as the scheduler does. */
export const runJob = (name: "svc_watch" | "svc_rule_plans_run") => sql(`begin; set local role service_role;
  select set_config('request.jwt.claims', '{"role":"service_role"}', true); select horsegpt.${name}(); commit;`);

/** Nothing sticks out sideways on this screen size. */
export async function fits(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(0);
}
