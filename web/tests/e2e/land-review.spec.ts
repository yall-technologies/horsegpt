import { expect, test, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { fits, landMember, linkParent, makeTeen, open, removeTwice, shot } from "./land-helpers";

// What people under 18, their linked parents, sitters and quiet devices get told in BarnPets, Homestead and RanchWatch.
test.setTimeout(240_000);
const ES = { sitAhead: "Las hojas de cuidado, las notas de la casa y cómo contactar al dueño se abren el primer día.", quiet: "Marcar sin señal después de estas horas sin lectura" };
const inSpanish = (page: Page) => page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);

test("before the first day a sitter gets the days only; on the first day the house notes and phone number open", async ({ browser }) => {
  const owner = await landMember(browser, "sitowner"), sitter = await landMember(browser, "sitlater"), { page } = sitter;
  const [{ id: pet }] = await sql<{ id: string }>("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind, visibility) values ($1, 'Sample Clover', 'Goat', 'private') returning id", [owner.id]);
  const [{ id: sit }] = await sql<{ id: string }>(`insert into horsegpt.barnpets_sits (owner_id, sitter_id, pet_ids, starts_on, ends_on, house_notes, reach_me)
    values ($1, $2, array[$3::uuid], current_date + 3, current_date + 6, 'Sample: key under the mat', '555-0100') returning id`, [owner.id, sitter.id, pet]);
  await open(page, "/pets/sitting");
  await expect(page.getByRole("heading", { name: "Pets you're looking after" })).toBeVisible();
  await expect(page.getByText("The care sheets, the house notes and how to reach the owner open on the first day.")).toBeVisible();
  await expect(page.getByText("key under the mat")).toHaveCount(0);
  await expect(page.getByText("555-0100")).toHaveCount(0);
  await checkA11y(page, "pets-sit-ahead");
  await fits(page);
  await shot(page, "pets-sit-ahead");
  await inSpanish(page);
  await open(page, "/pets/sitting");
  await expect(page.getByText(ES.sitAhead)).toBeVisible();
  await expect(page.getByText("hasta", { exact: true })).toBeVisible();
  await fits(page);
  await shot(page, "pets-sit-ahead-es");
  await page.context().clearCookies({ name: "hg_lang" });
  await sql("update horsegpt.barnpets_sits set starts_on = current_date - 1 where id = $1", [sit]);
  await open(page, "/pets/sitting");
  await expect(page.getByText("key under the mat")).toBeVisible();
  await expect(page.getByText("555-0100")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sample Clover" })).toBeVisible();
  await expect(page.getByText("open on the first day")).toHaveCount(0);
  await sql("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [owner.id, sitter.id]);
  await open(page, "/pets/sitting");
  await expect(page.getByRole("heading", { name: "Pet sitting", level: 1 })).toBeVisible();
  await expect(page.getByText("key under the mat")).toHaveCount(0);
});

test("someone who saw a teen's lost pet is sent to the linked parent, and told when nobody can be written to", async ({ browser }) => {
  const parent = await landMember(browser, "lostparent"), teen = await landMember(browser, "lostteen"), { page } = await landMember(browser, "lostfinder");
  await makeTeen(teen.id);
  const [{ id: pet }] = await sql<{ id: string }>("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind, visibility, lost_at, lost_place) values ($1, 'Sample Biscuit', 'Dog', 'private', now(), 'Sample creek road') returning id", [teen.id]);
  await open(page, `/pets/${pet}`);
  await expect(page.getByText("Sample creek road")).toBeVisible();
  await expect(page.getByText("Its owner can't get messages from you here.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Tell the owner/ })).toHaveCount(0);
  await linkParent(parent.id, teen.id);
  await open(page, `/pets/${pet}`);
  const tell = page.getByRole("link", { name: "Tell the owner's parent" });
  await expect(tell).toHaveAttribute("href", `/messages/new?to=${parent.id}`);
  await checkA11y(page, "pets-lost-teen");
  await fits(page);
  await shot(page, "pets-lost-teen");
  await inSpanish(page);
  await open(page, `/pets/${pet}`);
  await expect(page.getByRole("link", { name: "Avisar a su padre o madre" })).toBeVisible();
  await fits(page);
  await shot(page, "pets-lost-teen-es");
});

test("when a teen's linked parent is gone, their household is shut to them, says why, and they can leave it", async ({ browser }) => {
  const owner = await landMember(browser, "shutowner"), parent = await landMember(browser, "shutparent"), { page, id: teen } = await landMember(browser, "shutteen");
  await makeTeen(teen);
  await linkParent(parent.id, teen);
  const [{ id: place }] = await sql<{ id: string }>("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Sample House') returning id", [owner.id]);
  await sql("insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role, status) values ($1, $2, $3, 'Sample Parent', 'adult', 'in'), ($1, $2, $4, 'Sample Teen', 'kid', 'in')", [owner.id, place, parent.id, teen]);
  await sql("insert into horsegpt.homestead_lists (owner_id, place_id, name) values ($1, $2, 'Sample shop')", [owner.id, place]);
  await open(page, "/homestead/lists");
  await expect(page.getByRole("region", { name: "Sample shop" })).toBeVisible();
  await sql("update horsegpt_lockbox.guardian_links g set ended_at = now() from horsegpt_lockbox.links l where l.link_id = g.guardian_link and l.user_id = $1", [parent.id]);
  await open(page, "/homestead/lists");
  await expect(page.getByText("A household you're in is shut for now.")).toBeVisible();
  await expect(page.getByText("It opens again when the parent joins.")).toBeVisible();
  await expect(page.getByText("Sample shop")).toHaveCount(0);
  await expect(page.getByText("Sample House")).toHaveCount(0);
  await checkA11y(page, "home-shut");
  await fits(page);
  await shot(page, "home-shut");
  await inSpanish(page);
  await open(page, "/homestead");
  await expect(page.getByText("Un hogar en el que estás está cerrado por ahora.")).toBeVisible();
  await fits(page);
  await shot(page, "home-shut-es");
  await removeTwice(page, "Salir de este hogar", "Toca de nuevo para salir");
  await expect(page.getByText("Un hogar en el que estás está cerrado por ahora.")).toHaveCount(0);
});

test("the quiet hours say what happens now: shown on the page while the timed job is off, told once it is on", async ({ browser, request }) => {
  const { page } = await landMember(browser, "quietwords"), words = page.getByLabel("Mark it quiet after this many hours with no reading"), told = page.getByLabel("Tell me after this many hours with no reading");
  expect((await request.get("/api/cron/ranch")).status()).toBe(401);
  expect((await request.get("/api/cron/ranch", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'ranch_quiet_timer'", [on]);
  await open(page, "/ranch/watch/new?kind=water_tank");
  await expect(words).toBeVisible();
  await expect(page.getByText("It shows when you open RanchWatch.")).toBeVisible();
  await fits(page);
  await shot(page, "ranch-quiet-off");
  await inSpanish(page);
  await open(page, "/ranch/watch/new?kind=water_tank");
  await expect(page.getByLabel(ES.quiet)).toBeVisible();
  await fits(page);
  await shot(page, "ranch-quiet-off-es");
  await page.context().clearCookies({ name: "hg_lang" });
  try {
    await flag(true);
    await expect(async () => { await open(page, "/ranch/watch/new?kind=water_tank"); await expect(told).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
    await shot(page, "ranch-quiet-on");
  } finally { await flag(false); }
});
