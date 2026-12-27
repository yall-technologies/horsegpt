import { test, expect } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Four smaller parts of a horse's page: a linked video, locked facts, the ranch's team, and a card for a website.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const newHorse = async (owner: string, more = "") => (await sql<One>(`insert into horsegpt.animals (owner_id, name, barn_name, sire, foal_year, registry_ref)
  values ($1, 'Sample Rowdy Lane', 'Rowdy', 'Sample Sire', 2019, nullif($2, '')) returning id`, [owner, more]))[0].id;

test("a video by link plays on the horse and comes off again", async ({ page }) => {
  await page.route(/youtube-nocookie\.com/, (r) => r.fulfill({ contentType: "text/html", body: "<title>Sample player</title>" }));
  const id = await newHorse(await userId(await signUpMember(page, "vlink")));
  await page.goto(`/horses/a-${id}?tab=photos`, { waitUntil: "networkidle" });
  await page.getByText("Add a video", { exact: true }).click();
  await page.getByLabel("What it shows").fill("Futurity run");
  await page.getByLabel(/^Or paste a link/).fill("https://example.com/clip");
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(pageAlert(page)).toContainText("Paste a YouTube or Vimeo link");
  await page.getByLabel(/^Or paste a link/).fill("https://youtu.be/abcdefghijk");
  await page.getByLabel("What it shows").fill("Futurity run");
  await page.getByRole("button", { name: "Add video" }).click();
  const videos = page.getByTestId("horse-videos");
  await videos.getByText("Futurity run").first().click();
  await expect(videos.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/abcdefghijk/);
  await checkA11y(page, "horse-linked-video");
  await page.screenshot({ path: test.info().outputPath("horse-linked-video.png"), fullPage: true });
  await videos.getByText("Change", { exact: true }).click();
  await videos.getByRole("button", { name: "Remove video Futurity run" }).click();
  await videos.getByRole("button", { name: "Remove video Futurity run" }).click();
  await expect(videos).toHaveCount(0, { timeout: 20_000 });
});

test("locked facts can't be typed over, the rest saves, and a claim asks for the fix", async ({ page }) => {
  const id = await newHorse(await userId(await signUpMember(page, "lock")), "SAMPLE-1");
  await sql("update horsegpt.system_settings set value = to_jsonb('Sire, Foaling date'::text) where key = 'horse_locked_facts'");
  try {
    await page.goto(`/horses/a-${id}/edit`, { waitUntil: "networkidle" });
    await expect(page.getByLabel(/^Sire/)).not.toBeEditable();
    await expect(page.getByLabel(/^Dam/)).toBeEditable();
    await checkA11y(page, "horse-edit-locked");
    await page.screenshot({ path: test.info().outputPath("horse-edit-locked.png"), fullPage: true });
    await page.getByLabel(/^Color/).fill("Bay");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(async () => (await sql<{ color: string | null; sire: string }>("select color, sire from horsegpt.animals where id = $1", [id]))[0]).toEqual({ color: "Bay", sire: "Sample Sire" });
    await page.goto(`/horses/a-${id}/edit`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Ask for a fix/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByText("Sire", { exact: true }).click();
    await sheet.getByLabel("What it should be").fill("Sample Real Sire");
    await sheet.getByRole("button", { name: "Send claim" }).click();
    await expect(sheet.getByRole("alert")).toContainText("Add a photo, PDF or link as proof");
    await sheet.getByLabel("Link to posted results").fill("https://example.com/papers");
    await sheet.getByRole("button", { name: "Send claim" }).click();
    await expect(sheet.getByText("Claim sent")).toBeVisible({ timeout: 20_000 });
    expect(await sql("select field, suggested_value, status from horsegpt.data_fixes where target_id = $1", [id])).toEqual([{ field: "sire", suggested_value: "Sample Real Sire", status: "open" }]);
  } finally { await sql("update horsegpt.system_settings set value = to_jsonb(''::text) where key = 'horse_locked_facts'"); }
});

test("a ranch's horse shows who works there, and only the team sees it", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "ranch"));
  const id = await newHorse(me);
  const visitor = await (await browser.newContext(test.info().project.use)).newPage();
  const other = await userId(await signUpMember(visitor, "ranchv"));
  const [{ id: ranch }] = await sql<One>(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Creek Ranch', 'sample-creek-' || $2::text) returning id`, [me, id]);
  await sql("update horsegpt.animals set farm_id = $2 where id = $1", [id, ranch]);
  await page.goto(`/horses/a-${id}/people`, { waitUntil: "networkidle" });
  const team = page.getByTestId("ranch-team");
  await expect(team.getByRole("heading", { name: "Sample Creek Ranch team" })).toBeVisible();
  await expect(team.getByRole("listitem")).toContainText(["Owner"]);
  await visitor.goto(`/horses/a-${id}/people`, { waitUntil: "networkidle" });
  await expect(visitor.getByTestId("ranch-team")).toHaveCount(0);
  await sql("insert into horsegpt.org_members (profile_id, user_id, role, status, added_by) values ($1, $2, 'staff', 'active', $3)", [ranch, other, me]);
  await visitor.reload({ waitUntil: "networkidle" });
  await expect(visitor.getByTestId("ranch-team").getByRole("listitem")).toHaveCount(2);
  await checkA11y(page, "horse-ranch-team");
  await page.reload({ waitUntil: "networkidle" });
  await page.screenshot({ path: test.info().outputPath("horse-ranch-team.png"), fullPage: true });
});

