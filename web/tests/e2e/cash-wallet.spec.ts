// Yalls Cash from start to finish: one member asks, the other answers, a bill is split, staff see it. Real screens, real database.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { SEED_MEMBER, seedTestMember } from "../fixtures/seed";
import { checkA11y, sql } from "./helpers";

const CASEY = { ...SEED_MEMBER, email: "cash.casey@example.test", first: "Casey", last: "Walletson" };
const JORDAN = { ...SEED_MEMBER, email: "cash.jordan@example.test", first: "Jordan", last: "Walletson" };
const DREW = { ...SEED_MEMBER, email: "cash.drew@example.test", first: "Drew", last: "Walletson" };
const STAFF = { ...SEED_MEMBER, email: "cash.staff@example.test", first: "Morgan", last: "Sample" };
const ids: Record<string, { id: string; handle: string }> = {};

async function signedIn(browser: Browser, who: typeof SEED_MEMBER, baseURL: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto("/sign-in?method=email&next=%2Fwallet");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Yalls Cash", level: 1 })).toBeVisible();
  return page;
}

const pick = async (page: Page, first: string) => {
  await page.getByPlaceholder("Start typing a name").fill(first);
  await page.getByRole("list", { name: "Members found" }).getByRole("button", { name: new RegExp(`${first} W\\.`) }).click();
};
const twice = async (page: Page, name: string, again: string) => {
  await page.getByRole("button", { name }).click();
  await page.getByRole("button", { name: again }).click();
};

test.beforeAll(async () => {
  for (const m of [CASEY, JORDAN, DREW, STAFF]) {
    const { userId } = await seedTestMember(m);
    const [{ handle }] = await sql<{ handle: string }>("select public_handle as handle from horsegpt.accounts where user_id = $1", [userId]);
    ids[m.first] = { id: userId, handle };
  }
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [ids.Morgan!.id]);
  await sql("delete from horsegpt.cash_requests where asker_id = any($1)", [Object.values(ids).map((x) => x.id)]);
  await sql("delete from horsegpt.cash_splits where owner_id = any($1)", [Object.values(ids).map((x) => x.id)]);
});

