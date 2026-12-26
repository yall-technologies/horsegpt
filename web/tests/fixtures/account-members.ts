import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PASSWORD, setupInvite, sql, uniqueEmail } from "../e2e/helpers";
import { SEED_MEMBER } from "./seed";

export type TestMember = { id: string; email: string; handle: string; first: string; last: string };
const TEEN_AGE = 15;

/** Letters no other member has, so a list left over from another run never holds the same name twice. */
const onlyThem = (id: string) => id.slice(0, 8).replace(/\d/g, (d) => "ghijklmnop"[Number(d)]!);

/** A member straight in the test database, with the seed member's password. */
export async function makeMember(tag: string, { teen = false, admin = false } = {}): Promise<TestMember> {
  const [email, id, first] = [uniqueEmail(tag), randomUUID(), "Riley"];
  const last = `Sample${tag}${onlyThem(id)}`;
  const birth = teen ? { is_18_plus: false, birth_date: new Date(Date.now() - (TEEN_AGE * 366) * 86_400_000).toISOString().slice(0, 10) } : { is_18_plus: true };
  await sql(`insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
             select $1, $2, u.encrypted_password, now(), $3 from auth.users u where u.email = $4`,
    [id, email, { invite_code: await setupInvite(email), first_name: first, last_name: last, residence_state: "UT", ...birth }, SEED_MEMBER.email]);
  const [row] = await sql<{ handle: string }>(`update horsegpt.accounts set setup_done_at = now() where user_id = $1 returning public_handle as handle`, [id]);
  if (admin) await sql(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return { id, email, handle: row.handle, first, last };
}

/** Signs a member in on a device of their own. */
export async function onDevice(browser: Browser, who: TestMember, path: string, options: Parameters<Browser["newContext"]>[0] = {}): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto(`/sign-in?next=${encodeURIComponent(path)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => u.pathname === path);
  return page;
}

/** Taps a button that asks twice. The first tap does nothing until the page's scripts are in, so it is tried again. */
export async function tapTwice(where: Locator, first: RegExp, second: RegExp) {
  await expect(async () => {
    await where.getByRole("button", { name: first }).click({ timeout: 1000 });
    await expect(where.getByRole("button", { name: second })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await where.getByRole("button", { name: second }).click();
}
