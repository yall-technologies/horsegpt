import path from "node:path";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { newMember, newPro } from "./directory-seed";
import { healthRecord } from "./horse-health-seed";
import { checkA11y, signUpMember, sql } from "./helpers";

// The core lookups open and answer from the database alone: once with every AI off, and once with an AI on, where the
// pretend AI counts every time it is asked. The count has to stay the same. Which code can reach an AI at all is
// checked in tests/unit/core-lookups-no-ai.test.mjs. Every name here is made up.
const PHOTO = path.join(__dirname, "../fixtures/horse-photo.jpg");
const STAND_IN = process.env.REGISTRY_SUPABASE_URL ?? "http://127.0.0.1:4010";
const askedAi = async () => ((await (await fetch(`${STAND_IN}/asked-ai`)).json()) as { times: number }).times;
// Marked as a cloud account while cloud AI is off, the test AI is not allowed for anything (as in ai-not-there.spec.ts).
const anAi = (on: boolean) => sql("update horsegpt.ai_accounts set runs_on = $1 where label = 'Test AI (CI only)'", [on ? "own" : "cloud"]);
const meetSwitch = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_meet'", [on]);
test.afterEach(async () => { await anAi(true); await meetSwitch(false); });

const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const link = (page: Page, name: string | RegExp) => expect(page.getByRole("link", { name }).first()).toBeVisible();

