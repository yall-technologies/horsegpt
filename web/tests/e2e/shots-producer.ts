import { existsSync } from "node:fs";
// Screenshots for the wave 3 checklist (not a test): BASE_URL=... npx tsx tests/e2e/shots-producer.ts
import { chromium, devices } from "@playwright/test";
import { setupInvite, uniqueEmail, uniqueUsername, PASSWORD, sql } from "./helpers";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = existsSync("/mnt/project-files/wave3/shots") ? "/mnt/project-files/wave3/shots/producer/" : "test-results/shots/producer/"; // CI has no project folder

async function main() {
  const email = uniqueEmail("shots-producer");
  const code = await setupInvite(email);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto(`/join/${code}?method=email`);
  await page.getByLabel("First name").fill("Dana");
  await page.getByLabel("Last name").fill("Producer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Username").fill(uniqueUsername("prod"));
  await page.getByLabel("18 or older").check();
  await page.getByLabel("Create password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/setup(\/claim)?$/);
  if (new URL(page.url()).pathname === "/setup/claim") await page.getByRole("link", { name: "Back to setup" }).click();
  await page.waitForURL(/\/setup$/);
  await page.getByRole("button", { name: "Save profile and finish" }).click();
  await page.waitForURL(/\/(chat|setup\/claim)$/);
  if (new URL(page.url()).pathname === "/setup/claim") await page.goto("/chat");
  await page.waitForURL(/\/chat/);
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Cross Timbers Barrel Series', 'approved')`, [u.id]);
  const [ev] = await sql<{ id: string }>(`insert into horsegpt.events (owner_id, name, slug, kind, disciplines, starts_on, venue, city, state, timezone, status, added_money_cents, about)
    values ($1, 'Cross Timbers 4D Winter Jackpot', $2, 'jackpot', '{Barrel racing}', '2027-01-16', 'Lone Star Arena', 'Stephenville', 'TX', 'America/Chicago', 'draft', 50000, 'Monthly 4D jackpot. Exhibitions 8 AM.') returning id`, [u.id, `shots-${Date.now()}`]);
  const [cls] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline, kind, division_count, entry_fee_cents, office_fee_cents, added_money_cents, payback_pct, places_paid, starts_at, show_on_horsegpt)
    values ($1, 'Open 4D', 'Barrel racing', '4d', 4, 5000, 1000, 50000, 100, 4, '2027-01-16T15:00:00Z', true) returning id`, [ev.id]);
  await sql(`insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night) values ($1, 'stall', 'Stall, per night', 3500, true)`, [ev.id]);
  const riders = ["Kim Avery", "Jo Banks", "Lee Carter", "Sam Diaz", "Ty Evans", "Ana Ford", "Bo Grant", "Cy Hale"];
  const horses = ["Sample Fly Dash", "Sample Jet Moon", "Sample River Moon", "Sample Quick Lady", "Sample Dash Bugs", "Sample High Echo Kid", "Sample Red Bullet", "Sample Lone Arrow"];
  const rows = riders.map((r, i) => `('${ev.id}', '${cls.id}', '${u.id}', '${r}', '${horses[i]}', 'entered', '${201 + i}')`).join(",");
  await sql(`begin; select set_config('request.jwt.claims', '{"sub":"${u.id}","role":"authenticated"}', true);
    update horsegpt.events set status = 'published' where id = '${ev.id}';
    insert into horsegpt.entries (event_id, class_id, entrant_id, rider_name, horse_name, status, back_number) values ${rows};
    select horsegpt.producer_draw_class('${cls.id}', 3, 90, 5, 10);
    select horsegpt.office_save_run(e.id, 15.1 + e.draw_position * 0.23, null, case when e.draw_position = 6 then 'NT' end, null, null, gen_random_uuid(), 'shots')
      from horsegpt.entries e where e.class_id = '${cls.id}' and e.draw_position <= 6;
    select horsegpt.event_set_arena_status('${ev.id}', 'running_late', 'About 15 minutes behind', null);
    insert into horsegpt.office_ledger (event_id, kind, amount_cents, payer_name, note) values ('${ev.id}', 'cash_in', 15000, 'Kim Avery', 'Entry + stall'), ('${ev.id}', 'expense', -4000, null, 'Tractor fuel');
    commit;`);
  const cookies = await ctx.cookies();
  const shots: [string, string][] = [
    ["hub", "/producer"], ["new-event", "/producer/events/new"], ["details", `/producer/events/${ev.id}?tab=details`], ["classes", `/producer/events/${ev.id}?tab=classes`],
    ["entries", `/producer/events/${ev.id}?tab=entries`], ["draw", `/producer/events/${ev.id}?tab=draw`], ["scoring", `/producer/events/${ev.id}?tab=scoring`],
    ["scorer", `/producer/events/${ev.id}/score/${cls.id}`], ["money", `/producer/events/${ev.id}?tab=money`], ["staff", `/producer/events/${ev.id}?tab=staff`],
    ["report", `/producer/events/${ev.id}?tab=report`], ["checkin", `/producer/events/${ev.id}/checkin`], ["print-draw", `/print/draw/${cls.id}`],
    ["payout-calculator", "/tools/payout?entries=120&fee=50&office=10&added=1000&payback=100&divisions=4&places=4"],
  ];
  for (const [size, opts] of [["phone", { ...devices["Pixel 7"], deviceScaleFactor: 2 }], ["laptop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]] as const) {
    const c = await browser.newContext({ ...opts, baseURL: BASE });
    await c.addCookies(cookies);
    const p = await c.newPage();
    for (const [name, url] of shots) {
      await p.goto(url);
      await p.waitForLoadState("networkidle");
      await p.screenshot({ path: `${OUT}${name}-${size}.png`, fullPage: size === "phone" ? false : true });
    }
    await c.close();
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
