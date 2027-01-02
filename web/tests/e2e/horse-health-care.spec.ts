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
  // It is the first thing on the health home page, and the older negative's next test is off the lists.
  await page.goto("/health");
  await expect(page.getByRole("region", { name: "Needs you" }).getByText(`${HORSE}: positive Coggins test`)).toBeVisible();
  await expect(page.getByText("Nothing booked")).toBeVisible();
  await page.goto(`/care/${id}`);
  await expect(page.getByText(`Nothing on the calendar for ${HORSE}`)).toBeVisible();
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
  await page.goto("/health");
  await expect(page.getByText(`${HORSE}: prueba de Coggins positiva`)).toBeVisible();
  await expect(page.getByText(/^La prueba del .+ salió positiva\. Este caballo no puede viajar ni competir\. Llama a tu veterinario/).first()).toBeVisible();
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

test("health home: a laminitis check that says call the vet needs you, and a better one on a later day clears it", async ({ page }) => {
  const id = (await member(page, "hhcall", { horses: [HORSE] }))[HORSE], yesterday = chicagoYmd(new Date(Date.now() - DAY));
  const check = (on: string, level: string, signs: string[]) => healthRecord(id, { kind: "lameness_check", on, details: { tool: "laminitis_check", level, signs, risks: [], score: 9 } });
  await check(yesterday, "now", ["heat", "pulse"]);
  await page.goto("/health");
  const needs = page.getByRole("region", { name: "Needs you" });
  await expect(needs.getByText(`${HORSE}: call your vet`)).toBeVisible();
  await checkA11y(page, "health home with a call");
  await needs.getByRole("link", { name: /^See the check/ }).click();
  await expect(page.getByRole("heading", { name: `Saved checks: ${HORSE}` })).toBeVisible();
  await expect(page.getByText("Call the vet now").first()).toBeVisible();
  await check(today(), "low", ["stiff"]);
  await page.goto("/health");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(`${HORSE}: call your vet`)).toHaveCount(0);
});

test("a medicine started in the evening starts after now, and misses nothing", async ({ page }) => {
  await member(page, "hhnight", { horses: [HORSE] });
  await page.goto("/health/medicine");
  await page.getByRole("button", { name: "Start a medicine plan" }).first().click();
  const dlg = page.getByRole("dialog"), at = `${await dlg.getByLabel("First dose: day").inputValue()} ${await dlg.getByLabel("First dose: time").inputValue()}`;
  const now = new Date(Date.now() - 60_000).toLocaleString("sv-SE", { timeZone: "America/Chicago" }).slice(0, 16);
  expect(at >= now, `${at} is not before ${now}`).toBe(true);
  await dlg.getByLabel(HORSE).check();
  await dlg.getByLabel("Medicine").fill("Sucralfate");
  await dlg.getByRole("button", { name: "Start plan" }).click();
  await expect(dlg.getByText(/^Started Sucralfate/)).toBeVisible();
  await page.goto("/health");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/missed dose/)).toHaveCount(0);
});

test("a horse marked sold is off the health lists, and its records still open", async ({ page }) => {
  const SOLD = "Sample Clover", horses = await member(page, "hhsold", { horses: [HORSE, SOLD] }), id = horses[SOLD];
  await healthRecord(id, { kind: "lameness_check", on: today(), details: { tool: "laminitis_check", level: "now", signs: ["heat"], risks: [], score: 9 } });
  await sql("update horsegpt.animals set sale_status = 'sold' where id = $1", [id]);
  for (const path of ["/health", "/health/shots", "/health/papers", "/health/laminitis", "/health/coggins", "/health/first-aid/card", "/vet/ask"]) {
    await page.goto(path);
    await expect(page.getByText(HORSE).first(), path).toBeAttached();
    await expect(page.getByText(SOLD), path).toHaveCount(0);
  }
  await page.goto("/care");
  await expect(page.getByRole("region", { name: "Past horses" }).getByRole("link", { name: SOLD })).toBeVisible();
  await checkA11y(page, "care list with a past horse");
  // Opened on purpose, it is still that horse and not another one.
  await page.goto(`/health/laminitis?horse=${id}`);
  await expect(page.getByRole("heading", { name: `Saved checks: ${SOLD}` })).toBeVisible();
  await page.goto(`/care/${id}?tab=vet`);
  await expect(page.getByRole("heading", { level: 1, name: SOLD })).toBeVisible();
});
