import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// DealPapers: a contract from the library filled in, sent and signed by both sides, a printed copy, care plans, state signs and Admin's library.
// Runs against a local Supabase with every migration. Every step is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed, color, foal_year) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse', 'Bay', 2018) returning id", [owner]))[0].id;
const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });
const paperRow = async (id: string) => (await sql<{ status: string; owner_signed: string | null; other_signed: string | null; sent: boolean; off: boolean; hand: string | null; horse_uuid: string | null; body: string }>(
  "select status, owner_signed, other_signed, sent_at is not null sent, off_at is not null off, hand_signed_on::text hand, horse_uuid, body from horsegpt.dealpapers where id = $1", [id]))[0];
const planRow = async (id: string) => (await sql<{ guardian_id: string | null; answer: string | null; money_cents: number | null; care: string | null }>("select guardian_id, answer, money_cents::int, care from horsegpt.legal_care_plans where id = $1", [id]))[0];
const idIn = (page: Page) => page.url().split("/").pop()!;

const SALE = { maker_name: "Olive Sample", other_name: "Xavi Sample", horse: "Dusty, bay mare", price: "450000", sale_on: "2027-01-20", paid: "Check at pickup", known: "Cribs a little", state: "Texas" };
/** A paper or plan made the way the app does it, as that member. */
async function asMember(user: string, call: string, params: unknown[]): Promise<string> {
  const [r] = await sql<One>(`with me as materialized (select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, true) c) select ${call} as id from me`, [user, ...params]);
  return r.id;
}
const newPaper = (owner: string, horse: string | null) => asMember(owner, "horsegpt.paper_save(null, 'bill_of_sale', $2::uuid, $3::jsonb)", [horse, JSON.stringify(SALE)]);
const newPlan = (owner: string, horse: string) => asMember(owner, "horsegpt.care_plan_save($2::uuid, $3::jsonb)", [horse, JSON.stringify({ guardian_name: "Sam Sample", care: "Hay twice a day" })]);

