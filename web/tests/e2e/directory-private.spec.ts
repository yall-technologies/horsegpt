import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { makeMinor } from "./community-seed";
import { looksRight, newMember, newPro, type Pro } from "./directory-seed";
import { PNG } from "./social-seed";

// What stays between a business and its client: visit photos, what "Download my data" holds, a missed visit both see differently, and a child's booking.
test.describe.configure({ mode: "serial" });
type Member = Awaited<ReturnType<typeof newMember>>;
let pro: Pro, client: Member, offer: string, clientRow: string;
const EVERY_DAY = JSON.stringify(Array.from({ length: 7 }, (_, dow) => ({ dow, start: "08:00", end: "17:00" })));

test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000);
  [pro, client] = [await newPro(browser, "privatepro"), await newMember(browser, "privateclient")];
  offer = (await sql<{ id: string }>(`insert into horsegpt.booking_offers (owner_id, profile_id, kind, title, minutes, open_times, tz) values ($1, $2, 'lesson', 'Sample lesson', 60, $3, 'America/Denver') returning id`, [pro.userId, pro.pageId, EVERY_DAY]))[0].id;
  clientRow = (await sql<{ id: string }>(`insert into horsegpt.biz_clients (profile_id, user_id, name) values ($1, $2, 'Sample slow payer') returning id`, [pro.pageId, client.userId]))[0].id;
});

test("a visit's photo goes to the private store, and the client it was shared with can open it", async () => {
  const p = pro.page, c = client.page;
  await p.goto(`/directory/pro/${pro.pageId}/clients/${clientRow}`);
  const visit = p.getByRole("region", { name: "Write up a visit" });
  await visit.getByLabel("Horse", { exact: true }).fill("Sample Bay");
  await visit.getByLabel("Photos", { exact: false }).setInputFiles({ name: "hoof.png", mimeType: "image/png", buffer: PNG });
  await visit.getByLabel(/^Share it with/).check();
  await visit.getByRole("button", { name: "Save the visit" }).click();
  await expect(p.getByText("Saved and shared with your client.")).toBeVisible();
  const kept = await sql<{ bucket_id: string }>(`select o.bucket_id from storage.objects o join horsegpt.biz_workbooks w on o.name = any (w.photos) where w.profile_id = $1`, [pro.pageId]);
  expect(kept.map((r) => r.bucket_id)).toEqual(["records"]);

  await c.goto("/directory/asks/visits");
  const link = await c.getByRole("list", { name: "Visits shared with me" }).getByRole("link").filter({ has: c.locator("img") }).first().getAttribute("href");
  expect((await c.request.get(String(link))).status()).toBe(200);
  await expect(c.getByText("slow payer")).toHaveCount(0);
});

test("Download my data holds the directory: the member's side, and the business's own side for its owner", async () => {
  const file = async (who: Pro | Member) => (await (await who.page.request.get("/support/data/export")).json()).directory;
  expect((await file(client)).visits_shared_with_me).toHaveLength(1);
  const [own] = (await file(pro)).my_businesses;
  expect([own.name, own.clients[0].name, own.visits.length]).toEqual([pro.name, "Sample slow payer", 1]);
});

test("the listing screen says what a page shows", async () => {
  await pro.page.goto("/directory/list");
  await expect(pro.page.getByText("Your page shows members the phone, email and address you add to it.", { exact: false })).toBeVisible();
  await expect(pro.page.getByText("aren’t shown in the directory", { exact: false })).toHaveCount(0);
});

test("a client says the pro didn't come, and the pro can say they were there", async () => {
  const p = pro.page, c = client.page;
  await sql(`insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, status) values ($1, $2, now() - interval '3 hours', now() - interval '2 hours', 'confirmed')`, [offer, client.userId]);
  await c.goto("/book");
  await c.getByRole("button", { name: "They didn't come" }).click();
  await c.getByRole("button", { name: "Tap again: they didn't come" }).click();
  await expect(c.getByText("You said they didn't come")).toBeVisible();
  await p.goto("/book/manage");
  await p.getByRole("button", { name: "I was there" }).click();
  await p.getByRole("button", { name: "Tap again: I was there" }).click();
  await expect(p.getByText("You two don't agree on this one")).toBeVisible();
  await looksRight(p, "manage-disputed");
  await c.reload();
  await expect(c.getByText("You two don't agree on this one")).toBeVisible();
});

test("a parent sees what their child booked", async ({ browser }) => {
  test.setTimeout(60_000);
  const kid = await newMember(browser, "bookingkid");
  await makeMinor((await sql<{ email: string }>(`select email from auth.users where id = $1`, [kid.userId]))[0].email);
  await sql(`insert into horsegpt_lockbox.links (user_id) values ($1), ($2) on conflict do nothing`, [client.userId, kid.userId]);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at) select p.link_id, k.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links k where p.user_id = $1 and k.user_id = $2`, [client.userId, kid.userId]);
  await sql(`insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, status, address) values ($1, $2, now() + interval '3 days', now() + interval '73 hours', 'confirmed', '2 Sample Lane')`, [offer, kid.userId]);
  const c = client.page;
  await c.goto("/book");
  const list = c.getByRole("list", { name: "Booked by your children" });
  await expect(list.getByText("Sample lesson", { exact: false })).toBeVisible();
  await expect(list.getByText("They come to 2 Sample Lane")).toBeVisible();
  await looksRight(c, "book-parent");
  await kid.page.goto("/book");
  await expect(kid.page.getByRole("list", { name: "Booked by your children" })).toHaveCount(0);
});
