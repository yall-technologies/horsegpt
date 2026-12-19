import { test, type Page } from "@playwright/test";
import { signUpMember, sql, REAL, signInReal } from "./helpers";
import { seedCedarDraw } from "./w2b-seed";

// Shared sign-in for the barn-care click-throughs (w2b.spec.ts and w2b-db.spec.ts).
// CI: a new member on the local Supabase with a farm page and a horse. Dev: the stand-in at MOCK_SUPABASE (sample barn "Cedar Draw").
export const MOCK = process.env.MOCK_SUPABASE;
export const HORSE = MOCK ? "Pepper" : "Sample Pony";
export const baseOf = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";

export async function member(page: Page, tag: string): Promise<string> {
  if (MOCK) {
    await fetch(`${MOCK}/__care?mode=normal`);
    await fetch(`${MOCK}/__riding?empty=0`);
    await fetch(`${MOCK}/__weather?mode=normal`);
    await fetch(`${MOCK}/__w2b?missing=0`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
    return HORSE;
  }
  if (REAL) { await signInReal(page, baseOf()); return HORSE; }
  const email = await signUpMember(page, tag);
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) select 'farm', $2, 'Sample Farm', id from auth.users where email = $1`, [email, `sample-farm-${tag}-${Date.now()}`]);
  await sql(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'gelding' from auth.users where email = $1`, [email, HORSE]);
  return HORSE;
}
/** Like member(), but the barn also has the sample "Cedar Draw" plans, ticks, stock, chores and shifts (a second member "Sample H." is on the team). */
export async function deepMember(page: Page, tag: string): Promise<string> {
  return MOCK ? member(page, tag) : seedCedarDraw(page, tag);
}
export const uniq = (s: string) => `${s} ${Math.random().toString(36).slice(2, 6)}`;
