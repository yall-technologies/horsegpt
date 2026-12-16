import { expect, type Page } from "@playwright/test";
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
  const [row] = await sql<{ id: string; code: string }>(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning id, code`, [email]);
  await sql(`insert into horsegpt_lockbox.invite_contacts (invite_id, email) values ($1, lower($2))`, [row.id, email]);
  return row.code;
}

export const uniqueEmail = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@example.test`;
export const PASSWORD = "test-password-1234";

export async function joinWithCode(page: Page, code: string, email: string, first = "Casey", last = "Rider") {
  await page.goto(`/join/${code}`);
  await expect(page.getByRole("heading", { name: "You’ve been invited to HorseGPT" })).toBeVisible();
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill(last);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("18 or older").check();
  await page.getByLabel("Create password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/setup$/);
}

export async function signUpMember(page: Page, tag = "member") {
  const email = uniqueEmail(tag);
  await joinWithCode(page, await setupInvite(email), email);
  await page.getByRole("button", { name: "Save profile and finish" }).click();
  await expect(page).toHaveURL(/\/chat/);
  return email;
}

// Automatic accessibility check (WCAG 2.2 AA rules). Fails on serious or critical problems.
export async function checkA11y(page: Page, label: string) {
  // Let a page that is mid-navigation finish putting its title in (still fails if it never has one).
  await expect(page).toHaveTitle(/\S/, { timeout: 10_000 });
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}
