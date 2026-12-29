import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { healthRecord } from "./horse-health-seed";
import { chicagoYmd, member } from "./w2c-member";

// Medicine with a lower dose later, the warning for two alike, Coggins results, papers for a trip, and a watch after exposure.
const HORSE = "Sample Pepper", DAY = 86_400_000;
const today = () => chicagoYmd(new Date());

test("medicine: a course that steps down, a refill word, and a warning before two alike", async ({ page }) => {
  const id = (await member(page, "hhmed", { horses: [HORSE] }))[HORSE];
  await page.goto("/health/medicine");
  await page.getByRole("button", { name: "Start a medicine plan" }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel(HORSE).check();
  await dlg.getByLabel("Medicine").fill("Phenylbutazone");
  await dlg.getByLabel("Amount per dose").fill("2");
  await dlg.getByLabel("Unit").fill("g");
  await dlg.getByLabel("Number of doses").fill("2");
  await dlg.getByLabel("Hours apart").fill("12");
  await dlg.getByLabel(/Doses on hand/).fill("1");
  await dlg.getByRole("button", { name: "Add a step" }).click();
  await dlg.getByLabel("Then give (g)").fill("1");
  await dlg.getByLabel("How many doses").fill("3");
  await dlg.getByLabel("Hours between").fill("24");
  await checkA11y(page, "medicine form with a step");
  await dlg.getByRole("button", { name: "Start plan" }).click();
  await expect(dlg.getByText(/^Started Phenylbutazone/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/Step 1 of 2/)).toBeVisible();
  await expect(page.getByText(/Time for a refill/).first()).toBeVisible();
  await checkA11y(page, "medicine page");

  await page.getByRole("button", { name: "Start a medicine plan" }).first().click();
  await dlg.getByLabel(HORSE).check();
  await dlg.getByLabel("Medicine").fill("Flunixin");
  await dlg.getByLabel("Number of doses").fill("1");
  await dlg.getByRole("button", { name: "Start plan" }).click();
  await expect(dlg.getByRole("button", { name: "I've checked. Start it anyway" })).toBeVisible();
  expect(await sql("select 1 from horsegpt.medication_plans where drug = 'Flunixin' and animal_id = $1", [id])).toHaveLength(0);
  await dlg.getByRole("button", { name: "I've checked. Start it anyway" }).click();
  await expect(dlg.getByText(/^Started Flunixin/)).toBeVisible();
});

test("papers: a Coggins from the form, checked for a trip, then a positive one stops the horse", async ({ page }) => {
  const id = (await member(page, "hhpap", { horses: [HORSE] }))[HORSE];
  const log = async (date: string, result: string) => {
    await page.goto("/health/shots");
    await page.getByRole("button", { name: "Log a shot, count or test" }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("What are you logging").selectOption("coggins");
    await dlg.getByLabel(HORSE).check();
    await dlg.getByLabel("Day it was done").fill(date);
    await dlg.getByLabel("What the lab said").selectOption(result);
    await dlg.getByRole("button", { name: /^Save coggins/i }).click();
    await expect(dlg.getByText(/^Logged/)).toBeVisible();
    await page.keyboard.press("Escape");
  };
  await log(chicagoYmd(new Date(Date.now() - 30 * DAY)), "Negative");
  await page.goto(`/health/papers?from=TX&to=OK&on=${today()}`);
  await expect(page.getByText("Health certificate").first()).toBeVisible();
  await expect(page.getByText(/None on file\. Your vet writes one/)).toBeVisible();
  await expect(page.getByText(/^Tested/).first()).toBeVisible();
  await checkA11y(page, "papers");
  await page.getByRole("link", { name: "Show at the gate" }).click();
  await expect(page.getByRole("heading", { level: 1, name: HORSE })).toBeVisible();
  await expect(page.getByText("Negative")).toBeVisible();
  await checkA11y(page, "papers at the gate");
  await page.goto(`/horses/a-${id}`);
  await expect(page.getByText("Papers current")).toBeVisible();

  await log(today(), "Positive");
  await expect(page.getByText(/can't travel or show/).first()).toBeVisible();
  await page.goto(`/health/papers?from=TX&to=OK&on=${today()}`);
  await expect(page.getByText("Positive test").first()).toBeVisible();
  await page.goto(`/horses/a-${id}`);
  await expect(page.getByText("Papers current")).toHaveCount(0);
});

test("papers: a positive typed by hand and still waiting to be confirmed is shown, not the older negative under it", async ({ page, context, baseURL }) => {
  const id = (await member(page, "hhwait", { horses: [HORSE] }))[HORSE], ago = (days: number) => chicagoYmd(new Date(Date.now() - days * DAY));
  await healthRecord(id, { area: "travel", kind: "coggins", on: ago(60), title: "Coggins test", details: { result: "Negative" } });
  await healthRecord(id, { area: "travel", kind: "coggins", on: ago(3), title: "Coggins test", details: { result: "Positive, confirmation pending" } });
  const papers = `/health/papers?from=TX&to=OK&on=${today()}`;
  await page.goto(papers);
  await expect(page.getByText("Positive test").first()).toBeVisible();
  await expect(page.getByText(/was positive\. This horse can't travel or show/).first()).toBeVisible();
  await page.goto("/health/shots");
  await expect(page.getByText(/This horse can't travel or show on this test/).first()).toBeVisible();
  await expect(page.getByText(/good until/)).toHaveCount(0);
  await checkA11y(page, "shots with a positive waiting to be confirmed");

  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto(papers);
  await expect(page.getByText("Prueba positiva").first()).toBeVisible();
  await expect(page.getByText(/^La prueba del .+ salió positiva\. Este caballo no puede viajar ni competir\. Llama a tu veterinario/).first()).toBeVisible();
  await page.goto(`/health/papers/${id}`);
  await expect(page.getByText(/^La prueba del .+ salió positiva\. Este caballo no puede viajar ni competir\./).first()).toBeVisible();
  await page.goto("/health/shots");
  await expect(page.getByText(/no puede viajar ni competir con esta prueba/).first()).toBeVisible();
  // Not sure, and still waiting: no page calls the horse's papers good by the older negative.
  await sql("update horsegpt.care_records set details = $2 where animal_id = $1 and occurred_on = $3", [id, { result: "Suspect, pending" }, ago(3)]);
  await page.goto(papers);
  await expect(page.getByText("Sin resultado negativo").first()).toBeVisible();
  await expect(page.getByText(/El resultado no es un negativo claro/).first()).toBeVisible();
});

test("health home: a report near the barn, watching a horse for a fever, and a high temperature", async ({ page }) => {
  const id = (await member(page, "hhwatch", { horses: [HORSE], state: "TX" }))[HORSE];
  const title = `Sample report ${id.slice(0, 6)}`;
  await sql("insert into horsegpt.outbreak_alerts (disease, state, reported_on, title, source_name, source_url) values ('EHV-1', 'TX', current_date, $1, 'Sample state vet', 'https://example.test/report')", [title]);
  try {
    await page.goto("/health");
    await expect(page.getByText(new RegExp(title))).toBeVisible();
    await checkA11y(page, "health home");
    await page.getByRole("button", { name: "Watch a horse" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel(HORSE).check();
    await dlg.getByLabel(/^Why/).fill("Shared a trailer");
    await checkA11y(page, "watch form");
    await dlg.getByRole("button", { name: "Start watching" }).click();
    await expect(dlg.getByText(/^Watching 1 horse for 14 days/)).toBeVisible();
    await healthRecord(id, { kind: "measurement", on: today(), details: { temp_f: 103.2 } });
    await page.goto("/health");
    await expect(page.getByText("Day 1 of 14")).toBeVisible();
    await expect(page.getByText(/One temperature over/)).toBeVisible();
    await page.getByRole("button", { name: "Stop watching" }).click();
    await expect(page.getByRole("heading", { name: "Watching for a fever" })).toHaveCount(0);
  } finally {
    await sql("delete from horsegpt.outbreak_alerts where title = $1", [title]);
  }
});
