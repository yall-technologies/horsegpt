import { test, expect, type Page } from "@playwright/test";
import { checkA11y, openFilterFold, pageAlert, signUpMember, sql } from "./helpers";

// Wave 4: stallions and incentives. Flow 258 "Find or pick a stallion" and flow 253 "Nominate / check incentive
// eligibility". HorseGPT APP rows are seeded here; registry rows (stallions, programs, fees, eligibility) come from
// the registry stand-in (scripts/mock-wave4/stallions.mjs via scripts/mock-services.mjs).

const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";

test.beforeEach(async () => {
  // Registry stand-in back to its normal sample data (another test may have switched it to fail/empty).
  await fetch(`${REGISTRY}/rest/v1/rpc/__w4stallions`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "normal" }),
  }).catch(() => undefined);
});

async function addHorse(email: string, name: string, foalYear: number, sire: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex, foal_year, sire) values ($1, $2, 'mare', $3, $4) returning id`, [u.id, name, foalYear, sire]);
  return h.id;
}

async function open(page: Page, path: string, heading: string | RegExp, label: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  await checkA11y(page, label);
}

test("flow 258: find a stallion, filter, open his page and request a breeding", async ({ page }) => {
  await signUpMember(page, "stallions");
  await open(page, "/stallions", "Stallions", "stallions");
  await expect(page.getByRole("link", { name: /SAMPLE HIGH DRIFTER/ })).toBeVisible();

  // Filter by program and year, then by name.
  await openFilterFold(page);
  await page.getByLabel("Incentive program").selectOption("Royal Crown");
  await page.getByLabel("Stallion name").fill("lone cr");
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=lone\+cr/);
  await expect(page.getByRole("link", { name: /^SAMPLE LONE CREEK/ })).toBeVisible();
  await checkA11y(page, "stallions-filtered");

  // A name that matches nothing: empty state with a way back.
  await page.goto("/stallions?q=ZZZNOBODY");
  await expect(page.getByRole("heading", { name: "No stallions match these filters" })).toBeVisible();
  await checkA11y(page, "stallions-none");
  await page.getByRole("link", { name: "Clear filters" }).first().click();
  await expect(page).toHaveURL(/\/stallions$/);

  // His page: programs by year with sources, offspring sale prices, in-foal mares, sire and pedigree links.
  await page.getByLabel("Stallion name").fill("sample lone creek");
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: /^SAMPLE LONE CREEK/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "SAMPLE LONE CREEK" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Incentive programs by year" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Royal Crown" }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Offspring sale prices by year" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mares sold in foal to him" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Offspring results/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pedigree and registry record/ })).toHaveAttribute("href", /\/horses\?q=SAMPLE%20LONE%20CREEK/);
  await checkA11y(page, "stallion");

  // Primary action: a registry stallion is passed by name to the breeding form.
  await page.getByRole("link", { name: "Request a breeding" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/breeding\/new\?stallion_name=SAMPLE%20LONE%20CREEK/);
});

test("flow 258: registry trouble shows an error state, never a crash", async ({ page }) => {
  await signUpMember(page, "stallions-err");
  await fetch(`${REGISTRY}/rest/v1/rpc/__w4stallions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "fail" }) });
  await page.goto("/incentives");
  await expect(pageAlert(page)).toContainText("Programs can't be read right now");
  await checkA11y(page, "incentives-error");
});