test("a card gives a picture for a website, without counting a visit, and stops when it closes", async ({ page, browser }) => {
  const id = await newHorse(await userId(await signUpMember(page, "embed")));
  await page.goto(`/horses/a-${id}/cards`, { waitUntil: "networkidle" });
  await page.getByLabel("Who is it for?").fill("Sample website");
  await page.getByRole("button", { name: "Make the card" }).click();
  const cards = page.getByTestId("cards");
  await cards.getByText("Show it on your website").click();
  const code = await cards.getByLabel("Website code for Sample website").inputValue();
  const [{ token }] = await sql<{ token: string }>("select token from horsegpt.horse_cards where animal_id = $1", [id]);
  expect(code).toContain(`/card/${token}/picture"`);
  await checkA11y(page, "horse-card-website");
  await page.screenshot({ path: test.info().outputPath("horse-card-website.png"), fullPage: true });
  const outside = await (await browser.newContext(test.info().project.use)).newPage();
  const open = await outside.goto(`/card/${token}/picture`);
  expect(open?.headers()["content-type"]).toContain("image/png");
  expect(open!.headers()["cache-control"]).toContain("no-store");
  const picture = await open!.body();
  await test.info().attach("card-picture", { body: picture, contentType: "image/png" });
  expect((await sql<{ opens: number }>("select opens from horsegpt.horse_cards where token = $1", [token]))[0].opens).toBe(0);
  await sql("update horsegpt.horse_cards set stopped_at = now() where token = $1", [token]);
  expect((await (await outside.request.get(`/card/${token}/picture`)).body()).equals(picture)).toBe(false);
});

test("a card's papers: the good Coggins and the health certificate, and nothing once the last answer isn't good", async ({ page, browser }) => {
  const id = await newHorse(await userId(await signUpMember(page, "cardpap")));
  const paper = (kind: string, ago: number, result: string | null) => sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by) select id, 'travel', $2, current_date - $3::int, $4, owner_id from horsegpt.animals where id = $1", [id, kind, ago, JSON.stringify(result ? { result } : {})]);
  await paper("coggins", 30, "Negative");
  await paper("health_certificate", 10, null);
  const [{ token }] = await sql<{ token: string }>("insert into horsegpt.horse_cards (animal_id, label, parts, ends_on, created_by) select id, 'Sample show', '{papers}', current_date + 5, owner_id from horsegpt.animals where id = $1 returning token", [id]);
  const outside = await (await browser.newContext(test.info().project.use)).newPage();
  await outside.goto(`/card/${token}`);
  await expect(outside.getByText(/^Coggins: /)).toBeVisible();
  await expect(outside.getByText(/^Health certificate: /)).toBeVisible();
  await checkA11y(outside, "horse card papers");
  await sql("delete from horsegpt.care_records where animal_id = $1 and kind = 'health_certificate'", [id]);
  await paper("coggins", 1, "Positive");
  await outside.reload();
  await expect(outside.getByText("Nothing to show.")).toBeVisible();
  await expect(outside.getByText(/^Coggins: /)).toHaveCount(0);
  await outside.context().close();
});
