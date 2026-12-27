import { randomUUID } from "node:crypto";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { loadSamples } from "../fixtures/screens/samples";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Events and Entries: saved searches, the entry cart, waiting lists, corrections, questions, entries made elsewhere,
// the packet, arenas, the staff page and the timed job. The world is the screens' own sample rows with fresh ids, so
// phone and laptop runs never share a show. No card, message or entry reaches anyone real.
const IDS = ["aaaaaaaa", "bbbbbbbb", "cccccccc", "dddddddd", "eeeeeeee", "ffffffff", "99999999"];
const tag = `x${randomUUID().slice(0, 6)}`;
const fresh = new Map(IDS.map((i) => [i, randomUUID().slice(0, 8)]));
const uid = (head: string, n: number) => `${fresh.get(head)}-0000-4000-8000-00000000000${n}`;
const FRIEND = uid("aaaaaaaa", 2);
const show = `${tag}-winter-classic`, listed = `${tag}-listed-rodeo`, copy = `${tag}-listed-rodeo-days`;

async function makeWorld(email: string): Promise<string> {
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  let text = loadSamples()["/events/[slug]"]!.make![0]!.replaceAll(":member", `'${id}'::uuid`);
  for (const [old, now] of fresh) text = text.replaceAll(old, now);
  await sql(text.replaceAll("sample-", `${tag}-`).replaceAll("Sample ", `${tag} `).replaceAll("'sample ", `'${tag} `).replaceAll("sample.", `${tag}.`));
  return id;
}

let page: Page;
let me: string;
test.beforeAll(async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ ...info.project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  page = await ctx.newPage();
  me = await makeWorld(await signUpMember(page, "events-app"));
});
test.afterAll(async () => { await page?.context().close(); });

test("find by sport, save the event, save the search, pause it and delete it", async () => {
  await page.goto(`/events?q=${tag}&sport=Barrel+racing&added=2500`);
  await expect(page.getByRole("heading", { name: "3 events found" })).toBeVisible();
  await page.getByRole("button", { name: `Save: ${tag} Winter Classic` }).first().click();
  await expect(page.getByRole("button", { name: `Saved: ${tag} Winter Classic` }).first()).toBeVisible();
  await page.getByText("Save this search").click();
  await page.getByLabel("Name", { exact: true }).fill(`${tag} barrels`);
  await page.getByRole("button", { name: "Save search" }).click();
  await expect(page.getByText("Search saved.")).toBeVisible();
  await page.goto("/events/alerts");
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: `${tag} barrels` }) });
  await expect(row).toContainText("Barrel racing");
  await expect(row.getByRole("link", { name: /See 3 events/ })).toHaveAttribute("href", /sport=Barrel\+racing/);
  await row.getByRole("button", { name: /^Pause/ }).click();
  await expect(row.getByText("Paused")).toBeVisible();
  await checkA11y(page, "saved searches");
  await row.getByRole("button", { name: /^Delete/ }).click();
  await expect(row).toHaveCount(0);
});

test("the calendar shows the show on its day", async () => {
  const [{ day }] = await sql<{ day: string }>("select starts_on::text as day from horsegpt.events where slug = $1", [show]);
  await page.goto(`/events?q=${tag}&view=month&month=${day.slice(0, 7)}&day=${day}`);
  await expect(page.locator("#day").getByRole("link", { name: `${tag} Winter Classic`, exact: true })).toBeVisible();
  await checkA11y(page, "event calendar");
});

test("the cart: rules must be agreed to, then two entries go in together", async () => {
  await page.goto(`/events/${show}#enter`);
  await page.locator("#en-class").selectOption({ label: "Partner Relay · $40" });
  await page.getByRole("button", { name: "Add another entry" }).click();
  await page.locator("#en-class-1").selectOption({ label: "Open 4D · $50" });
  await page.locator("#en-horse-1").selectOption({ label: "Another horse (type the name)" });
  await page.locator("#en-horse-name-1").fill("CART TWO");
  await expect(page.getByText("Adds $90 to what you owe.")).toBeVisible();
  await expect(page.locator("#en-class option").filter({ hasText: "Youth 2D · $25 · full" })).toBeDisabled();
  await page.getByRole("button", { name: "Send 2 entries" }).click();
  await expect(pageAlert(page).filter({ hasText: "Read the entry rules" })).toBeVisible();
  const mine = () => sql<{ n: string }>("select count(*) n from horsegpt.entries where entrant_id = $1", [me]);
  expect((await mine())[0]!.n).toBe("1");
  await page.getByLabel("I read these and agree").check();
  await page.getByRole("button", { name: "Send 2 entries" }).click();
  await expect(page.getByText("2 entries sent to the show office.")).toBeVisible();
  await expect(page.locator("#enter li").filter({ hasText: "Open 4D · CART TWO" })).toBeVisible();
  expect((await mine())[0]!.n).toBe("3");
  // the entry the office already marked paid isn't asked for again
  await expect(page.getByTestId("left-to-pay")).toHaveText("$90");
  await checkA11y(page, "event page with a cart");
});