test("flow 253: check a horse's incentive eligibility and save a nomination record", async ({ page }) => {
  const email = await signUpMember(page, "incentives");
  const horseId = await addHorse(email, "Sample Pepper", 2024, "SAMPLE LONE CREEK");

  // Programs grouped by discipline, then one program's fees and deadlines.
  await open(page, "/incentives", "Incentive programs", "incentives");
  await expect(page.getByRole("heading", { name: /Barrel racing/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Roping/ })).toBeVisible();
  await page.getByRole("link", { name: /^Royal Crown/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Royal Crown" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Next deadline" })).toBeVisible();
  await expect(page.getByText("Past").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Stallions enrolled/ })).toBeVisible();
  await checkA11y(page, "program");

  // Check: pick my horse -> one verdict per program, in plain words, with sources.
  await page.getByRole("link", { name: "Check a horse" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Is my horse eligible?" })).toBeVisible();
  await checkA11y(page, "check-empty");
  await page.getByLabel("One of my horses").selectOption(horseId);
  await page.getByRole("button", { name: "Check eligibility" }).click();
  await expect(page.getByText("Eligible: sire enrolled for 2023, foal nominated 2024").first()).toBeVisible();
  await expect(page.getByText(/Sire enrolled for 2023, foal not nominated yet: next deadline/).first()).toBeVisible();
  await expect(page.getByText(/Not enrolled/).first()).toBeVisible();
  await expect(page.getByText(/Always check the program's own rules/)).toBeVisible();
  await checkA11y(page, "check-results");

  // Save a nomination record from a verdict.
  const card = page.locator("li", { has: page.getByRole("heading", { name: "Future Fortunes" }) });
  await card.getByText("Save a nomination record").click();
  await card.getByLabel("Paid").selectOption("paid");
  await checkA11y(page, "check-nominate");
  await card.getByRole("button", { name: "Save nomination" }).click();
  await expect(card.getByRole("status")).toContainText("saved");
  const rows = await sql<{ program_name: string; year: number; paid_status: string }>(
    `select program_name, year, paid_status from horsegpt.program_enrollments where animal_id = $1`, [horseId]);
  expect(rows).toEqual([{ program_name: "Future Fortunes", year: 2024, paid_status: "paid" }]);
  await expect(page.getByRole("heading", { name: "Saved nominations for Sample Pepper" })).toBeVisible();

  // Typed horse that isn't mine: verdicts, but no nomination form.
  await page.goto("/incentives/check?name=Sample+Filly&sire=SAMPLE+HIGH+DRIFTER&year=2025");
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  await expect(page.getByText("Save a nomination record")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "add this horse to My horses" })).toBeVisible();
  await checkA11y(page, "check-typed");
});

test("stallions for a mare: the list is for her by name, says it is not ranked, and plans a cross", async ({ page }) => {
  const email = await signUpMember(page, "stallions-mare");
  const mareId = await addHorse(email, "Sample Lacey", 2014, "SAMPLE LONE CREEK");

  await page.goto("/stallions?mare=Sample%20Lacey");
  await expect(page.getByRole("heading", { level: 1, name: "Stallions" })).toBeVisible();
  const note = page.getByRole("status").filter({ hasText: "Finding a stallion for" });
  await expect(note).toContainText("Finding a stallion for Sample Lacey.");
  await expect(note).not.toContainText("isn't in My horses yet"); // she is one of my horses
  await expect(note).toContainText("The list isn't ranked");
  await expect(page.getByRole("link", { name: /SAMPLE HIGH DRIFTER/ })).toBeVisible();
  const plan = page.getByRole("link", { name: "Plan this cross with Sample Lacey" }).filter({ visible: true }).first();
  await expect(plan).toHaveAttribute("href", new RegExp(`^/breeding/plan\\?m=a%3A${mareId}&mn=Sample\\+Lacey&sn=`));
  await checkA11y(page, "stallions-for-mare");

  // Filtering keeps her name; a mare who isn't in My horses is looked up by name and says so.
  await page.getByLabel("Stallion name").fill("lone cr");
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/mare=Sample\+Lacey/);
  await expect(page).toHaveURL(/q=lone\+cr/);
  await expect(page.getByRole("link", { name: /^SAMPLE LONE CREEK/ })).toBeVisible();
  await page.goto("/stallions?mare=Somebody%20Elses%20Mare");
  await expect(page.getByRole("status").filter({ hasText: "Finding a stallion for" })).toContainText("she isn't in My horses yet");

  // The cross opens with her and the stallion filled in.
  await page.goto("/stallions?mare=Sample%20Lacey");
  await plan.click();
  await expect(page).toHaveURL(/\/breeding\/plan\?/);
  await expect(page.getByRole("heading", { level: 1, name: "Plan a cross" })).toBeVisible();
  await expect(page.getByText("Sample Lacey").first()).toBeVisible();
});
