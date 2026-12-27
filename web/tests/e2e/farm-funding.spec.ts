import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, signUpMember, sql } from "./helpers";

// FarmFund: programs and their questions, an application with its packet, losses with photos, loans, and Admin's program list.
// Runs against a local Supabase with every migration.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse') returning id", [owner]))[0].id;
const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const closeSheet = async (page: Page, name: string) => { if (await sheet(page, name).isVisible()) await sheet(page, name).getByRole("button", { name: "Close" }).click(); };
const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });
const newLoan = async (owner: string) => {
  const [l] = await sql<One>("insert into horsegpt.fund_loans (created_by, name, lender, owed_cents, rate_pct) values ($1, 'Sample tractor loan', 'Sample Farm Credit', 200000, 6) returning id", [owner]);
  await sql("insert into horsegpt.fund_loan_payments (loan_id, created_by, n, due_on, interest_cents, principal_cents, left_cents) values ($1, $2, 1, $3, 1000, 100000, 100000), ($1, $2, 2, $4, 500, 100000, 0)", [l.id, owner, day(5), day(35)]);
  return l.id;
};
const newApplication = async (owner: string) => (await sql<One>("insert into horsegpt.fund_applications (created_by, name, due_on, applicant, statement, parts) values ($1, 'Sample barn grant', $2, 'Sample Farm', 'New roof for the hay barn.', '{owns,year,stock,land,losses,loans,results}') returning id", [owner, day(30)]))[0].id;
const newLoss = async (owner: string) => (await sql<One>("insert into horsegpt.fund_losses (created_by, kind, cause, happened_on, what, worth_cents) values ($1, 'feed', 'flood', $2, 'Sample hay stack', 120000) returning id", [owner, day(-3)]))[0].id;