test("ask a friend to partner, and hold a place in line for a full class", async () => {
  await page.goto(`/events/${show}#enter`);
  await expect(page.getByText("You're number 1 in line with SAMPLE STREAK.")).toBeVisible();
  await page.getByRole("button", { name: /Leave the list/ }).click();
  await expect(page.getByText(/All 1 spots are taken|The spot is taken/)).toBeVisible();
  await page.getByText(/^Join the waiting list/).click();
  await page.getByRole("button", { name: "Join the list" }).click();
  await expect(page.getByText(/You're number 1 in line/).first()).toBeVisible();
});

test("questions, who's going and rides on the event page", async () => {
  await page.goto(`/events/${show}#questions`);
  await expect(page.locator("#questions").getByText("Yes, gates open at noon on Friday.")).toBeVisible();
  await page.getByLabel("Ask about this event").fill("Are dogs allowed on a leash?");
  await page.getByRole("button", { name: "Post question" }).click();
  await expect(page.locator("#questions").getByText("Are dogs allowed on a leash?").first()).toBeVisible();
  await expect(page.getByRole("list", { name: "People you follow who are going" })).toContainText("Jordan S.");
  await page.getByRole("button", { name: "Keep my name off this list" }).click();
  await expect(page.getByRole("button", { name: "Show my name to people who follow me" })).toBeVisible();
  await page.getByText("Offer or ask for a ride").click();
  await page.getByLabel("From state").selectOption("OK");
  await page.getByRole("button", { name: "Post it" }).click();
  await expect(page.locator("#rides").getByText("From OK")).toBeVisible();
  const [post] = await sql<{ event_id: string }>("select event_id from horsegpt.haul_posts where created_by = $1", [me]);
  expect(post!.event_id).toBe(uid("bbbbbbbb", 1));
});

test("a ride someone else posted has the hauling board's own buttons, and a quote request reaches them", async () => {
  await sql("insert into horsegpt_lockbox.links (user_id) values ($1) on conflict do nothing", [FRIEND]); // signing up makes this row; the sample friend never signed up
  await sql(`insert into horsegpt.haul_posts (created_by, kind, from_city, from_state, to_city, to_state, leave_on, event_id)
    select $1, 'have_room', 'Ada', 'OK', city, state, starts_on, id from horsegpt.events where slug = $2`, [FRIEND, show]);
  await page.goto(`/events/${show}#rides`);
  await page.reload(); // the test before leaves this page open, so the new address alone reads nothing again
  const ride = page.locator("#rides").getByRole("listitem").filter({ hasText: "Jordan S." });
  await ride.getByRole("button", { name: "Ask for a quote" }).click();
  await expect(ride.getByLabel(/^Quote request to Jordan S/)).toHaveValue(new RegExp(`${tag} Winter Classic`));
  await ride.getByRole("button", { name: "Message", exact: true }).click();
  const words = `Room for one bay mare? ${tag}`;
  await ride.getByLabel(/^Message to Jordan S/).fill(words);
  await ride.getByRole("button", { name: "Send" }).click();
  await expect(ride.getByText("Sent to Jordan S.")).toBeVisible();
  const sent = await sql<{ n: string }>("select count(*) as n from horsegpt_lockbox.dm_messages where body = $1", [words]);
  expect(Number(sent[0]!.n)).toBe(1);
});

test("an event from another site says where it's from, takes no entries here, and enough members agreeing fixes it", async () => {
  await page.goto(`/events/${listed}`);
  await expect(page.locator("#facts")).toContainText("Listed by WPRA");
  await expect(page.getByRole("link", { name: /Open the original listing/ })).toHaveAttribute("href", "https://example.org/listing/1");
  await expect(page.locator("#en-class")).toHaveCount(0);
  await checkA11y(page, "listed event");
  await sql("insert into horsegpt.event_edit_votes (edit_id, user_id) values ($1, $2)", [uid("ffffffff", 3), uid("aaaaaaaa", 1)]);
  await page.locator("#fix").getByRole("button", { name: "I agree" }).click();
  await expect.poll(async () => (await sql<{ venue: string }>("select venue from horsegpt.events where slug = $1", [listed]))[0]!.venue).toContain("East Arena");
});

test("my entries: keep one from another site, change it, download them all", async () => {
  await page.goto("/events/mine");
  await expect(page.getByText("Two shows on the same day")).toBeVisible();
  await page.getByText("Add an entry from another site").click();
  await page.locator("#oe-show-new").fill(`${tag} Phone Show`);
  await page.locator("#oe-start-new").fill("2027-06-05");
  await page.locator("#oe-class-new").fill("Open 5D");
  await page.locator("#oe-fee-new").fill("$62.50");
  await page.getByRole("button", { name: "Keep this entry" }).click();
  await expect(page.getByRole("heading", { name: `${tag} Phone Show` })).toBeVisible();
  await checkA11y(page, "my entries");
  const res = await page.request.get("/events/mine/csv");
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(await res.text()).toContain(`${tag} Phone Show,2027-06-05,,Open 5D`);
});

test("the packet holds the draw, the code and the papers; the calendar file downloads", async () => {
  await page.goto(`/events/${show}/packet`);
  await expect(page.getByRole("heading", { name: "Show-day packet" })).toBeVisible();
  await expect(page.locator("main")).toContainText("#3");
  await expect(page.getByRole("heading", { name: "Health papers" })).toBeVisible();
  await checkA11y(page, "show-day packet");
  const res = await page.request.get(`/events/${show}/ics`);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(await res.text()).toContain(`SUMMARY:Entries close: ${tag} Winter Classic`);
});

test("an arena: only someone who has been there can review it", async () => {
  await page.goto(`/events/venues?q=${tag}`);
  await page.getByRole("link", { name: new RegExp(`${tag} Creek Arena`) }).click();
  await expect(page.getByText("Good dirt, tight parking for big rigs.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Post review" })).toHaveCount(0);
  await sql("set session_replication_role = replica; insert into horsegpt.outside_entries (user_id, event_id, event_name, starts_on) " +
    `values ('${me}', '${uid("bbbbbbbb", 1)}', 'Been there', current_date - 1); update horsegpt.events set starts_on = current_date - 2, ends_on = current_date - 1 where slug = '${show}'`);
  await page.reload();
  await page.getByLabel("Overall").selectOption("5");
  await page.getByLabel("What should people know? (optional)").fill("Easy in and out.");
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Easy in and out.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete my review" })).toBeVisible();
  await checkA11y(page, "arena");
});

test("staff put two copies together, and the old link opens the one kept", async () => {
  await page.goto("/admin/events");
  await expect(page.getByRole("heading", { name: "Outside sources" })).toHaveCount(0);
  await sql("insert into horsegpt.admins (user_id) values ($1)", [me]);
  await page.goto("/admin/events");
  await expect(page.getByRole("heading", { name: "Outside sources" })).toBeVisible();
  await page.getByRole("button", { name: "Read sources now" }).click();
  await expect(page.getByText("Reading sources is switched off.")).toBeVisible();
  const pair = page.locator("#copies li").filter({ hasText: `${tag} Listed Rodeo Days` });
  await pair.getByRole("button", { name: /Same: keep the/ }).first().click();
  await expect(pair).toHaveCount(0);
  await checkA11y(page, "staff events");
  const kept = await sql<{ slug: string }>("select slug from horsegpt.events where slug in ($1, $2) and same_as is null", [listed, copy]);
  expect(kept).toHaveLength(1);
  await sql("delete from horsegpt.admins where user_id = $1", [me]);
  await page.goto(`/events/${kept[0]!.slug === listed ? copy : listed}`);
  await expect(page).toHaveURL(new RegExp(`/events/${kept[0]!.slug}$`));
});

test("the timed job answers only to its own secret", async () => {
  expect((await page.request.get("/api/cron/events")).status()).toBe(401);
  expect((await page.request.get("/api/cron/events", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  const [friend] = await sql<{ n: string }>("select count(*) n from horsegpt.event_notices where user_id = $1", [FRIEND]);
  expect(friend!.n).toBe("0");
});

test("Spanish: the new events screens read in Spanish", async ({ baseURL }) => {
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  for (const [path, words] of [["/events", "Más filtros"], ["/events/mine", "Añadir una inscripción de otro sitio"], ["/events/venues", "Cada arena con un evento en HorseGPT"], [`/events/${show}`, "Quién va"]] as const) {
    await page.goto(path);
    await expect(page.getByText(words).first()).toBeVisible();
  }
});