test("ask for money, say no, mark one paid", async ({ browser, baseURL }) => {
  const casey = await signedIn(browser, CASEY, baseURL!);
  await expect(casey.getByText("Not open yet")).toBeVisible();
  await expect(casey.getByText("No history yet")).toBeVisible();
  await expect(casey.getByText(/USDC|Gate 2|dual-key|W-9|telemetry/i)).toHaveCount(0);
  await checkA11y(casey, "Yalls Cash");

  await casey.getByRole("link", { name: "Request", exact: true }).click();
  await pick(casey, "Jordan");
  await casey.getByLabel("How much?").fill("5000");
  await casey.getByLabel(/What it.s for/).fill("Hay for March");
  await casey.getByRole("button", { name: /^Ask for \$/ }).click();
  await expect(casey.getByText("The most you can put here is $1,000.00.")).toBeVisible();
  await expect(casey.getByLabel(/What it.s for/)).toHaveValue("Hay for March");
  await casey.getByLabel("How much?").fill("45.50");
  await checkA11y(casey, "Yalls Cash");
  await casey.getByRole("button", { name: "Ask for $45.50" }).click();
  await expect(casey.getByText("Your request was sent.")).toBeVisible();
  await casey.goto(`/wallet/request?to=${ids.Jordan!.handle}`);
  await expect(casey.getByText("Jordan W.")).toBeVisible();
  await casey.getByLabel("How much?").fill("20");
  await casey.getByRole("button", { name: "Ask for $20.00" }).click();
  await expect(casey.getByText("Your request was sent.")).toBeVisible();

  const jordan = await signedIn(browser, JORDAN, baseURL!);
  await expect(jordan.getByText("Casey W. asked you")).toHaveCount(2);
  await expect(jordan.getByText("Hay for March")).toBeVisible();
  await expect(jordan.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  const twenty = jordan.getByRole("listitem").filter({ hasText: "$20.00" }).last();
  await twenty.getByRole("button", { name: "Say no" }).click();
  await twenty.getByRole("button", { name: "Tap again to say no" }).click();
  await expect(jordan.getByRole("region", { name: "History" }).getByText("Said no")).toBeVisible();

  await casey.getByRole("link", { name: "Back to Yalls Cash" }).first().click();
  await expect(casey.getByText(/You can remind them/)).toBeVisible();
  await sql("update horsegpt.cash_requests set created_at = now() - interval '3 days' where asker_id = $1 and status = 'open'", [ids.Casey!.id]);
  await casey.reload();
  await casey.getByRole("button", { name: "Remind" }).click();
  await expect(casey.getByText("They got a reminder.")).toBeVisible();
  await twice(casey, "They paid me", "Tap again: they paid");
  await expect(casey.getByText("Nobody is waiting on anybody")).toBeVisible();
  await expect(casey.getByRole("region", { name: "History" }).getByText("Paid another way")).toBeVisible();
  const told = await sql<{ title: string }>("select title from horsegpt.notifications where user_id = $1", [ids.Jordan!.id]);
  expect(told.map((t) => t.title).join(" | ")).toContain("Casey W. asked you for $45.50");
});

test("split a bill, change one share, call one off", async ({ browser, baseURL }) => {
  const casey = await signedIn(browser, CASEY, baseURL!);
  await casey.getByRole("link", { name: "Split", exact: true }).click();
  await casey.getByLabel("How much was the bill?").fill("90");
  await pick(casey, "Jordan");
  await pick(casey, "Drew");
  await expect(casey.getByText("You're asking for $60.00 of $90.00. Your share is $30.00.")).toBeVisible();
  await casey.getByLabel("Jordan W.'s share").fill("80");
  await expect(casey.getByText(/more than the bill/)).toBeVisible();
  await expect(casey.getByRole("button", { name: "Ask 2 people" })).toBeDisabled();
  await casey.getByLabel("Jordan W.'s share").fill("40");
  await checkA11y(casey, "Yalls Cash");
  await casey.getByRole("button", { name: "Ask 2 people" }).click();
  await expect(casey.getByText("2 requests were sent.")).toBeVisible();
  await casey.getByRole("link", { name: "Back to Yalls Cash" }).last().click();
  await expect(casey.getByText("Split of $90.00")).toBeVisible();
  await expect(casey.getByText("$0.00 of $70.00 paid back")).toBeVisible();
  const drews = casey.getByRole("listitem").filter({ hasText: "You asked Drew W." }).last();
  await drews.getByRole("button", { name: "Call it off" }).click();
  await drews.getByRole("button", { name: "Tap again to call it off" }).click();
  await expect(drews.getByText("Called off", { exact: true })).toBeVisible();
});

test("sending says plainly that it isn't open, and the old pay screen leads here", async ({ browser, baseURL }) => {
  const casey = await signedIn(browser, CASEY, baseURL!);
  await casey.goto(`/wallet/send?to=${ids.Drew!.handle}`);
  await expect(casey.getByRole("heading", { name: "Sending isn't turned on yet" })).toBeVisible();
  await casey.getByRole("link", { name: "Ask for money instead" }).click();
  await expect(casey.getByText("Drew W.")).toBeVisible();
  await casey.goto("/wallet/request?to=nobody-by-this-name");
  await expect(casey.getByText(/can't be reached here/)).toBeVisible();
  await casey.goto("/pay");
  await expect(casey).toHaveURL(/\/wallet$/);
  await expect(casey.getByRole("link", { name: "Request", exact: true })).toBeVisible();
  await expect(casey.getByRole("link", { name: "Send", exact: true })).toHaveCount(0);
});

test("a private chat has a button that asks that person for money", async ({ browser, baseURL }) => {
  const casey = await signedIn(browser, CASEY, baseURL!);
  await casey.goto("/messages");
  const [{ thread }] = await sql<{ thread: string }>(
    `with me as (select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, false), set_config('request.jwt.claim.sub', $1::text, false))
     select horsegpt.dm_open($2::uuid) as thread from me`, [ids.Casey!.id, ids.Drew!.id]);
  await casey.goto(`/messages/${thread}`);
  await casey.getByRole("link", { name: "Ask for money" }).click();
  await expect(casey.getByRole("heading", { name: "Ask for money" })).toBeVisible();
  await expect(casey.getByText("Drew W.")).toBeVisible();
});

test("staff see the numbers and the books, members don't", async ({ browser, baseURL }) => {
  const staff = await signedIn(browser, STAFF, baseURL!);
  await staff.goto("/admin/cash");
  await expect(staff.getByRole("heading", { name: "Yalls Cash", level: 1 })).toBeVisible();
  await expect(staff.getByText("Sending is switched off")).toBeVisible();
  await expect(staff.getByRole("region", { name: "What inviters earn" }).last()).toContainText("$13.33");
  await checkA11y(staff, "Yalls Cash");
  const casey = await signedIn(browser, CASEY, baseURL!);
  await casey.goto("/admin/cash");
  await expect(casey.getByText("Books that don't balance")).toHaveCount(0);
});
