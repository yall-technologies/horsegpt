import { expect, test, type Page } from "@playwright/test";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Faults found on the second signed-in look at the live site, each opened the way it was found (made-up names).
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0]!.id;
const member = async (page: Page, tag: string) => idOf(await signUpMember(page, tag));
const WEEKS_AWAY = 30;
/** Written as the show office would have left it, past the guards that ask who is signed in. Only fixed words and ids go in. */
const seed = (text: string) => sql(`set session_replication_role = replica; ${text}; set session_replication_role = origin;`);
const eventOf = async (owner: string | null, name: string, inDays: number, status = "live") => {
  const slug = `${name.toLowerCase().replace(/\W+/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
  const id = randomUUID();
  await seed(`insert into horsegpt.events (id, owner_id, name, slug, starts_on, status, timezone) values ('${id}', ${owner ? `'${owner}'` : "null"}, '${name}', '${slug}', (now() at time zone 'America/Denver')::date + ${inDays}, '${status}', 'America/Denver')`);
  return { id, slug };
};
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("a venue map added on the event's own page shows on every page of that event", async ({ page }) => {
  const e = await eventOf(await member(page, "look2-map"), "Sample Map Show", WEEKS_AWAY, "published");
  await page.goto(`/events/${e.slug}`);
  await expect(page.getByText("No venue map posted.")).toBeVisible();
  await page.goto(`/event/${e.id}/manage?tab=map`);
  await page.getByLabel("Map picture").setInputFiles({ name: "map.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Upload picture" }).click();
  await expect(page.getByRole("heading", { name: "Change the map picture" })).toBeVisible();
  await page.goto(`/events/${e.slug}`);
  await expect(page.getByAltText("Venue map for Sample Map Show")).toBeVisible();
  await expect(page.getByText("No venue map posted.")).toHaveCount(0);
  await page.goto(`/producer/events/${e.id}?tab=details`);
  await expect(page.getByText("A map is on file. Pick a new one to replace it.")).toBeVisible();
});

test("the gate counts and lists the same runs, and names each horse without papers once", async ({ page }) => {
  const me = await member(page, "look2-gate");
  const e = await eventOf(me, "Sample Gate Show", 0);
  const [c] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline) values ($1, 'Sample Open', 'Barrel racing') returning id`, [e.id]);
  const run = (horse: string, status: string, at: string) =>
    seed(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status, checked_in_at) values ('${e.id}', '${c!.id}', '${me}', '${horse}', 'Sample Rider', '${status}', ${at})`);
  await run("Sample Dusty Echo", "checked_in", "now()");
  await run("Sample Dusty Echo", "entered", "now()"); // the office moved this one back; its old time stays on the row
  await run("Sample Blue Fern", "entered", "null");
  await page.goto(`/producer/events/${e.id}/checkin`);
  await expect(page.getByText("1 of 3 runs checked in.")).toBeVisible();
  const list = page.getByRole("heading", { name: "Just checked in" }).locator("..");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByTestId("gate-papers")).toContainText("2 entered horses have no current");
  await page.getByText("Which horses").click();
  await expect(page.locator("details[open]").getByRole("listitem")).toHaveText(["Sample Blue Fern · Sample Rider", "Sample Dusty Echo · Sample Rider"]);
  await checkA11y(page, "gate check-in");
});

test("an event opened early says it is coming up, and only runs on its day", async ({ page }) => {
  const me = await member(page, "look2-early");
  for (const [days, says] of [[WEEKS_AWAY, "Coming up"], [0, "Live now"], [-WEEKS_AWAY, "Finished"]] as const) {
    await page.goto(`/event/${(await eventOf(me, "Sample Early Show", days)).id}`);
    await expect(page.getByRole("main").getByText(says, { exact: true })).toBeVisible();
    await expect(page.getByText("Running now")).toHaveCount(0);
  }
});

test("the producer page has no season table over an empty list, and shows it once an event is mine", async ({ page }) => {
  const me = await member(page, "look2-producer");
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [me]); // staff may run every event, so every member's shows came back
  await eventOf(null, "Sample Other Show", 0);
  await page.goto("/producer");
  await expect(page.getByRole("heading", { name: "No events yet" })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "No claimed events yet" })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await eventOf(me, "Sample Season Show", 0);
  await page.goto("/producer");
  await expect(page.getByRole("table").getByText("Sample Season Show")).toBeVisible();
  await expect(page.getByRole("table").getByText("Sample Other Show")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No events yet" })).toHaveCount(0);
  await sql(`delete from horsegpt.admins where user_id = $1`, [me]);
});

test("Ask AI stands in the top bar at every size, so it never lies over the page", async ({ page }) => {
  await member(page, "look2-ask");
  for (const path of ["/calendar", "/money/bills", "/producer"]) {
    await page.goto(path);
    const ask = page.getByTestId("page-helper-open");
    const [button, main] = [await ask.boundingBox(), await page.getByRole("main").boundingBox()];
    expect(button!.y + button!.height, path).toBeLessThanOrEqual(main!.y + 1);
    await ask.click();
    const panel = page.getByTestId("page-helper");
    await expect(panel).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByText(/4242|Stripe/)).toHaveCount(0);
});

test("a followers list says when somebody isn't on it, and only then", async ({ page }) => {
  await member(page, "look2-count");
  const [other, grown, young] = await Promise.all(["other", "grown", "young"].map(async (tag) => {
    const ctx = await page.context().browser()!.newContext({ storageState: { cookies: [], origins: [] } });
    const id = await member(await ctx.newPage(), `look2-${tag}`);
    await ctx.close();
    return id;
  }));
  const follow = (who: string) => sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [who, other]);
  const { handle } = (await sql<{ handle: string }>(`select public_handle as handle from horsegpt.accounts where user_id = $1`, [other]))[0]!;
  const note = page.getByText("Private follows and young riders you aren't connected to aren't listed.");
  const listed = page.getByRole("list", { name: "Followers" }).getByRole("listitem");
  await follow(grown!);
  await page.goto(`/members/${handle}/followers`);
  await expect(listed).toHaveCount(1);
  await expect(note).toHaveCount(0);
  await seed(`update horsegpt.accounts set adult_on = current_date + 900 where user_id = '${young}'`);
  await follow(young!);
  await page.goto(`/members/${handle}`);
  await expect(page.getByRole("link", { name: "2 followers" })).toBeVisible();
  await page.goto(`/members/${handle}/followers`);
  await expect(listed).toHaveCount(1);
  await expect(note).toBeVisible();
});

test("the Ask AI box stays in view after a long answer, on a small laptop window too", async ({ page }) => {
  const { width } = page.viewportSize()!;
  if (width >= 1024) await page.setViewportSize({ width: 1366, height: 625 });
  await member(page, "look2-long");
  await page.route("**/api/chat", (route) => route.fulfill({ json: {
    conversationId: randomUUID(), reply: { content: Array.from({ length: 60 }, (_, i) => `Sample line ${i + 1}.`).join("\n\n"), actions: [] },
  } }));
  await page.goto("/calendar");
  await page.getByTestId("page-helper-open").click();
  const panel = page.getByTestId("page-helper");
  const box = panel.getByRole("textbox");
  await box.fill("What is due?");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(panel.getByText("Sample line 60.")).toBeVisible();
  await expect(box).toBeInViewport({ ratio: 1 });
  await expect(panel).toBeInViewport({ ratio: 1 });
});
