import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
export async function flag(key: string, on: boolean) {
  if (key === "seller_signup" && on) await answered();
  await sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
}
/** The owner's two answers, and the parts a later file builds, so the switch can go on in a test. */
async function answered() {
  await sql("create or replace function horsegpt.seller_parts_missing() returns text[] language sql immutable set search_path = '' as $$ select '{}'::text[] $$");
  await sql("update horsegpt.system_settings set value = '\"horsegpt\"' where key = 'seller_costs_paid_by' and value = 'null'");
  await sql("update horsegpt.system_settings set value = '\"none\"' where key = 'seller_creator_wait' and value = 'null'");
}
export const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;

export async function other(browser: Browser, tag: string) {
  const use = test.info().project.use;
  const ctx = await browser.newContext({ ...(use as BrowserContextOptions), baseURL: use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  return { ctx, page, id: await userId(await signUpMember(page, tag)) };
}

/** Members can't change their own age group, so the test sets it with that guard off, as the other child tests do. */
export const makeTeen = (id: string) => sql(`set session_replication_role = replica;
  update horsegpt.accounts set age_group = '13_17', is_18_plus = false where user_id = '${id}';
  set session_replication_role = origin;`);
/** Their 18th birthday was yesterday. */
export const makeAdult = (id: string) => sql(`set session_replication_role = replica;
  update horsegpt.accounts set adult_on = current_date - 1 where user_id = '${id}';
  set session_replication_role = origin;`);
export const linkParent = (parent: string, child: string) => sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
  select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, child]);

export const unlinkParent = (parent: string, child: string) => sql(`update horsegpt_lockbox.guardian_links set ended_at = now()
  where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1) and minor_link = (select link_id from horsegpt_lockbox.links where user_id = $2)`, [parent, child]);

/** Every fixed sentence on the page, as the Spanish list looks it up. Names, dates and what a member typed are left out. */
const sentences = (page: Page) => page.locator("main").first().evaluate((root) => {
  const out: string[] = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = (n.nodeValue ?? "").replace(/\s+/g, " ").trim(), el = n.parentElement!;
    if (text.length > 1 && !el.closest("script,style,[data-no-translate]") && el.checkVisibility()) out.push(text);
  }
  return out;
});

/** Checks and photographs a page in English, then in Spanish: no sentence may be missing from the list or left in English. */
export async function bothLanguages(page: Page, name: string, isDate = /^[A-Z][a-z]{2,8},? .*\d{4}$/) {
  const shot = async (lang: string) => {
    await checkA11y(page, `${name} ${lang}`);
    await checkFits(page, `${name} ${lang}`);
    await page.screenshot({ path: test.info().outputPath(`${name}-${lang}.png`), fullPage: true });
  };
  await expect(page.locator("main h1").first()).toBeVisible();
  const english = (await sentences(page)).filter((s) => !isDate.test(s));
  expect(english.filter((s) => !ES[s]), `${name}: no Spanish for`).toEqual([]);
  await shot("en");
  const spanish = { name: "hg_lang", value: "es", url: new URL(page.url()).origin };
  await page.context().addCookies([spanish]);
  await page.reload();
  await expect.poll(async () => (await sentences(page)).filter((s) => ES[s] && ES[s] !== s), { message: `${name}: still in English` }).toEqual([]);
  await shot("es");
  await page.context().clearCookies({ name: "hg_lang" });
  await page.reload();
}

/** A card ticket at a member's event, a paid course by them and a fundraiser of their page. */
export async function sellsTickets(owner: string) {
  const mark = `sample-${Date.now()}`;
  const event = randomUUID();
  // Only an approved producer publishes an event, so the test puts it in with that guard off.
  await sql(`set session_replication_role = replica;
    insert into horsegpt.events (id, name, slug, starts_on, status, owner_id) values ('${event}', 'Sample Card Show', '${mark}', current_date + 3, 'published', '${owner}');
    set session_replication_role = origin;`);
  await sql("insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale) values ($1, 'Day pass', 1500, 'stripe')", [event]);
  const [course] = await sql<{ id: string }>("insert into horsegpt.learn_courses (title, slug, author_id, status) values ('Sample card course', $1, $2, 'published') returning id", [mark, owner]);
  await sql("insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access, price_cents) values ('course', $1, $2, 'paid', 1500)", [course!.id, owner]);
  const [barn] = await sql<{ id: string }>("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Card Barn', $2) returning id", [owner, mark]);
  const [fund] = await sql<{ id: string }>("insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents) values ($1, $2, 'Sample hay fund', 'Hay for the winter.', 100000) returning id", [barn!.id, owner]);
  return { event: `/event/${event}?tab=visit`, course: `/learn/courses/${mark}`, fundraiser: `/community/fundraisers/${fund!.id}` };
}

/** Signs somebody up who is staff. Answers their page and the address of another member's admin page. */
export async function staffPage(browser: Browser, tag: string, about: string) {
  const who = await other(browser, tag);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [who.id]);
  const [{ member_no: no }] = await sql<{ member_no: string }>("select member_no from horsegpt.accounts where user_id = $1", [about]) as [{ member_no: string }];
  return { ...who, at: `/admin/members/${no}` };
}