async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  // A name of their own, so the member search finds just them.
  const last = `Sample${id.replace(/[^a-z]/g, "").slice(0, 6)}`;
  await sql("update horsegpt.accounts set first_name = 'Xavi', last_name = $2 where user_id = $1", [id, last]);
  return { ctx, page, id, last };
}
async function pick(page: Page, label: string, last: string) {
  await page.getByLabel(label).fill(last);
  await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click();
  await expect(page.getByRole("button", { name: "Change", exact: true })).toBeVisible();
}
const twice = async (page: Page, ...names: [string, string]) => { for (const name of names) await page.getByRole("button", { name, exact: true }).click(); };
/** Printed, only the paper, plan or sign is on the page. */
async function prints(page: Page, sheet: string, name: string) {
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("article", { name: sheet })).toBeVisible();
  for (const other of [page.getByRole("button", { name: /^Print this/, includeHidden: true }), page.getByRole("heading", { level: 1, includeHidden: true }), page.locator("header, nav"), page.getByRole("region", { name: "Add your cell number", includeHidden: true })]) if (await other.count()) await expect(other.first()).not.toBeVisible();
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  await page.emulateMedia({ media: null });
}
async function look(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("from a horse's page: fill a bill of sale, send it, change it, and both sides sign", async ({ page, browser }) => {
  const x = await other(browser, "paperbuyer");
  const me = await userId(await signUpMember(page, "papermaker")), horse = await newHorse(me);
  await page.goto("/deal-papers", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "DealPapers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No papers yet" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("not legal, tax or insurance advice");
  await expect(page.getByRole("list", { name: "Contracts" }).getByRole("listitem")).toHaveCount(10);
  await look(page, "papers-empty");

  await page.goto(`/horses/${horse}`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Start a paper" }).click();
  await expect(page).toHaveURL(new RegExp(`/deal-papers\\?horse=${horse}`));
  await page.getByRole("link", { name: "Bill of sale", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bill of sale" })).toBeVisible();
  await expect(page.getByLabel("Pick your horse")).toHaveValue(horse);
  await expect(page.getByLabel("The horse", { exact: true })).toHaveValue(/Sample Dusty Rose, called Dusty \(foaled 2018, Bay Quarter Horse mare\)/);
  await look(page, "paper-new");
  // A number that can't be read keeps everything that was typed.
  await page.getByLabel("Buyer: full legal name").fill("Xavi Sample");
  await page.getByLabel("Price ($)").fill("a lot");
  await page.getByRole("button", { name: "Save and read it" }).click();
  await expect(page.getByText("Write a dollar amount, like 1,250 or 1250.50, here:")).toBeVisible();
  await expect(page.getByLabel("Buyer: full legal name")).toHaveValue("Xavi Sample");
  await page.getByLabel("Price ($)").fill("4,500");
  await page.getByRole("button", { name: "Save and read it" }).click();
  await expect(page.getByRole("heading", { name: "Still to fill in" })).toBeVisible();
  const id = idIn(page);
  await expect(page.getByRole("article", { name: "The paper" })).toContainText("The seller has told the buyer about: __________.");
  await expect(page.getByRole("button", { name: "Send to read and sign" })).toHaveCount(0);
  await look(page, "paper-half-done");

  await page.getByRole("link", { name: "Finish the paper" }).click();
  await expect(page.getByLabel("Price ($)")).toHaveValue("4500");
  await page.getByLabel("Date of sale").fill("2027-01-20");
  await page.locator("[name=f_paid]").fill("Check at pickup");
  await page.locator("[name=f_known]").fill("Cribs a little");
  await page.getByLabel("State whose law applies").selectOption("Texas");
  await page.getByRole("button", { name: "Save and read it" }).click();
  const paper = page.getByRole("article", { name: "The paper" });
  await expect(paper).toContainText("$4,500.00");
  await expect(paper).toContainText("An attorney has not read this paper yet");
  expect(await paperRow(id)).toMatchObject({ status: "draft", sent: false, horse_uuid: horse });
  await look(page, "paper-ready");

  await pick(page, "Who signs with you", x.last);
  await page.getByRole("button", { name: "Send to read and sign" }).click();
  await expect.poll(async () => (await paperRow(id)).sent).toBe(true);
  await page.getByLabel("Type your first and last name").fill("Olive Sample");
  await twice(page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(id)).owner_signed).toBe("Olive Sample");
  await expect(page.getByText("Waiting for the other side")).toBeVisible();
  await look(page, "paper-sent");

  await x.page.goto("/deal-papers", { waitUntil: "networkidle" });
  await x.page.getByRole("list", { name: "Waiting for you to sign" }).getByRole("link").click();
  await expect(x.page.getByRole("article", { name: "The paper" })).toContainText("$4,500.00");
  await expect(x.page.getByText("Only they can change the words", { exact: false })).toBeVisible();
  await expect(x.page.getByRole("link", { name: "Change it" })).toHaveCount(0);
  await look(x.page, "paper-other-side");
  // A change takes the maker's name off, and the old page can't sign the old words.
  await page.getByRole("link", { name: "Change it" }).click();
  await expect(page.getByText("A change takes both names off", { exact: false })).toBeVisible();
  await page.getByLabel("Price ($)").fill("4,000");
  await page.getByRole("button", { name: "Save and read it" }).click();
  await expect(paper).toContainText("$4,000.00");
  expect((await paperRow(id)).owner_signed).toBeNull();
  await x.page.getByLabel("Type your first and last name").fill("Xavi Sample");
  await twice(x.page, "Sign", "Yes, sign it");
  await expect(x.page.getByText(/changed since you opened it/)).toBeVisible();
  expect((await paperRow(id)).other_signed).toBeNull();
  await x.page.reload({ waitUntil: "networkidle" });
  await x.page.getByLabel("Type your first and last name").fill("Xavi Sample");
  await twice(x.page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(id)).other_signed).toBe("Xavi Sample");
  await page.reload({ waitUntil: "networkidle" });
  await page.getByLabel("Type your first and last name").fill("Olive Sample");
  await twice(page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(id)).status).toBe("signed");
  await expect(page.getByText("Signed by both sides")).toBeVisible();
  await expect(page.getByRole("button", { name: "Call off this paper" })).toHaveCount(0);
  await look(page, "paper-signed");
  await prints(page, "The paper", "print-paper");
  await page.getByRole("link", { name: "Start a new one from this" }).click();
  await expect(page.getByLabel("Price ($)")).toHaveValue("4000");
  await page.goto("/deal-papers", { waitUntil: "networkidle" });
  await expect(page.getByRole("list", { name: "Signed", exact: true }).getByRole("listitem")).toHaveCount(1);
  await look(page, "papers-list");
  await x.ctx.close();
});

test("a printed copy is marked signed, a draft is deleted, a sent paper is called off, and nobody else opens one", async ({ page, browser }) => {
  const x = await other(browser, "paperstranger");
  const me = await userId(await signUpMember(page, "paperhand")), horse = await newHorse(me);
  const [hand, draft, sent] = [await newPaper(me, horse), await newPaper(me, null), await newPaper(me, null)];
  for (const p of [hand, draft, sent]) { await x.page.goto(`/deal-papers/${p}`, { waitUntil: "networkidle" }); await expect(x.page.getByRole("heading", { name: "Paper not found" })).toBeVisible(); await expect(x.page.getByText("$4,500.00")).toHaveCount(0); }
  await page.goto(`/deal-papers/${hand}`, { waitUntil: "networkidle" });
  await page.getByLabel("Day it was signed").fill(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10));
  await twice(page, "Mark as signed on paper", "Yes, both sides signed");
  await expect.poll(async () => (await paperRow(hand)).status).toBe("signed");
  await expect(page.getByText("Signed on paper", { exact: true })).toBeVisible();
  await look(page, "paper-by-hand");
  await page.goto(`/deal-papers/${draft}`, { waitUntil: "networkidle" });
  await twice(page, "Delete this draft", "Yes, delete it");
  await expect.poll(async () => (await sql("select 1 from horsegpt.dealpapers where id = $1", [draft])).length).toBe(0);
  await page.goto(`/deal-papers/${sent}`, { waitUntil: "networkidle" });
  await pick(page, "Who signs with you", x.last);
  await page.getByRole("button", { name: "Send to read and sign" }).click();
  await expect(page.getByRole("button", { name: "Call off this paper" })).toBeVisible();
  await twice(page, "Call off this paper", "Yes, call it off");
  await expect.poll(async () => (await paperRow(sent)).off).toBe(true);
  await x.page.goto(`/deal-papers/${sent}`, { waitUntil: "networkidle" });
  await expect(x.page.getByText("Called off")).toBeVisible();
  await expect(x.page.getByLabel("Type your first and last name")).toHaveCount(0);
  await x.ctx.close();
});

test("more papers than one page holds: older ones are a press away", async ({ page }) => {
  const me = await userId(await signUpMember(page, "manypapers"));
  await sql("insert into horsegpt.dealpapers (owner_id, kind, title, status, made_here, created_at) select $1, 'contract', 'Boarding ' || n, 'draft', true, now() - n * interval '1 minute' from generate_series(1, 103) n", [me]);
  await page.goto("/deal-papers", { waitUntil: "networkidle" });
  const list = page.getByRole("list", { name: "Not sent yet" }).getByRole("link");
  await expect(list).toHaveCount(100);
  await expect(page.getByRole("link", { name: "Newer papers" })).toHaveCount(0);
  await page.getByRole("link", { name: "Older papers" }).click();
  await expect(list).toHaveText(["Boarding 101", "Boarding 102", "Boarding 103"]);
  await expect(page.getByRole("link", { name: "Older papers" })).toHaveCount(0);
  await look(page, "papers-older");
  await page.getByRole("link", { name: "Newer papers" }).click();
  await expect(list).toHaveCount(100);
});

test("write a care plan, share it, get a yes, stop sharing and delete it", async ({ page, browser }) => {
  const x = await other(browser, "planfriend");
  const me = await userId(await signUpMember(page, "planwriter"));
  await page.goto("/deal-papers/care-plans", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No care plans yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to your horses" })).toBeVisible();
  const horse = await newHorse(me);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByLabel("Horse", { exact: true }).selectOption(horse);
  await page.getByLabel("Who takes the horse").fill("Xavi Sample");
  await page.getByLabel("Money set aside ($)").fill("plenty");
  await page.getByLabel("Daily care").fill("Hay twice a day");
  await look(page, "plans-new");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect(page.getByText("Write a dollar amount, like 1,250 or 1250.50, here:")).toBeVisible();
  await expect(page.getByLabel("Daily care")).toHaveValue("Hay twice a day");
  await page.getByLabel("Money set aside ($)").fill("2,500");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect(page.getByRole("article", { name: "The plan" })).toContainText("$2,500.00");
  const id = idIn(page);
  await x.page.goto(`/deal-papers/care-plans/${id}`, { waitUntil: "networkidle" });
  await expect(x.page.getByRole("heading", { name: "Plan not found" })).toBeVisible();
  await pick(page, "The person who takes the horse", x.last);
  await page.getByRole("button", { name: "Share this plan" }).click();
  await expect.poll(async () => (await planRow(id)).guardian_id).toBe(x.id);
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  await look(page, "plan-shared");
  await prints(page, "The plan", "print-plan");
  await x.page.goto("/deal-papers/care-plans", { waitUntil: "networkidle" });
  await x.page.getByRole("list", { name: "Shared with you" }).getByRole("link").click();
  await expect(x.page.getByRole("article", { name: "The plan" })).toContainText("Hay twice a day");
  await look(x.page, "plan-guardian");
  await twice(x.page, "Yes, I'll take the horse", "Yes, tell them");
  await expect.poll(async () => (await planRow(id)).answer).toBe("yes");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("They said yes")).toBeVisible();
  await page.getByText("Change the plan", { exact: true }).click();
  await expect(page.getByText("the person named is told and answers again")).toBeVisible();
  await page.getByLabel("Daily care").fill("Hay three times a day");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect.poll(async () => (await planRow(id)).care).toBe("Hay three times a day");
  // the yes was to the old words, so the plan waits for a new one
  expect((await planRow(id)).answer).toBeNull();
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  await x.page.reload({ waitUntil: "networkidle" });
  await expect(x.page.getByRole("article", { name: "The plan" })).toContainText("Hay three times a day");
  await expect(x.page.getByRole("button", { name: "Yes, I'll take the horse" })).toBeVisible();
  await twice(page, "Stop sharing", "Yes, stop sharing");
  await expect.poll(async () => (await planRow(id)).guardian_id).toBeNull();
  await x.page.reload({ waitUntil: "networkidle" });
  await expect(x.page.getByRole("heading", { name: "Plan not found" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share this plan" })).toBeVisible();
  await twice(page, "Delete this plan", "Yes, delete it");
  await expect(page).toHaveURL(/\/care-plans$/);
  expect(await sql("select 1 from horsegpt.legal_care_plans where id = $1", [id])).toHaveLength(0);
  await x.ctx.close();
});

test("state signs: the checked words print, a state without them says so, and never that no sign is needed", async ({ page }) => {
  await signUpMember(page, "signs");
  await page.goto("/deal-papers/signs?state=PA", { waitUntil: "networkidle" });
  await expect(page.getByRole("article", { name: "The sign for Pennsylvania" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print this sign" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read the law" })).toHaveAttribute("href", /^https:/);
  await look(page, "sign-pa");
  await prints(page, "The sign for Pennsylvania", "print-sign");
  await page.getByRole("combobox").selectOption("TX");
  await expect(page).toHaveURL(/state=TX/);
  await expect(page.getByText("so there is nothing to print", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print this sign" })).toHaveCount(0);
  await look(page, "sign-tx");
  await page.goto("/deal-papers/signs?state=CA", { waitUntil: "networkidle" });
  await expect(page.getByText("We haven't found one.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/no sign (is )?(required|needed)|don.t need a sign/i);
});

test("under 18: no forms to start a paper or a plan, and no link on the horse", async ({ page }) => {
  const me = await userId(await signUpMember(page, "paperteen")), horse = await newHorse(me);
  // Members can't change their own age group, so the test sets it with that guard off, as the other child tests do.
  await sql(`set session_replication_role = replica; update horsegpt.accounts set age_group = '13_17', is_18_plus = false where user_id = '${me}'; set session_replication_role = origin;`);
  for (const path of ["/deal-papers", "/deal-papers/new/bill_of_sale", "/deal-papers/care-plans"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Papers are for adults" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);
  }
  await page.goto(`/horses/${horse}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: "Edit horse" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a paper" })).toHaveCount(0);
});

test("an admin changes a contract with a reason, and a member can't open that page", async ({ page }) => {
  const me = await userId(await signUpMember(page, "paperadmin"));
  await page.goto("/admin/legal-papers", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Legal papers" })).toHaveCount(0);
  await sql("insert into horsegpt.admins (user_id) values ($1)", [me]);
  const [was] = await sql<{ summary: string }>("select summary from horsegpt.legal_templates where key = 'adoption'");
  try {
    await openUntil(page, "/admin/legal-papers", () => expect(page.getByRole("heading", { level: 1, name: "Legal papers" })).toBeVisible({ timeout: 2_000 }));
    await look(page, "papers-admin");
    const row = page.getByRole("list", { name: "Contracts" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Adoption agreement" }) });
    await expect(row.getByText("Draft wording", { exact: true })).toBeVisible();
    await row.getByText("Change it").click();
    const form = page.getByRole("form", { name: "Change Adoption agreement" });
    const body = await form.getByLabel("Wording", { exact: true }).inputValue();
    await form.getByLabel("What it's for").fill("Sample words for the test");
    await form.getByLabel("Wording", { exact: true }).fill(`${body} {nobody}`);
    await form.getByLabel("Why").fill("Sample reason for the test");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText("The wording has a blank the form doesn't ask for:")).toBeVisible();
    await expect(form.getByLabel("What it's for")).toHaveValue("Sample words for the test");
    await form.getByLabel("Wording", { exact: true }).fill(body);
    await form.getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => (await sql<{ summary: string }>("select summary from horsegpt.legal_templates where key = 'adoption'"))[0].summary).toBe("Sample words for the test");
    expect((await sql("select 1 from horsegpt.audit_log where actor = $1 and reason = 'Sample reason for the test'", [me])).length).toBeGreaterThan(0);
  } finally {
    await sql("update horsegpt.legal_templates set summary = $1 where key = 'adoption'", [was.summary]);
    await sql("delete from horsegpt.admins where user_id = $1", [me]);
  }
});

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));

test("the DealPapers screens show in Spanish", async ({ page, context, baseURL }) => {
  const me = await userId(await signUpMember(page, "paperes")), horse = await newHorse(me);
  const [paper, plan] = [await newPaper(me, horse), await newPlan(me, horse)];
  const paths = ["/deal-papers", "/deal-papers/new/boarding", `/deal-papers/${paper}`, `/deal-papers/${paper}/edit`, "/deal-papers/care-plans", `/deal-papers/care-plans/${plan}`, "/deal-papers/signs?state=PA", "/deal-papers/signs?state=TX"];
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const left: string[] = [];
  for (const path of paths) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("note")).toHaveText(ES["This is not legal, tax or insurance advice. These papers are starting points. Have an attorney in your state read a paper before you count on it."]);
    // Nothing the list knows may still read in English.
    const words = await page.locator("main h1, main h2, main button, main label, main dt, main option, main p, main p > span, main li, main summary, main a").allInnerTexts();
    for (const w of new Set(words.map((t) => t.replace(/\s+/g, " ").trim()))) if (ES[w] && ES[w] !== w) left.push(`${path}: "${w}"`);
  }
  await page.goto("/deal-papers/new/boarding", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: ES["Boarding agreement"] })).toBeVisible();
  await look(page, "paper-es");
  expect(left).toEqual([]);
});

test("switched off by Admin: starting stops, and what was saved still opens", async ({ page }) => {
  const me = await userId(await signUpMember(page, "paperoff")), horse = await newHorse(me);
  const paper = await newPaper(me, horse);
  const off = (path: string, name: string) => openUntil(page, path, () => expect(page.getByRole("heading", { name: `${name} is off right now` })).toBeVisible({ timeout: 2_000 }));
  const parts = ["papers_library", "papers_care_plans", "papers_state_signs"];
  try { for (const p of parts) await setSwitch(p, false);
    await off("/deal-papers/new/boarding", "The contract library");
    await off("/deal-papers/care-plans", "Writing care plans");
    await off("/deal-papers/signs", "The state signs page");
    await page.goto(`/deal-papers/${paper}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("article", { name: "The paper" })).toContainText("$4,500.00");
  } finally { for (const p of parts) await setSwitch(p, true); }
  await openUntil(page, "/deal-papers", () => expect(page.getByRole("list", { name: "Contracts" })).toBeVisible({ timeout: 2_000 }));
});