async function seedShow(owner: string, tag: string) {
  const id = randomUUID();
  // The database asks who is publishing, so both steps run with the owner's sign-in on.
  const asOwner = (steps: string) => sql(`begin; select set_config('request.jwt.claims', '{"sub":"${owner}","role":"authenticated"}', true); ${steps} commit;`);
  await asOwner(`insert into horsegpt.producer_applications (user_id, org_name, status) values ('${owner}', 'Sample Producer', 'pending');`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [owner]);
  await asOwner(`insert into horsegpt.events (id, owner_id, name, slug, starts_on, status) values ('${id}', '${owner}', 'Sample Classic ${tag}', 'sample-classic-${tag}', current_date + 2, 'published');`);
  return id;
}
async function seedRace(owner: string, track: string) {
  const [card] = await sql<{ id: string }>(`insert into horsegpt.race_cards (created_by, track, race_date, race_no) values ($1, $2, current_date + 1, 4) returning id`, [owner, track]);
  await sql(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', 'Sample Dancer'), ($1, '2', 'Sample Comet')`, [card.id]);
  return card.id;
}
/** The horse's own short address, picked on My pages the way a member does. */
async function pickAddress(page: Page, horse: string, address: string) {
  await page.goto("/pages");
  const card = page.getByRole("list", { name: "Pages I run" }).getByRole("listitem").filter({ hasText: horse });
  await card.getByText("Pick a short address").click();
  await card.getByLabel(/^Address after \/h\//).fill(address);
  await card.getByRole("button", { name: "Save address" }).click();
  await expect(card.getByText(`/h/${address}`, { exact: true })).toBeVisible();
}

for (const on of [false, true]) {
  test(`every core lookup answers with ${on ? "an AI on, and never asks it" : "every AI off"}`, async ({ browser }) => {
    test.setTimeout(150_000);
    await anAi(on);
    await meetSwitch(true);
    const tag = randomUUID().slice(0, 8);
    const pro = await newPro(browser, "lookpro");
    const { page, userId, horse } = await newMember(browser, "looker");
    const [{ id: horseId }] = await sql<{ id: string }>("select id from horsegpt.animals where owner_id = $1", [userId]);
    await healthRecord(horseId, { area: "travel", kind: "coggins", title: "Coggins test", details: { result: "Negative" } });
    const track = `Sample Downs ${tag}`;
    const show = await seedShow(userId, tag), race = await seedRace(userId, track);
    await pickAddress(page, horse, `look-${tag}`);
    const before = await askedAi();

    const LOOKUPS: [what: string, address: string, shows: () => Promise<void>][] = [
      ["horse search", "/horse?q=sample+q", () => link(page, /SAMPLE QUICK DASH/)],
      ["rider search", "/horse?q=tessa&kind=person", () => link(page, /TESSA QUILLAN/)],
      ["search everything", `/search?q=${encodeURIComponent(horse)}`, () => link(page, new RegExp(horse))],
      ["my horse's pedigree", `/horses/a-${horseId}/pedigree`, () => heading(page, /pedigree/i)],
      ["farm and business directory", "/businesses?q=double", () => link(page, /Double M Stables/)],
      ["find a pro", `/directory?q=${encodeURIComponent(pro.name)}`, () => link(page, new RegExp(pro.name))],
      ["rider results", "/results/find?q=R.J.", () => link(page, /R\.J\. Testa/)],
      ["event directory", `/events?q=${tag}`, () => link(page, `Sample Classic ${tag}`)],
      ["one event", `/events/sample-classic-${tag}`, () => heading(page, `Sample Classic ${tag}`)],
      ["HorsePage", `/h/look-${tag}`, () => heading(page, new RegExp(horse, "i"))],
      ["a farm's page", `/profiles/${pro.slug}`, () => heading(page, pro.name)],
      ["Meet", "/meet", () => heading(page, "Meet horse people")],
      ["Race picks", "/race-picks", () => link(page, new RegExp(track))],
      ["one race", `/race-picks/${race}`, () => heading(page, `${track}, race 4`)],
      ["Coggins dates", "/health/shots", () => expect(page.getByText(/good until/i).first()).toBeVisible()],
      ["Coggins at the gate", `/producer/events/${show}/checkin`, () => expect(page.getByLabel("Back number or entry code")).toBeVisible()],
    ];
    for (const [what, address, shows] of LOOKUPS) {
      await test.step(what, async () => {
        const answer = await page.goto(address);
        expect(answer?.status(), `${what} (${address})`).toBe(200);
        await shows();
        expect(await askedAi(), `${what} asked the AI`).toBe(before);
      });
    }
    // Pedigree and people are followed from the search, the way a member does.
    await page.goto("/horse?q=sample+q");
    await page.getByRole("link", { name: /SAMPLE QUICK DASH/ }).click();
    await page.getByRole("link", { name: "SAMPLE RUSTY DRIFTER" }).click();
    await heading(page, "SAMPLE RUSTY DRIFTER");
    expect(await askedAi(), "the pedigree asked the AI").toBe(before);
  });
}

/** What the member handed over, as it stands in the reading line. */
const inLine = (email: string) => sql<{ file_as: string | null; upload: string; status: string; attempts: number }>(
  "select u.file_as, u.status as upload, j.status, j.attempts from horsegpt.uploads u join horsegpt.extraction_jobs j on j.upload_id = u.id join auth.users a on a.id = u.owner_id where a.email = $1 order by j.created_at desc limit 1", [email]);
/** The reader looks at it while the AI is off, then the AI comes back and the member opens Uploads, which reads what waits. */
async function waitThenRead(page: Page, email: string, as: string) {
  const before = await askedAi();
  await page.goto("/uploads");
  await expect(page.getByText("Waiting to be read")).toBeVisible();
  // The reader took it, found no AI, and gave the try back.
  await expect.poll(async () => (await sql<{ error: string | null }>("select j.error from horsegpt.extraction_jobs j join auth.users a on a.id = j.owner_id where a.email = $1", [email]))[0].error, { timeout: 30_000 }).toBe("Waiting for an AI");
  expect((await inLine(email))[0]).toEqual({ file_as: as, upload: "queued", status: "queued", attempts: 0 });
  expect(await askedAi()).toBe(before);
  await anAi(true);
  await sql("update horsegpt.extraction_jobs j set run_after = now() from auth.users a where a.id = j.owner_id and j.status = 'queued' and a.email = $1", [email]);
  await page.goto("/uploads");
  await expect.poll(async () => (await inLine(email))[0], { timeout: 30_000 }).toEqual({ file_as: null, upload: "saved", status: "done", attempts: 1 });
  expect(await askedAi()).toBeGreaterThan(before);
}

test("a Coggins handed over with every AI off waits, and is filed when an AI is back; the member types nothing", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "cogoff");
  // The pretend AI reads this name off every paper, so the paper is this horse's.
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) select id, 'TEST HORSE', 'gelding' from auth.users where email = $1 returning id", [email]);
  await anAi(false);
  await page.goto(`/health/coggins?horse=${id}`);
  const input = page.getByTestId("coggins-file");
  await expect(async () => { await input.setInputFiles(PHOTO); await expect(input).toHaveValue(""); }).toPass({ timeout: 10_000 });
  const said = page.getByRole("status").filter({ hasText: "The paper is saved. We'll read it" });
  await expect(said).toContainText("nothing to type", { timeout: 30_000 });
  await expect(page.getByRole("form", { name: "Check the Coggins and save" })).toHaveCount(0);
  await checkA11y(page, "a Coggins that waits");
  const records = () => sql<{ tested: string; until: string; due: string; result: string; mine: boolean }>(
    "select occurred_on::text tested, expires_on::text until, next_due_on::text due, details->>'result' result, created_by = (select owner_id from horsegpt.animals where id = $1) mine from horsegpt.care_records where animal_id = $1 and kind = 'coggins'", [id]);
  expect(await records()).toEqual([]);
  await waitThenRead(page, email, "coggins");
  expect(await records()).toEqual([{ tested: "2026-11-02", until: "2027-11-02", due: "2027-11-02", result: "negative", mine: true }]);
  await page.goto("/health/shots");
  await expect(page.getByText(/good until/i).first()).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByText("TEST HORSE's Coggins is saved")).toBeVisible();
});

