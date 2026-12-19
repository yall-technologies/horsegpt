import { test, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { signUpMember, sql, REAL, realHorses, signInReal } from "./helpers";

// Shared sign-in for the wave 2c click-throughs (w2c.spec.ts and w2c-alerts.spec.ts).
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
export const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
// RECORD_DIR=/path saves one laptop video per flow.
export const MOCK = process.env.E2E_MOCK_SUPABASE;
export const MOCK_HORSE: Record<string, string> = { "Sample Pepper": "11111111-1111-4111-8111-000000000003", "Sample Tuff": "11111111-1111-4111-8111-000000000004" };

export type Opts = { horses?: string[]; admin?: boolean; state?: string };
export async function member(page: Page, tag: string, o: Opts = {}) {
  const ids: Record<string, string> = {};
  if (MOCK) {
    await fetch(`${MOCK}/__w2c?mode=empty&admin=${o.admin ? 1 : 0}`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
    for (const h of o.horses ?? []) ids[h] = MOCK_HORSE[h];
    return ids;
  }
  if (REAL) {
    if (o.admin || o.state) throw new Error("needs direct database access: w2c-alerts.spec.ts runs only against the local test database");
    await signInReal(page, test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000");
    const real = realHorses();
    for (const h of o.horses ?? []) ids[h] = real[h];
    return ids;
  }
  const email = await signUpMember(page, tag);
  for (const name of o.horses ?? []) {
    const [r] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'mare' from auth.users where email = $1 returning id`, [email, name]);
    ids[name] = r.id;
  }
  if (o.admin) await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1`, [email]);
  if (o.state) await sql(`update horsegpt.accounts set residence_state = $2 where user_id = (select id from auth.users where email = $1)`, [email, o.state]);
  return ids;
}

/** RECORD_DIR=/path saves one laptop video per flow. Call once at the top of a spec file. */
export function recordFlows(): void {
  test.afterEach(async ({ page }, info: TestInfo) => {
    const dir = process.env.RECORD_DIR;
    if (!dir || info.project.name !== "laptop") return;
    const v = page.video();
    if (!v) return;
    mkdirSync(dir, { recursive: true });
    await page.close();
    await v.saveAs(`${dir}/w2c-${info.title.split(":")[0].trim()}.webm`);
  });
  if (process.env.RECORD_DIR) test.use({ video: { mode: "on", size: { width: 1366, height: 900 } } });
}
