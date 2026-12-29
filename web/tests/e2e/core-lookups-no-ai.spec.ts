import path from "node:path";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { newMember, newPro } from "./directory-seed";
import { healthRecord } from "./horse-health-seed";
import { signUpMember, sql } from "./helpers";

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

test("with every AI off, a Coggins paper is kept, and its dates are checked and saved without one", async ({ page }) => {
  const email = await signUpMember(page, "cogoff");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) select id, 'SAMPLE NO AI', 'gelding' from auth.users where email = $1 returning id", [email]);
  await anAi(false);
  const before = await askedAi();
  await page.goto(`/health/coggins?horse=${id}`);
  const input = page.getByTestId("coggins-file");
  await expect(async () => { await input.setInputFiles(PHOTO); await expect(input).toHaveValue(""); }).toPass({ timeout: 10_000 });
  await expect(page.getByRole("status").filter({ hasText: "HorseGPT's AI isn't available right now." })).toContainText("Saved to the horse's files.", { timeout: 30_000 });
  const form = page.getByRole("form", { name: "Check the Coggins and save" });
  await form.getByLabel("Test date (blood drawn)").fill("2026-10-01");
  await form.getByRole("button", { name: "Save Coggins" }).click();
  await expect(form.getByRole("status")).toContainText("tested 2026-10-01, good until 2027-10-01", { timeout: 20_000 });
  const [kept] = await sql<{ n: number }>("select count(*)::int as n from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'", [id]);
  expect(kept.n).toBe(1);
  expect(await askedAi()).toBe(before);
});

test("the pretend AI does count, so a count that stays the same means something", async ({ page }) => {
  await signUpMember(page, "counts");
  const before = await askedAi();
  await page.goto("/chat");
  await page.getByLabel("Your question").fill("How do I cool out a barrel horse?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(askedAi, { timeout: 30_000 }).toBeGreaterThan(before);
});