async function look(page: Page, name: string) {
  await checkA11y(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(1);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("find a program, answer its questions, start an application and get its packet ready", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fund"));
  await newHorse(me);
  await sql("insert into horsegpt.money_assets (created_by, side, kind, name, value_cents) values ($1, 'own', 'land', 'Sample home place', 25000000), ($1, 'owe', 'loan', 'Sample truck note', 1500000)", [me]);
  await page.goto("/fund", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "FarmFund" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No applications yet" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("does not lend money");
  await look(page, "fund-empty");
  await page.getByRole("link", { name: "See the programs" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Programs" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Programs" }).getByRole("listitem")).toHaveCount(14);
  await look(page, "fund-programs");
  await page.getByLabel("Kind of help").selectOption("disaster");
  await page.getByRole("button", { name: "Show these" }).click();
  await expect(page).toHaveURL(/kind=disaster/);
  await expect(page.getByRole("list", { name: "Programs" }).getByRole("listitem")).toHaveCount(3);

  await page.goto("/fund/programs/fsa_operating", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Direct operating loan" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Official page" })).toHaveAttribute("href", /^https:/);
  const fit = page.getByRole("region", { name: "Could it fit you?" });
  await expect(fit.getByText("Not answered yet")).toBeVisible();
  const [{ questions }] = await sql<{ questions: { ask: string; want: "yes" | "no"; why: string }[] }>("select questions from horsegpt.fund_programs where program_key = 'fsa_operating'");
  const say = (q: { ask: string }, yes: boolean) => fit.getByRole("group", { name: q.ask }).getByLabel(yes ? "Yes" : "No", { exact: true }).check();
  for (const q of questions) await say(q, q.want === "yes");
  await fit.getByRole("button", { name: "Save my answers" }).click();
  await expect(fit.getByText("May fit you")).toBeVisible();
  await say(questions[0], questions[0].want !== "yes");
  await fit.getByRole("button", { name: "Save my answers" }).click();
  await expect(fit.getByText("May not fit")).toBeVisible();
  await expect(fit.getByText(questions[0].why)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/you qualify|you are eligible/i);
  await look(page, "fund-program");

  const start = page.getByRole("form", { name: "Start an application" });
  await start.getByLabel("Last day to apply").fill(day(40));
  await start.getByRole("button", { name: "Start my application" }).click();
  await page.getByRole("region", { name: "Your application" }).getByRole("link", { name: "Direct operating loan" }).click();
  await expect(page).toHaveURL(/\/fund\/applications\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  expect(await sql("select 1 from horsegpt.calendar_events where source_table = 'fund_applications' and source_id = $1 and status = 'open'", [id])).toHaveLength(1);
  const papers = page.getByRole("region", { name: "Papers", exact: true });
  await papers.getByRole("button", { name: /^Mark ready/ }).first().click();
  await expect(papers.getByText("Ready", { exact: true })).toHaveCount(1);
  await papers.getByText("Add a paper", { exact: true }).first().click();
  await papers.getByLabel("Another paper you need").fill("Sample tax return");
  await papers.getByRole("button", { name: "Add paper" }).click();
  await expect(papers.getByText("Sample tax return", { exact: true })).toBeVisible();
  await page.getByText("What goes in the packet", { exact: true }).first().click();
  const pick = page.getByRole("form", { name: "What goes in the packet" });
  await pick.getByLabel("Who is applying").fill("Sample Farm");
  await pick.getByLabel("Your plan, or why you are asking").fill("Feed and fence for the spring.");
  await pick.getByLabel("Your horses", { exact: true }).check();
  await pick.getByLabel("Your land and buildings").check();
  await pick.getByRole("button", { name: "Save packet" }).click();
  const packet = page.getByRole("region", { name: "Application packet" });
  for (const text of ["Sample Farm", "Feed and fence for the spring.", "Sample Dusty Rose"]) await expect(packet.getByText(text, { exact: true })).toBeVisible();
  await expect(packet.getByText("Sample home place").first()).toBeVisible();
  await expect(packet.getByText("didn't load")).toHaveCount(0);
  await look(page, "fund-application");

  await page.getByRole("button", { name: /^Change application/ }).click();
  const fix = sheet(page, "Change this application");
  await fix.getByLabel("Where it stands").selectOption("sent");
  await fix.getByLabel("Amount you ask for ($)").fill("50,000");
  await fix.getByLabel("Notes, not in the packet").fill("Call Sam on Monday");
  await fix.getByRole("button", { name: "Save changes" }).click();
  await expect(fix.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this application");
  await expect(packet.getByText("Call Sam on Monday")).toHaveCount(0);
  expect(await sql("select status, asked_cents::int, sent_on is not null sent from horsegpt.fund_applications where id = $1", [id])).toEqual([{ status: "sent", asked_cents: 5_000_000, sent: true }]);
  expect(await sql("select 1 from horsegpt.calendar_events where source_table = 'fund_applications' and source_id = $1 and status = 'open'", [id])).toHaveLength(0);
  await page.getByRole("button", { name: /^Remove: / }).click();
  await page.getByRole("button", { name: /^Tap again to remove it/ }).click();
  await expect(page.getByRole("heading", { name: "No applications yet" })).toBeVisible();
});

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("log a loss with a photo, see its last day, change it and remove it with its photo", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fundloss")), horse = await newHorse(me);
  await page.goto("/fund/losses", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No losses logged" })).toBeVisible();
  await page.getByRole("button", { name: "Log a loss" }).click();
  const add = sheet(page, "Log a loss");
  await add.getByLabel("What kind").selectOption("livestock");
  await add.getByLabel("What caused it").selectOption("lightning");
  await add.getByLabel("Day it happened").fill(day(-2));
  await add.getByLabel("What was lost").fill("Sample mare under the oak");
  await add.getByLabel("Horse", { exact: true }).selectOption(horse);
  await add.getByLabel("What it was worth ($)").fill("4,500");
  await add.getByLabel("Program you may report it to").selectOption({ label: "Livestock Indemnity Program (LIP)" });
  await look(page, "fund-loss-add");
  await add.getByRole("button", { name: "Log loss" }).click();
  await expect(page.getByRole("link", { name: "Sample mare under the oak" })).toBeVisible();
  await closeSheet(page, "Log a loss");
  const due = `${Number(day(-2).slice(0, 4)) + 1}-03-01`;
  expect(await sql("select (starts_at at time zone 'UTC')::date::text d from horsegpt.calendar_events where source_table = 'fund_losses' and created_by = $1 and status = 'open'", [me])).toEqual([{ d: due }]);
  await look(page, "fund-losses");
  await page.getByRole("link", { name: "Sample mare under the oak" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Loss" })).toBeVisible();
  await expect(page.getByText("Report it by")).toBeVisible();
  const photos = page.getByRole("region", { name: "Photos and papers" });
  await photos.getByLabel("Photos or papers").setInputFiles({ name: "oak.png", mimeType: "image/png", buffer: PNG });
  await photos.getByRole("button", { name: "Add photos" }).click();
  await expect(photos.getByRole("link", { name: "oak.png" })).toHaveAttribute("href", /token=/);
  const [file] = await sql<{ file_path: string }>("select file_path from horsegpt.fund_loss_photos where created_by = $1", [me]);
  await look(page, "fund-loss");

  await page.getByRole("button", { name: "Change this loss" }).click();
  const change = sheet(page, "Change this loss");
  await expect(change.getByLabel("What it was worth ($)")).toHaveValue(/4,?500/);
  await change.getByLabel("Day you told the office").fill(day(0));
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this loss");
  await expect(page.getByText("You told the office")).toBeVisible();
  await page.getByRole("button", { name: /^Remove: Sample mare/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove it and its photos/ }).click();
  await expect(page.getByRole("heading", { name: "No losses logged" })).toBeVisible();
  expect(await sql("select 1 from storage.objects where bucket_id = 'records' and name = $1", [file.file_path])).toHaveLength(0);
});

test("add a loan, mark a payment, take it back, and its debt and interest follow in Money", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fundloan"));
  await page.goto("/fund/loans", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No loans yet" })).toBeVisible();
  await page.getByRole("button", { name: "Add a loan" }).click();
  const add = sheet(page, "Add a loan");
  await add.getByLabel("Name of the loan").fill("Sample tractor loan");
  await add.getByLabel("Who you owe").fill("Sample Farm Credit");
  await add.getByLabel("Still owed today ($)").fill("12,000");
  await add.getByLabel("Interest for a year (%)").fill("6");
  await add.getByLabel("Payments left").fill("24");
  await add.getByLabel("Day of the next payment").fill(day(10));
  await look(page, "fund-loan-add");
  await add.getByRole("button", { name: "Add loan" }).click();
  await expect(page.getByRole("link", { name: "Sample tractor loan" })).toBeVisible();
  await closeSheet(page, "Add a loan");
  await look(page, "fund-loans");
  await page.getByRole("link", { name: "Sample tractor loan" }).click();
  const next = page.getByRole("region", { name: "Next payment" });
  await expect(next.getByText("$60.00")).toBeVisible();
  await look(page, "fund-loan");
  const books = () => sql("select l.owed_cents::int owed, a.value_cents::int debt, (select coalesce(sum(e.amount_cents), 0)::int from horsegpt.expenses e where e.created_by = $1 and e.source_table = 'fund_loan_payments') interest from horsegpt.fund_loans l join horsegpt.money_assets a on a.id = l.asset_id where l.created_by = $1", [me]);
  const before = await books();
  expect(before).toEqual([{ owed: 1_200_000, debt: 1_200_000, interest: 0 }]);
  await next.getByLabel("How it was paid").selectOption("check");
  await next.getByRole("button", { name: "Mark it paid" }).click();
  await expect(next.getByText("Last one marked paid")).toBeVisible();
  const [paid] = await books() as { owed: number; debt: number; interest: number }[];
  expect([paid.owed < 1_200_000, paid.debt === paid.owed, paid.interest]).toEqual([true, true, 6000]);
  await next.getByRole("button", { name: /^Take it back/ }).click();
  await next.getByRole("button", { name: /^Tap again to take it back/ }).click();
  await expect(next.getByText("Last one marked paid")).toHaveCount(0);
  expect(await books()).toEqual(before);
  // What is coming up shows on the first page.
  await page.goto("/fund", { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Coming up" }).getByText("Loan payment")).toBeVisible();
});

test("someone else's application, loss and loan don't open", async ({ page }) => {
  const owner = await userId(await signUpMember(page, "fundowner"));
  const paths = [`/fund/applications/${await newApplication(owner)}`, `/fund/losses/${await newLoss(owner)}`, `/fund/loans/${await newLoan(owner)}`];
  for (const path of paths) { await page.goto(path, { waitUntil: "networkidle" }); await expect(page.locator("main").getByText(/^Sample (barn|hay|tractor)/).first()).toBeVisible(); }
  await page.context().clearCookies();
  await signUpMember(page, "fundother");
  for (const path of paths) { await page.goto(path, { waitUntil: "networkidle" }); await expect(page.getByText(/Sample (barn|hay|tractor)/)).toHaveCount(0); }
});

test("an admin changes a program with a reason, and a member can't open that page", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fundadmin"));
  await page.goto("/admin/fund-programs", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Farm programs" })).toHaveCount(0);
  await sql("insert into horsegpt.admins (user_id) values ($1)", [me]);
  const key = `sample_${me.slice(0, 8)}`;
  try {
    await openUntil(page, "/admin/fund-programs", () => expect(page.getByRole("heading", { level: 1, name: "Farm programs" })).toBeVisible({ timeout: 2_000 }));
    await look(page, "fund-admin");
    await page.getByText("Add a program", { exact: true }).first().click();
    const form = page.getByRole("form", { name: "Add a program" });
    await form.getByLabel("Short key").fill(key);
    await form.getByLabel("Name", { exact: true }).fill("Sample hay grant");
    await form.getByLabel("Who runs it").fill("Sample office");
    await form.getByLabel("What it pays for").fill("Sample words.");
    await form.getByLabel("Official page").fill("https://example.com/");
    await form.getByLabel("Page these facts were read on").fill("https://example.com/facts");
    await form.getByLabel("Questions").fill("own | Do you own the land? | maybe | It has to be yours.");
    await form.getByLabel("Reason (saved in the audit log)").fill("Sample reason for the test");
    await form.getByRole("button", { name: "Save program" }).click();
    await expect(form.getByText("Question line 1 needs", { exact: false })).toBeVisible();
    await expect(form.getByLabel("Name", { exact: true })).toHaveValue("Sample hay grant");
    await form.getByLabel("Questions").fill("own | Do you own the land? | yes | It has to be yours.");
    await look(page, "fund-admin-add");
    await form.getByRole("button", { name: "Save program" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Sample hay grant" })).toBeVisible();
    expect(await sql("select questions from horsegpt.fund_programs where program_key = $1", [key])).toEqual([{ questions: [{ key: "own", ask: "Do you own the land?", want: "yes", why: "It has to be yours." }] }]);
    expect(await sql("select 1 from horsegpt.audit_log where action = 'fund_program.save' and target_id = (select id::text from horsegpt.fund_programs where program_key = $1)", [key])).toHaveLength(1);
  } finally {
    await sql("delete from horsegpt.fund_programs where program_key = $1", [key]);
    await sql("delete from horsegpt.admins where user_id = $1", [me]);
  }
});

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));

test("the FarmFund screens show in Spanish", async ({ page, context, baseURL }) => {
  const me = await userId(await signUpMember(page, "fundes"));
  const paths = ["/fund", "/fund/programs", "/fund/programs/usda_lip", "/fund/losses", "/fund/loans", `/fund/applications/${await newApplication(me)}`, `/fund/losses/${await newLoss(me)}`, `/fund/loans/${await newLoan(me)}`];
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const left: string[] = [];
  const read = async (path: string) => {
    // Nothing the list knows may still read in English.
    const words = await page.locator("main h1, main h2, main h3 span, main button, main label, main legend, main dt, main option, main p, main p > span, main li").allInnerTexts();
    for (const w of new Set(words.map((t) => t.replace(/\s+/g, " ").trim()))) if (ES[w] && ES[w] !== w) left.push(`${path}: "${w}"`);
  };
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("h1:visible").first()).toBeVisible();
    await expect(page.locator('nav a[href^="/fund/losses"], a[href^="/fund"]').first()).toBeVisible();
    await read(path);
  }
  await page.goto("/fund/losses", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: ES.Losses })).toBeVisible();
  await page.getByRole("button", { name: ES["Log a loss"] }).click();
  await expect(page.getByRole("dialog").getByText(ES["What was lost"])).toBeVisible();
  await read("log a loss");
  await look(page, "fund-es");
  expect(left).toEqual([]);
});

test("switched off by Admin: every FarmFund screen says so", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fundoff"));
  await newApplication(me);
  await setSwitch("app_farmfund", false);
  try {
    for (const path of ["/fund", "/fund/programs", "/fund/losses", "/fund/loans"]) await openUntil(page, path, () => expect(page.getByRole("heading", { name: "FarmFund is off right now" })).toBeVisible({ timeout: 2_000 }));
    await expect(page.getByText("Sample barn grant")).toHaveCount(0);
  } finally { await setSwitch("app_farmfund", true); }
  await openUntil(page, "/fund", () => expect(page.getByRole("link", { name: "Sample barn grant" }).first()).toBeVisible({ timeout: 2_000 }));
});
