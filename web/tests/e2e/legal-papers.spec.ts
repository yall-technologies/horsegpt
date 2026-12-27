import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { signUpMember, sql } from "./helpers";
import { idIn, look, newHorse, newPaper, newPlan, openUntil, other, paperRow, pick, prints, setSwitch, twice, userId } from "./legal-papers-helpers";

// DealPapers: a contract from the library filled in, sent and signed by both sides, a printed copy, state signs and Admin's library. Care plans: legal-care-plans.spec.ts.
// Runs against a local Supabase with every migration. Every step is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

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
