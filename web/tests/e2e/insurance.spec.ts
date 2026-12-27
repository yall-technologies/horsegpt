import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, signUpMember, sql } from "./helpers";

// StableCover: policies, the clock to tell an insurer, claims and their packet, the private link and quote requests.
// Runs against a local Supabase with every migration.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse') returning id", [owner]))[0].id;
const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);
const newPolicy = async (owner: string, horse: string | null, kind = "mortality") => (await sql<One>(
  `insert into horsegpt.stablecover_policies (owner_id, status, kind, kind_key, company, claim_phone, policy_no, horse_uuid, covers_cents, starts_on, ends_on) values ($1, 'bound', case when $2 = 'farm' then 'other' else $2 end, $2, 'Sample Mutual', '(555) 010-2000', 'SM-1', $3, 2500000, $4, $5) returning id`,
  [owner, kind, horse, day(-60), day(200)]))[0].id;
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const closeSheet = (page: Page, name: string) => sheet(page, name).getByRole("button", { name: "Close" }).click();
const another = (browser: Browser) => browser.newContext({ ...(test.info().project.use as BrowserContextOptions) });
const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });

async function look(page: Page, name: string) {
  await checkA11y(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(1);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("add a policy with extra cover, see it on its own page and on the horse, change it, remove it", async ({ page }) => {
  const me = await userId(await signUpMember(page, "cover"));
  const horse = await newHorse(me);
  // Money's old address opens the same page.
  await page.goto("/money/insurance", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/insurance$/);
  await expect(page.getByRole("heading", { level: 1, name: "Insurance" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("does not sell insurance");
  await look(page, "insurance-empty");

  await page.getByRole("button", { name: "Add a policy" }).click();
  const add = sheet(page, "Add a policy");
  await expect(add.getByRole("button", { name: "Read this page" })).toHaveCount(0);
  await add.getByLabel("Kind", { exact: true }).selectOption({ label: "Mortality" });
  await add.getByLabel("Horse", { exact: true }).selectOption(horse);
  await add.getByLabel("Insurance company").fill("Sample Mutual");
  await add.getByLabel("Claim phone").fill("(555) 010-2000");
  await add.getByLabel("Hours to tell them").fill("48");
  await add.getByLabel("Starts").fill(day(-30));
  await add.getByLabel("Ends").fill(day(10));
  await add.getByLabel("Covers up to ($)").fill("25,000");
  await add.getByText(/^Extra cover/).click();
  await add.getByLabel("Emergency colic surgery").check();
  await add.getByRole("group", { name: "Emergency colic surgery" }).getByLabel("Limit ($)").fill("10000");
  await expect(add.getByLabel(/^Show "Insured" on the horse's page/)).toBeChecked();
  await look(page, "insurance-add");
  await add.getByRole("button", { name: "Add policy" }).click();
  await expect(page.getByRole("link", { name: "Sample Mutual" })).toBeVisible();
  await expect(page.getByText("Ends soon")).toBeVisible();
  await expect(page.getByRole("link", { name: /Call the claim line/ })).toHaveAttribute("href", "tel:5550102000");
  const [saved] = await sql<{ id: string; kind_key: string; covers_cents: string; notice_hours: number; show_insured: boolean }>("select id, kind_key, covers_cents, notice_hours, show_insured from horsegpt.stablecover_policies where owner_id = $1", [me]);
  expect([saved.kind_key, Number(saved.covers_cents), saved.notice_hours, saved.show_insured]).toEqual(["mortality", 2_500_000, 48, true]);
  expect(await sql("select cover_key, limit_cents::int from horsegpt.stablecover_covers where policy_id = $1", [saved.id])).toEqual([{ cover_key: "colic", limit_cents: 1_000_000 }]);
  expect(await sql("select 1 from horsegpt.calendar_events where source_table = 'stablecover_policies' and source_id = $1", [saved.id])).toHaveLength(1);
  if (await sheet(page, "Add a policy").isVisible()) await closeSheet(page, "Add a policy");
  await look(page, "insurance-list");

  await page.getByRole("link", { name: "Sample Mutual" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Mutual" })).toBeVisible();
  await expect(page.getByText("Emergency colic surgery")).toBeVisible();
  await expect(page.getByRole("region", { name: "Value check" })).toContainText("Not enough sales of horses like this one yet");
  await look(page, "insurance-policy");

  await page.goto(`/horses/${horse}`, { waitUntil: "networkidle" });
  await expect(page.getByText("Insured, says the owner")).toBeVisible();

  await page.goto(`/insurance/${saved.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Change ?: Sample Mutual/ }).click();
  const change = sheet(page, "Change this policy");
  await expect(change.getByLabel("Hours to tell them")).toHaveValue("48");
  await change.getByLabel("Deductible ($)").fill("250");
  await change.getByLabel(/^Show "Insured" on the horse's page/).uncheck();
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this policy");
  expect(await sql("select deductible_cents::int, show_insured from horsegpt.stablecover_policies where id = $1", [saved.id])).toEqual([{ deductible_cents: 25_000, show_insured: false }]);
  expect(await sql("select cover_key from horsegpt.stablecover_covers where policy_id = $1", [saved.id])).toHaveLength(1);
  await page.goto(`/horses/${horse}`, { waitUntil: "networkidle" });
  await expect(page.getByText("Insured, says the owner")).toHaveCount(0);

  await page.goto(`/insurance/${saved.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Remove policy:/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove it and its claims/ }).click();
  await expect(page.getByRole("heading", { name: "No policies yet" })).toBeVisible();
  expect(await sql("select 1 from horsegpt.stablecover_policies where id = $1", [saved.id])).toHaveLength(0);
});

test("a colic record starts the clock, and telling the insurer writes the claim down", async ({ page }) => {
  const me = await userId(await signUpMember(page, "coverclock"));
  const horse = await newHorse(me), policy = await newPolicy(me, horse);
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, created_by) values ($1, 'health', 'vet_visit', current_date, 'Colic, vet called', $2)", [horse, me]);
  expect(await sql("select what from horsegpt.stablecover_clocks where policy_id = $1", [policy])).toEqual([{ what: "Colic" }]);

  await page.goto("/insurance", { waitUntil: "networkidle" });
  const clocks = page.getByRole("region", { name: "Tell your insurer" });
  await expect(clocks.getByRole("heading", { level: 3 })).toContainText("left to tell them");
  await expect(clocks.getByText("Colic · Dusty")).toBeVisible();
  await look(page, "insurance-clock");
  await clocks.getByRole("button", { name: /^I told them/ }).click();
  const told = sheet(page, "I told the insurer");
  await told.getByLabel("How did you tell them?").selectOption("phone");
  await told.getByRole("button", { name: "Stop the clock" }).click();
  await expect(clocks).toHaveCount(0);
  expect(await sql("select what, status from horsegpt.money_claims where policy_id = $1", [policy])).toEqual([{ what: "Colic", status: "open" }]);

  // Started by hand, then stopped: no claim comes of it.
  await page.goto(`/insurance/${policy}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Something happened/ }).click();
  const happened = sheet(page, "Something happened");
  await happened.getByLabel("What happened").fill("Cut leg on a gate");
  await look(page, "insurance-start-clock");
  await happened.getByRole("button", { name: "Start the clock" }).click();
  await expect(happened.getByText("The clock is running.")).toBeVisible();
  await closeSheet(page, "Something happened");
  await expect(clocks.getByText("Cut leg on a gate · Dusty")).toBeVisible();
  await clocks.getByRole("button", { name: /^Not a claim/ }).click();
  await clocks.getByRole("button", { name: /^Tap again to stop the clock/ }).click();
  await expect(clocks).toHaveCount(0);
  expect(await sql("select 1 from horsegpt.money_claims where policy_id = $1", [policy])).toHaveLength(1);
});

test("a claim: write it down, fill its packet, send a private link, stop it, remove the claim", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "coverclaim"));
  const horse = await newHorse(me), policy = await newPolicy(me, horse, "medical");
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, created_by) values ($1, 'health', 'vet_visit', current_date - 1, 'Sample clinic visit', $2)", [horse, me]);
  await sql("insert into horsegpt.expenses (created_by, animal_id, kind, amount_cents, spent_on, vendor) values ($1, $2, 'vet', 90000, current_date - 1, 'Sample Vet Clinic')", [me, horse]);
  await setSwitch("insurance_packet_links", true);
  try {
    await page.goto(`/insurance/${policy}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Add a claim/ }).click();
    const add = sheet(page, "Add a claim");
    await add.getByLabel("What happened").fill("Clinic stay");
    await add.getByLabel("Amount claimed ($)").fill("900");
    await add.getByRole("button", { name: "Add claim" }).click();
    await expect(add.getByText("Added.")).toBeVisible();
    await closeSheet(page, "Add a claim");
    await page.getByRole("link", { name: /^Open claim and packet/ }).click();
    await expect(page).toHaveURL(/\/insurance\/claims\/[0-9a-f-]{36}$/);
    const id = page.url().split("/").pop()!;

    await page.getByRole("button", { name: /^Change claim/ }).click();
    const fix = sheet(page, "Change this claim");
    await fix.getByLabel("Claim number").fill("C-77");
    await fix.getByLabel("Where it stands").selectOption("paid");
    await fix.getByLabel("Amount they paid ($)").fill("700");
    await fix.getByRole("button", { name: "Save changes" }).click();
    await expect(fix.getByText("Saved.", { exact: false }).first()).toBeVisible();
    await closeSheet(page, "Change this claim");
    expect(await sql("select status, claim_no, asked_cents::int, paid_cents::int from horsegpt.money_claims where id = $1", [id])).toEqual([{ status: "paid", claim_no: "C-77", asked_cents: 90_000, paid_cents: 70_000 }]);

    const pick = page.getByRole("form", { name: "What goes in the packet" });
    await pick.getByLabel(/Sample clinic visit/).check();
    await pick.getByLabel(/Sample Vet Clinic/).check();
    await pick.getByLabel("Note to the insurer").fill("Two nights at the clinic.");
    await pick.getByRole("button", { name: "Save packet" }).click();
    const packet = page.getByRole("region", { name: "Claim packet" });
    await expect(packet.getByText("Sample clinic visit")).toBeVisible();
    await expect(packet.getByText("Two nights at the clinic.")).toBeVisible();
    await look(page, "insurance-claim");

    await openUntil(page, page.url(), () => expect(page.getByRole("button", { name: "Make a private link" })).toBeVisible({ timeout: 2_000 }));
    await page.getByRole("button", { name: "Make a private link" }).click();
    const url = await page.getByLabel("Copy this link now").inputValue();
    expect(url).toMatch(/\/claim-packet\/[0-9a-f]{64}$/);
    const outside = await another(browser), visitor = await outside.newPage();
    await visitor.goto(url, { waitUntil: "networkidle" });
    await expect(visitor.getByRole("heading", { level: 1, name: "Claim packet" })).toBeVisible();
    for (const text of ["Sample clinic visit", "Sample Vet Clinic", "Sample Dusty Rose", "Two nights at the clinic.", "C-77"]) await expect(visitor.getByText(text, { exact: true })).toBeVisible();
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await look(visitor, "claim-packet");

    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("It has been opened.")).toBeVisible();
    await expect(page.getByLabel("Copy this link now")).toHaveCount(0);
    await page.getByRole("button", { name: /^Stop the link/ }).click();
    await expect(page.getByText("Works until")).toHaveCount(0);
    await visitor.goto(url, { waitUntil: "networkidle" });
    await expect(visitor.getByRole("heading", { name: "That link doesn't work" })).toBeVisible();
    await look(visitor, "claim-packet-gone");
    await outside.close();

    await page.getByRole("button", { name: /^Remove claim:/ }).click();
    await page.getByRole("button", { name: /^Tap again to remove it and its packet/ }).click();
    await expect(page.getByText("No claims written down.")).toBeVisible();
    expect(await sql("select 1 from horsegpt.stablecover_packet_items where claim_id = $1", [id])).toHaveLength(0);
  } finally { await setSwitch("insurance_packet_links", false); }
});

test("someone else's policy and claim don't open", async ({ page }) => {
  const owner = await userId(await signUpMember(page, "coverowner"));
  const policy = await newPolicy(owner, null, "farm");
  const [claim] = await sql<One>("insert into horsegpt.money_claims (policy_id, created_by, happened_on, what) values ($1, $2, current_date, 'Barn fire') returning id", [policy, owner]);
  await page.context().clearCookies();
  await signUpMember(page, "coverother");
  for (const path of [`/insurance/${policy}`, `/insurance/claims/${claim.id}`]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByText("Sample Mutual")).toHaveCount(0);
    await expect(page.getByText("Barn fire")).toHaveCount(0);
  }
});

test("quote requests: only ticked facts go to the agent, who answers once", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "coverask")), horse = await newHorse(me);
  const office = await another(browser), agent = await office.newPage();
  const agentId = await userId(await signUpMember(agent, "coveragent"));
  const name = `Sample Agency ${agentId.slice(0, 6)}`;
  await sql("insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', 'sample-agency-' || gen_random_uuid()::text, $1, $2, 'insurance', 'members', 'claimed')", [name, agentId]);
  await setSwitch("insurance_quotes", true);
  try {
    await openUntil(page, "/insurance/quotes", () => expect(page.getByRole("button", { name: "Ask for a quote" })).toBeVisible({ timeout: 2_000 }));
    await look(page, "insurance-quotes-empty");
    await page.getByRole("button", { name: "Ask for a quote" }).click();
    const ask = sheet(page, "Ask for a quote");
    await ask.getByLabel("Agent").selectOption({ label: name });
    await ask.getByLabel("Horse", { exact: true }).selectOption(horse);
    await ask.getByLabel("Cover you want ($)").fill("20000");
    await ask.getByLabel("Breed").check();
    await ask.getByLabel("How they can reach you").fill("555-010-3000");
    await look(page, "insurance-ask");
    await ask.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Waiting")).toBeVisible();
    expect(await sql("select facts from horsegpt.stablecover_quotes where owner_id = $1", [me])).toEqual([{ facts: { breed: "Quarter Horse" } }]);

    await openUntil(agent, "/insurance/quotes", () => expect(agent.getByRole("button", { name: "Answer" })).toBeVisible({ timeout: 2_000 }));
    await expect(agent.getByText("555-010-3000")).toBeVisible();
    await expect(agent.getByText("Sample Dusty Rose")).toHaveCount(0);
    await agent.getByRole("button", { name: "Answer" }).click();
    const answer = sheet(agent, "Answer this request");
    await answer.getByLabel("Premium for a year ($)").fill("640");
    await answer.getByLabel("Your answer").fill("Yes, with a vet check.");
    await look(agent, "insurance-answer");
    await answer.getByRole("button", { name: "Send answer" }).click();
    await expect(agent.getByText("Answered")).toBeVisible();
    await expect(agent.getByRole("button", { name: "Answer", exact: true })).toHaveCount(0);

    await page.goto("/insurance/quotes", { waitUntil: "networkidle" });
    await expect(page.getByText("Yes, with a vet check.")).toBeVisible();
    await expect(page.getByText("$640.00")).toBeVisible();
    await look(page, "insurance-quotes");
    await page.getByRole("button", { name: /^I'm done with this/ }).click();
    await page.getByRole("button", { name: /^Tap again to close it/ }).click();
    await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  } finally { await setSwitch("insurance_quotes", false); await office.close(); }
});

test("an agent whose page closed stays on the policy, and a co-owner can ask about their horse", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "covershare")), policy = await newPolicy(me, null, "farm");
  const office = await another(browser), other = await office.newPage(), otherId = await userId(await signUpMember(other, "coverpartner"));
  await office.close();
  const agency = (name: string, seen: string) => sql<One>("insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', 'sample-agency-' || gen_random_uuid()::text, $1, $2, 'insurance', $3, 'claimed') returning id", [`${name} ${otherId.slice(0, 6)}`, otherId, seen]).then((r) => r[0].id);
  const closed = await agency("Sample Closed Agency", "private");
  await agency("Sample Open Agency", "members");
  await sql("update horsegpt.stablecover_policies set agent_page_id = $2 where id = $1", [policy, closed]);
  await page.goto(`/insurance/${policy}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Change ?: Sample Mutual/ }).click();
  const change = sheet(page, "Change this policy");
  await change.getByLabel("Deductible ($)").fill("500");
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  expect(await sql("select deductible_cents::int, agent_page_id from horsegpt.stablecover_policies where id = $1", [policy])).toEqual([{ deductible_cents: 50_000, agent_page_id: closed }]);

  const shared = await newHorse(otherId);
  await sql("insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps) values ($1, $2, 5000)", [shared, me]);
  await setSwitch("insurance_quotes", true);
  try {
    await openUntil(page, "/insurance/quotes", () => expect(page.getByRole("button", { name: "Ask for a quote" })).toBeVisible({ timeout: 2_000 }));
    await page.getByRole("button", { name: "Ask for a quote" }).click();
    const ask = sheet(page, "Ask for a quote");
    await ask.getByLabel("Agent").selectOption({ label: `Sample Open Agency ${otherId.slice(0, 6)}` });
    await ask.getByLabel("Horse", { exact: true }).selectOption(shared);
    await ask.getByLabel("Breed").check();
    await ask.getByLabel("How they can reach you").fill("555-010-3000");
    await ask.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Waiting")).toBeVisible();
    expect(await sql("select facts from horsegpt.stablecover_quotes where owner_id = $1", [me])).toEqual([{ facts: { breed: "Quarter Horse" } }]);
  } finally { await setSwitch("insurance_quotes", false); }
});

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("a photo of the policy page fills the boxes and saves nothing", async ({ page }) => {
  const me = await userId(await signUpMember(page, "coverread"));
  await setSwitch("insurance_paper_read", true);
  try {
    const add = sheet(page, "Add a policy");
    await openUntil(page, "/insurance", async () => {
      await page.getByRole("button", { name: "Add a policy" }).click();
      await expect(add.getByRole("button", { name: "Read this page" })).toBeVisible({ timeout: 2_000 });
    });
    await add.getByLabel("Kind", { exact: true }).selectOption({ label: "Theft" });
    await add.getByLabel("Photo of the policy page").setInputFiles({ name: "policy.png", mimeType: "image/png", buffer: PNG });
    await add.getByRole("button", { name: "Read this page" }).click();
    await expect(add.getByText("Filled in from the page.", { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect(add.getByLabel("Insurance company")).toHaveValue("Sample Mutual");
    await expect(add.getByLabel("Ends")).toHaveValue("2027-12-31");
    await expect(add.getByLabel("Covers up to ($)")).toHaveValue("25000.00");
    // A kind Admin doesn't offer is dropped, and what it wasn't sure of is named to check.
    await expect(add.getByLabel("Kind", { exact: true }).locator("option:checked")).toHaveText("Theft");
    for (const word of ["Kind", "Agent", "Premium ($)"]) await expect(add.getByRole("listitem").filter({ hasText: word }).first()).toBeVisible();
    await look(page, "insurance-read");
    expect(await sql("select 1 from horsegpt.stablecover_policies where owner_id = $1", [me])).toHaveLength(0);
  } finally { await setSwitch("insurance_paper_read", false); }
});

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));

test("the insurance screens show in Spanish", async ({ page, context, baseURL }) => {
  const me = await userId(await signUpMember(page, "coveres")), policy = await newPolicy(me, await newHorse(me));
  const [claim] = await sql<One>("insert into horsegpt.money_claims (policy_id, created_by, happened_on, what) values ($1, $2, current_date, 'Sample claim') returning id", [policy, me]);
  await sql("insert into horsegpt.stablecover_clocks (policy_id, created_by, what, started_at, due_at) values ($1, $2, 'Sample event', now(), now() + interval '30 hours')", [policy, me]);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const left: string[] = [];
  const read = async (path: string) => {
    // Nothing the list knows may still read in English.
    const words = await page.locator("main h1, main h2, main h3 span, main button, main label, main legend, main dt, main option, main p, main p > span").allInnerTexts();
    for (const w of new Set(words.map((t) => t.replace(/\s+/g, " ").trim()))) if (ES[w] && ES[w] !== w) left.push(`${path}: "${w}"`);
  };
  for (const path of ["/insurance", `/insurance/${policy}`, `/insurance/claims/${claim.id}`]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("h1:visible").first()).toBeVisible();
    await read(path);
  }
  await page.goto("/insurance", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Avisa a tu aseguradora" })).toBeVisible();
  await page.getByRole("button", { name: /^Agregar una póliza/ }).click();
  await expect(page.getByRole("dialog").getByText("Horas para avisarles")).toBeVisible();
  await read("add a policy");
  await look(page, "insurance-es");
  expect(left).toEqual([]);
});

test("switched off by Admin: every insurance screen says so", async ({ page }) => {
  const me = await userId(await signUpMember(page, "coveroff")), policy = await newPolicy(me, null, "farm");
  await setSwitch("app_insurance", false);
  try {
    for (const path of ["/insurance", `/insurance/${policy}`, "/insurance/quotes"]) await openUntil(page, path, () => expect(page.getByRole("heading", { name: "StableCover is off right now" })).toBeVisible({ timeout: 2_000 }));
    await expect(page.getByText("Sample Mutual")).toHaveCount(0);
    await look(page, "insurance-off");
  } finally { await setSwitch("app_insurance", true); }
  await openUntil(page, "/insurance", () => expect(page.getByRole("link", { name: "Sample Mutual" })).toBeVisible({ timeout: 2_000 }));
});
