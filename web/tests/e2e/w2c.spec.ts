import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { checkA11y, signUpMember, sql, REAL, realHorses, signInReal } from "./helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Wave 2, group c: vitals and weight chart, medicine plans, laminitis checklist, outbreak alerts, first aid,
// expenses with splits, money report, QuickBooks/Xero CSV and import, care report (print page and CSV).
// CI: each test signs up a new member on the real local Supabase and adds horses straight in the test database.
// Dev without Supabase: E2E_MOCK_SUPABASE=http://localhost:55800 (scripts/mock-supabase.mjs, sample data in scripts/mock-w2c.mjs).
// RECORD_DIR=/path saves one laptop video per flow.
const MOCK = process.env.E2E_MOCK_SUPABASE;
const MOCK_HORSE: Record<string, string> = { "Sample Pepper": "11111111-1111-4111-8111-000000000003", "Sample Tuff": "11111111-1111-4111-8111-000000000004" };

type Opts = { horses?: string[]; admin?: boolean; state?: string };
async function member(page: Page, tag: string, o: Opts = {}) {
  const ids: Record<string, string> = {};
  if (MOCK) {
    await fetch(`${MOCK}/__w2c?mode=empty&admin=${o.admin ? 1 : 0}`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
    for (const h of o.horses ?? []) ids[h] = MOCK_HORSE[h];
    return ids;
  }
  if (REAL) {
    test.skip(!!o.admin || !!o.state, "needs direct database access");
    await signInReal(page, test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000");
    const real = realHorses();
    for (const h of o.horses ?? []) ids[h] = real[h];
    return ids;
  }
  const email = await signUpMember(page, tag);
  for (const name of o.horses ?? []) {
    const [r] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'mare' from auth.users where email = $1 returning id`, [email, name]);
    ids[name] = r.id;
  }
  if (o.admin) await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1`, [email]);
  if (o.state) await sql(`update horsegpt.accounts set residence_state = $2 where user_id = (select id from auth.users where email = $1)`, [email, o.state]);
  return ids;
}

test.afterEach(async ({ page }, info: TestInfo) => {
  const dir = process.env.RECORD_DIR;
  if (!dir || info.project.name !== "laptop") return;
  const v = page.video();
  if (!v) return;
  mkdirSync(dir, { recursive: true });
  await page.close();
  await v.saveAs(`${dir}/w2c-${info.title.split(":")[0].trim()}.webm`);
});
if (process.env.RECORD_DIR) test.use({ video: { mode: "on", size: { width: 1366, height: 900 } } });

test("vitals: log vitals and weight, see the usual-range check and the chart, remove a reading", async ({ page }) => {
  const ids = await member(page, "vitals", { horses: ["Sample Pepper"] });
  await page.goto(`/care/${ids["Sample Pepper"]}`);
  await expect(page.getByRole("heading", { name: "No vitals or weights for Sample Pepper yet" })).toBeVisible();
  await checkA11y(page, "vitals-empty");
  for (const [temp, pulse, weight, day] of [["100.2", "34", "1100", -14], ["103.4", "62", "1112", 0]] as const) {
    await page.getByRole("button", { name: "Log vitals or weight" }).first().click();
    const dlg = page.getByRole("dialog");
    const d = chicagoYmd(new Date(Date.now() + day * 86_400_000));
    await dlg.getByLabel("Day").fill(d);
    await dlg.getByLabel("Temperature", { exact: true }).fill(temp);
    await dlg.getByLabel("Pulse", { exact: true }).fill(pulse);
    await dlg.getByLabel("Weight", { exact: true }).fill(weight);
    await dlg.getByLabel("Body score").fill("5");
    await dlg.getByRole("button", { name: "Save reading" }).click();
    // Design row 162: after a save the sheet closes and the result shows as a short message at the top of the page.
    await expect(dlg).toBeHidden();
    const toast = page.getByTestId("vitals-toast");
    await expect(toast).toHaveText(/^Saved for Sample Pepper/);
    if (day === 0) {
      await expect(toast).toHaveText(/Call your vet now\..*Temperature 103\.4 °F is 103 or more/);
      await expect(toast).toHaveText(/Pulse 62 is over 60/);
    } else await expect(toast).toHaveText(/Everything you entered is in the usual range/);
  }
  await expect(page.getByRole("img", { name: /^Temperature: 2 readings, latest 103.4/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Weight: 2 readings, latest 1112/ })).toBeVisible();
  await expect(page.getByText(/Up 12 lb/)).toBeVisible();
  const latest = page.getByRole("list", { name: "Latest readings" });
  await expect(latest.getByText("Call your vet").first()).toBeVisible();
  await checkA11y(page, "vitals-chart");
  await page.reload();
  await expect(page.getByRole("img", { name: /^Pulse: 2 readings/ })).toBeVisible();
  // Bad input says why and saves nothing.
  await page.getByRole("button", { name: "Log vitals or weight" }).first().click();
  await page.getByRole("dialog").getByLabel("Pulse", { exact: true }).fill("400");
  await page.getByRole("dialog").getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByRole("dialog").getByText(/That pulse doesn't look right/)).toBeVisible();
  await page.keyboard.press("Escape");
  // Remove both readings: back to the empty state.
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: /^Remove the reading from/ }).first().click();
  await expect(page.getByRole("heading", { name: "No vitals or weights for Sample Pepper yet" })).toBeVisible();
});

test("medicine: start a plan, tick a dose, undo a skip, remove the plan", async ({ page }) => {
  const ids = await member(page, "meds", { horses: ["Sample Pepper"] });
  await page.goto(`/care/${ids["Sample Pepper"]}`);
  await expect(page.getByRole("heading", { name: "No medicine plans for Sample Pepper" })).toBeVisible();
  await page.getByRole("button", { name: "Start a medicine plan" }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Medicine").fill("Sample Bute paste");
  await dlg.getByLabel("Amount per dose").fill("1");
  await dlg.getByLabel("Unit").fill("g");
  await dlg.getByLabel("How", { exact: true }).selectOption("oral");
  await dlg.getByLabel("Number of doses").fill("3");
  await dlg.getByLabel("Hours apart").fill("12");
  await dlg.getByRole("button", { name: "Start plan" }).click();
  await expect(dlg.getByText(/^Started Sample Bute paste for Sample Pepper: 3 doses/)).toBeVisible();
  await page.keyboard.press("Escape");
  const plan = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Sample Bute paste" }) });
  await expect(plan.getByText("0 of 3 given")).toBeVisible();
  await expect(plan.getByText("1 g, by mouth, twice a day")).toBeVisible();
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  await checkA11y(page, "plan-started");
  await plan.getByRole("button", { name: "Given: dose 1 of Sample Bute paste" }).click();
  await plan.getByRole("button", { name: "Save as given" }).click();
  await expect(plan.getByText("1 of 3 given")).toBeVisible();
  await plan.getByRole("button", { name: "Skip: dose 2 of Sample Bute paste" }).click();
  await expect(plan.getByRole("button", { name: "Put back: dose 2 of Sample Bute paste" })).toBeVisible();
  await plan.getByRole("button", { name: "Put back: dose 2 of Sample Bute paste" }).click();
  await expect(plan.getByRole("button", { name: "Given: dose 2 of Sample Bute paste" })).toBeVisible();
  await page.reload();
  await expect(plan.getByText("1 of 3 given")).toBeVisible();
  // The given dose is on the horse's record (the report).
  await page.goto(`/care/${ids["Sample Pepper"]}/report`);
  await expect(page.getByRole("cell", { name: /Sample Bute paste/ }).first()).toBeVisible();
  await page.goto(`/care/${ids["Sample Pepper"]}`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove plan: Sample Bute paste" }).click();
  await expect(page.getByRole("heading", { name: "No medicine plans for Sample Pepper" })).toBeVisible();
});

test("laminitis: tick signs and risks, see the result change, always says not a diagnosis", async ({ page }) => {
  await member(page, "lam");
  await page.goto("/health/laminitis");
  await expect(page.getByRole("heading", { name: "Low risk from what you ticked" })).toBeVisible();
  await expect(page.getByText(/not a diagnosis/i).first()).toBeVisible();
  await checkA11y(page, "laminitis-low");
  await page.getByLabel("Cresty neck or fat pads").check();
  await page.getByLabel("Overweight (body score 7 or more of 9)").check();
  await expect(page.getByRole("heading", { name: "Higher risk: take steps now" })).toBeVisible();
  await page.getByLabel("Strong, pounding pulse").check();
  await expect(page.getByRole("heading", { name: "Call your vet now" })).toBeVisible();
  await expect(page.getByText("Do not give medicine unless your vet tells you to.")).toBeVisible();
  await checkA11y(page, "laminitis-now");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByRole("heading", { name: "Low risk from what you ticked" })).toBeVisible();
});

test("first aid: open the guide, read a topic, find sources and the call-now list", async ({ page }) => {
  await member(page, "aid");
  await page.goto("/health");
  await page.getByRole("link", { name: /Open first aid/ }).click();
  await expect(page).toHaveURL(/\/health\/first-aid$/);
  await expect(page.getByRole("heading", { name: "First aid for horses" })).toBeVisible();
  await checkA11y(page, "first-aid-index");
  await page.getByRole("link", { name: "Read: Colic", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Colic", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Call your vet now if" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Penn Vet New Bolton Center: colic/ })).toHaveAttribute("href", /^https:\/\/www\.vet\.upenn\.edu\//);
  await checkA11y(page, "first-aid-topic");
  await page.getByRole("link", { name: "All first aid guides" }).click();
  for (const t of ["Choke", "Heavy bleeding", "Heat stress", "When to call the vet"]) await expect(page.getByRole("link", { name: `Read: ${t}` })).toBeVisible();
  await page.goto("/health/first-aid/not-a-topic");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("alerts: see alerts for my state, change state, an admin adds and removes one", async ({ page }) => {
  await member(page, "alerts", { admin: true, state: "TX" });
  if (!MOCK) {
    await sql(`insert into horsegpt.outbreak_alerts (disease, state, county, reported_on, title, source_name, source_url) values
      ('Strangles', 'TX', 'Sample', current_date - 3, 'Strangles confirmed at a boarding barn', 'Sample State Animal Health Office', 'https://example.test/alerts/' || gen_random_uuid()),
      ('Strangles', 'OK', null, current_date - 3, 'Strangles reported at a show barn', 'Sample State Veterinarian', 'https://example.test/alerts/' || gen_random_uuid())`);
  } else {
    await fetch(`${MOCK}/__w2c?mode=normal&admin=1`);
  }
  await page.goto("/health/alerts");
  await expect(page.getByText(/Texas, your state/)).toBeVisible();
  const list = page.getByRole("list", { name: "Alerts for Texas" });
  await expect(list.getByRole("heading", { name: /^Strangles confirmed/ })).toBeVisible();
  await expect(list.getByRole("link", { name: "Read the report" }).first()).toHaveAttribute("href", /^https:\/\/example\.test\/alerts\//);
  // Oklahoma borders Texas, so its alert shows too, labeled with its own state. "This state only" hides it.
  await expect(list.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toBeVisible();
  await expect(list.getByText(/Last checked|not on file/).first()).toBeVisible();
  await page.goto("/health/alerts?near=0");
  await expect(page.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toHaveCount(0);
  await checkA11y(page, "alerts");
  await page.getByLabel("State", { exact: true }).first().selectOption("OK");
  await page.getByRole("button", { name: "Show alerts" }).click();
  await expect(page.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toBeVisible();
  // Admin adds one.
  const form = page.getByRole("form", { name: "Add an outbreak alert" });
  await form.getByLabel("Disease").fill("Equine influenza");
  await form.getByLabel("Headline").fill("Flu cases at a test arena (sample)");
  await form.getByLabel("Reported by").fill("Sample State Veterinarian");
  await form.getByLabel("Link to the report").fill(`https://example.test/alerts/flu-${Date.now()}`);
  await form.getByRole("button", { name: "Add alert" }).click();
  await expect(page.getByText("Added: Flu cases at a test arena (sample).")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Flu cases at a test arena (sample)" })).toBeVisible();
  await page.getByRole("button", { name: "Remove the alert: Flu cases at a test arena (sample)" }).click();
  await expect(page.getByRole("heading", { name: "Flu cases at a test arena (sample)" })).toHaveCount(0);
});

test("alerts: a member who is not an admin sees no add form", async ({ page }) => {
  await member(page, "alerts-plain", { state: "TX" });
  // The test above adds Texas alerts straight to the database; this one needs a state with none.
  if (!MOCK) await sql(`delete from horsegpt.outbreak_alerts where source_url like 'https://example.test/alerts/%'`);
  await page.goto("/health/alerts?state=TX");
  await expect(page.getByRole("heading", { name: /Add an alert/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /No alerts for Texas/ })).toBeVisible();
});

test("money: add an expense split across two horses, see the report, export CSV, import, remove", async ({ page }) => {
  await member(page, "money", { horses: ["Sample Pepper", "Sample Tuff"] });
  await page.goto("/money");
  await expect(page.getByRole("heading", { name: "No expenses in these dates" })).toBeVisible();
  await checkA11y(page, "money-empty");
  await page.getByRole("button", { name: "Add an expense" }).first().click();
  let dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount ($)").fill("120.50");
  await dlg.getByLabel("Category").selectOption("vet");
  await dlg.getByLabel("Paid to").fill("Sample Vet Clinic");
  await dlg.getByLabel("Sample Pepper").check();
  await dlg.getByLabel("Sample Tuff").check();
  await expect(dlg.getByLabel("Split equally")).toBeChecked();
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText(/Saved \$120\.50 for vet, split between Sample Pepper and Sample Tuff \(\$60\.25 and \$60\.25\)/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("money-total")).toHaveText("$120.50");
  const byHorse = page.getByRole("heading", { name: "By horse", exact: true }).locator("..");
  await expect(byHorse.getByText("$60.25")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "By category", exact: true }).first().locator("..").getByText("Vet")).toBeVisible();
  await expect(page.getByText("Split", { exact: true })).toBeVisible();
  await checkA11y(page, "money-report");
  // A second expense with parts that don't add up is refused, with the numbers in the message.
  await page.getByRole("button", { name: "Add an expense" }).first().click();
  dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount ($)").fill("100");
  await dlg.getByLabel("Category").selectOption("feed");
  await dlg.getByLabel("Sample Pepper").check();
  await dlg.getByLabel("Sample Tuff").check();
  await dlg.getByLabel("I'll set each horse's part").check();
  await dlg.getByLabel("Sample Pepper's part in dollars").fill("70");
  await dlg.getByLabel("Sample Tuff's part in dollars").fill("20");
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText(/The parts add up to \$90\.00, but the bill is \$100\.00/)).toBeVisible();
  await dlg.getByLabel("Sample Tuff's part in dollars").fill("30");
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText(/Saved \$100\.00 for feed, split between Sample Pepper and Sample Tuff \(\$70\.00 and \$30\.00\)/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("money-total")).toHaveText("$220.50");
  // Export: QuickBooks and Xero layouts and the full spreadsheet.
  const qb = await page.request.get("/money/export?layout=quickbooks");
  expect(qb.headers()["content-type"]).toContain("text/csv");
  const qbText = await qb.text();
  expect(qbText.split("\r\n")[0]).toBe("Date,Description,Amount");
  expect(qbText).toContain("Sample Vet Clinic - Vet - Sample Pepper and Sample Tuff,-120.50");
  expect(qbText).toContain(",-100.00");
  const xero = await (await page.request.get("/money/export?layout=xero")).text();
  expect(xero.split("\r\n")[0]).toBe("*Date,*Amount,Payee,Description,Reference,Check Number");
  const full = await (await page.request.get("/money/export?layout=full")).text();
  expect(full.trim().split("\r\n")).toHaveLength(5); // header + 2 horses x 2 expenses
  // Import a file (the full layout): the two horses' rows come in; the same file again adds nothing.
  await page.getByLabel("CSV file").setInputFiles({ name: "expenses.csv", mimeType: "text/csv", buffer: Buffer.from(
    "Date,Category,Horse,Amount,Vendor,Notes\n2026-01-05,Farrier,Sample Tuff,140.00,Sample Farrier Co,Reset\n2026-01-05,Farrier,Sample Tuff,140.00,Sample Farrier Co,Reset\nnot a date,Feed,,5,X,\n") });
  await page.getByRole("button", { name: "Import expenses" }).click();
  await expect(page.getByText(/Added 1 expense from the spreadsheet file\. 1 already on file, skipped\. 1 line skipped/)).toBeVisible();
  await page.getByRole("link", { name: "Everything" }).click();
  await expect(page.getByText("Farrier: Sample Farrier Co")).toBeVisible();
  // Remove it: two taps.
  await page.getByRole("button", { name: /^Remove Farrier \$140\.00/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove Farrier/ }).click();
  await expect(page.getByText("Farrier: Sample Farrier Co")).toHaveCount(0);
});

test("report: a horse's care report on a printable page and as CSV", async ({ page }) => {
  const ids = await member(page, "report", { horses: ["Sample Pepper"] });
  const id = ids["Sample Pepper"];
  await page.goto(`/care/${id}/report`);
  await expect(page.getByRole("heading", { name: "Sample Pepper: care report" })).toBeVisible();
  await expect(page.getByText(/^No records for Sample Pepper/)).toBeVisible();
  // Add a vitals record on the horse's page, then see it in the report.
  await page.goto(`/care/${id}`);
  await page.getByRole("button", { name: "Log vitals or weight" }).first().click();
  await page.getByRole("dialog").getByLabel("Temperature", { exact: true }).fill("100.4");
  await page.getByRole("dialog").getByLabel("Weight", { exact: true }).fill("1105");
  await page.getByRole("dialog").getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByTestId("vitals-toast")).toHaveText(/^Saved for Sample Pepper/); // sheet closes, message on top (row 162)
  await page.getByRole("link", { name: "Printable report" }).click();
  await expect(page).toHaveURL(new RegExp(`/care/${id}/report$`));
  const vitals = page.getByRole("region", { name: "Vitals and weight" });
  await expect(vitals.getByRole("cell", { name: "100.4", exact: true })).toBeVisible();
  await expect(vitals.getByRole("cell", { name: "1105", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await checkA11y(page, "report-print");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden(); // the screen controls are hidden when printing
  await expect(page.getByRole("table")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  const csv = await page.request.get(`/care/${id}/report/csv`);
  expect(csv.headers()["content-disposition"]).toContain("Sample-Pepper-care-report.csv");
  const text = await csv.text();
  expect(text.split("\r\n")[0]).toMatch(/^Section,Column 1,Column 2/);
  expect(text).toMatch(/\r\nVitals and weight,\d{4}-\d\d-\d\d,100\.4,,,1105,,\r\n/);
});