test("a flyer handed over with every AI off waits, and becomes a draft event when an AI is back", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "flyoff");
  await anAi(false);
  await page.goto("/events/import");
  await page.getByLabel("Flyer photo or PDF").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Read the flyer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your flyer is saved. We'll read it" })).toBeVisible({ timeout: 30_000 });
  await checkA11y(page, "a flyer that waits");
  await waitThenRead(page, email, "event_flyer");
  await page.goto("/uploads");
  await page.getByRole("link", { name: /horse-photo/ }).click();
  await expect(page).toHaveURL(/\/events\/drafts\//, { timeout: 20_000 });
  await expect(page.getByRole("textbox", { name: "Event name" })).toHaveValue("Cedar Draw Spring Barrel Bash");
  const made = await sql<{ status: string; starts_on: string; classes: number }>("select e.status, e.starts_on::text, (select count(*)::int from horsegpt.classes c where c.event_id = e.id) classes from horsegpt.events e join auth.users a on a.id = e.owner_id where a.email = $1", [email]);
  expect(made).toEqual([{ status: "draft", starts_on: "2027-04-17", classes: 3 }]);
});

// The reader took the paper for its last try and never came back, as when a read runs out of time.
const runOut = (email: string) => sql(`with j as (update horsegpt.extraction_jobs j set status = 'running', attempts = max_attempts, started_at = now() - interval '20 minutes' from auth.users a
  where a.id = j.owner_id and a.email = $1 and j.status = 'queued' returning j.upload_id) update horsegpt.uploads u set status = 'reading' from j where u.id = j.upload_id`, [email]);

for (const [what, title, photo] of [["coggins", "Your Coggins paper couldn't be filed", "Take a new photo"], ["event_flyer", "Your event flyer couldn't be filed", "Add a new photo"]] as const) {
  test(`a ${what} whose last read ran out of time: the member is told, and one more try files it`, async ({ page }) => {
    test.setTimeout(120_000);
    const email = await signUpMember(page, "late");
    const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) select id, 'TEST HORSE', 'gelding' from auth.users where email = $1 returning id", [email]);
    await anAi(false);
    if (what === "coggins") {
      await page.goto(`/health/coggins?horse=${id}`);
      const input = page.getByTestId("coggins-file");
      await expect(async () => { await input.setInputFiles(PHOTO); await expect(input).toHaveValue(""); }).toPass({ timeout: 10_000 });
    } else {
      await page.goto("/events/import");
      await page.getByLabel("Flyer photo or PDF").setInputFiles(PHOTO);
      await page.getByRole("button", { name: "Read the flyer" }).click();
    }
    await expect(page.getByRole("status").filter({ hasText: "is saved. We'll read it" })).toBeVisible({ timeout: 30_000 });
    await runOut(email);
    await page.goto("/uploads"); // opening the list looks at the line, as the timed job does
    const notices = () => sql<{ title: string }>("select n.title from horsegpt.notifications n join auth.users a on a.id = n.user_id where a.email = $1 and n.title = $2", [email, title]);
    await expect.poll(async () => (await notices()).length, { timeout: 30_000 }).toBe(1);
    await page.goto("/notifications");
    await page.getByRole("link", { name: new RegExp(title) }).first().click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("It took too long to read, so we stopped.")).toBeVisible();
    await expect(page.getByRole("link", { name: photo })).toBeVisible();
    await checkA11y(page, "a paper that ran out of time");
    await anAi(true);
    await page.getByRole("button", { name: "Try once more" }).click();
    await expect(page.getByRole("status").filter({ hasText: "It's in line to be read again" })).toBeVisible();
    await expect.poll(async () => (await inLine(email))[0], { timeout: 30_000 }).toEqual({ file_as: null, upload: "saved", status: "done", attempts: 1 });
    expect((await notices()).length, "told more than once").toBe(1);
  });
}

test("the pretend AI does count, so a count that stays the same means something", async ({ page }) => {
  await signUpMember(page, "counts");
  const before = await askedAi();
  await page.goto("/chat");
  await page.getByLabel("Your question").fill("How do I cool out a barrel horse?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(askedAi, { timeout: 30_000 }).toBeGreaterThan(before);
});
