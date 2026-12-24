import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// "That isn't me" on a joined name: what a member can do, what they can't, and what staff see. Sample people only.
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
// Other files switch the stand-in to its failing mode; start each test from the normal one.
test.beforeEach(async () => {
  await fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "normal" }) });
});

const PERSON = "/person/c0ffee000010";
const DAILY_LIMIT = 20;
const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [email]))[0]!.id;
const claimsOf = (id: string) => sql<{ id: string; status: string }>("select id, status from horsegpt.data_fixes where reporter = $1 and field = 'not_me'", [id]);
async function openForm(page: Page) {
  await page.goto(PERSON);
  await page.getByTestId("other-names").getByRole("button", { name: /That isn't me/ }).click();
}

test("a double tap files one claim, and another member can't read it", async ({ page, browser, baseURL }) => {
  const me = await userId(await signUpMember(page, "nc-one"));
  await openForm(page);
  await page.getByRole("button", { name: "Send claim" }).dblclick();
  await expect(page.getByText("Claim sent")).toBeVisible();
  const rows = await claimsOf(me);
  expect(rows).toHaveLength(1);
  const other = await (await browser.newContext({ baseURL })).newPage();
  await signUpMember(other, "nc-two");
  await other.goto(`/claims/${rows[0]!.id}`);
  await expect(other.getByText("TESSA QUILLAN-SAMPLE")).toHaveCount(0);
  await other.context().close();
});

test("a claim sent again after its answer got lost is still one claim; a different one is a second", async ({ page }) => {
  const me = await userId(await signUpMember(page, "nc-lost"));
  await openForm(page);
  // The server saves the claim, then the signal drops before the answer arrives.
  await page.route("**/api/claims", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("That didn't send. Check your signal and try again.")).toBeVisible();
  const [first] = await claimsOf(me);
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("Claim sent")).toBeVisible();
  await expect(page.getByRole("link", { name: "Follow this claim" })).toHaveAttribute("href", `/claims/${first!.id}`);
  expect(await claimsOf(me)).toHaveLength(1);
  await openForm(page);
  await page.getByLabel("Why (short)").fill("She is my sister");
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("Claim sent")).toBeVisible();
  expect(await claimsOf(me)).toHaveLength(2);
  // Same words with proof: the same file is the same claim, another file is a new one.
  const sendFile = async (text: string) => {
    await openForm(page);
    await page.getByLabel("Proof (photo, PDF or a link)").setInputFiles({ name: "proof.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4 ${me} ${text}`) });
    await page.getByLabel(/This proof is mine to share/).check();
    await page.getByRole("button", { name: "Send claim" }).click();
    await expect(page.getByText("Claim sent")).toBeVisible();
  };
  for (const [text, total] of [["one", 3], ["one", 3], ["two", 4]] as const) {
    await page.goto(PERSON);
    await sendFile(text);
    expect(await claimsOf(me)).toHaveLength(total);
  }
});

test("no signal keeps the form, and the daily limit stops the next claim", async ({ page, context }) => {
  const me = await userId(await signUpMember(page, "nc-limit"));
  await openForm(page);
  await page.getByLabel("Why (short)").fill("She is my sister");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText(/No signal. Your claim is still here/)).toBeVisible();
  await expect(page.getByLabel("Why (short)")).toHaveValue("She is my sister");
  await context.setOffline(false);
  await sql(`insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field) select $1, 'rider_profile', 'sample-' || n, 'merge', 'not_me' from generate_series(1, ${DAILY_LIMIT}) n`, [me]);
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.locator("dialog").getByRole("alert")).toBeVisible();
  expect(await claimsOf(me)).toHaveLength(DAILY_LIMIT);
});

test("staff get from the claim to Undo; a normal member can't open the admin list", async ({ page, browser, baseURL }) => {
  const member = await (await browser.newContext({ baseURL })).newPage();
  await signUpMember(member, "nc-member");
  await openForm(member);
  await member.getByRole("button", { name: "Send claim" }).click();
  await expect(member.getByText("Claim sent")).toBeVisible();
  await member.goto("/admin/same-names?status=joined");
  await expect(member.getByRole("heading", { name: "Same person, same horse" })).toHaveCount(0);
  await member.context().close();
  const admin = await userId(await signUpMember(page, "nc-admin"));
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [admin]);
  try {
    await page.goto("/audit");
    await checkA11y(page, "review queue with a name claim");
    await page.getByRole("link", { name: "undo the join" }).first().click();
    await expect(page).toHaveURL(/\/admin\/same-names\?status=joined&q=TESSA/);
    await expect(page.getByRole("heading", { name: "Same person, same horse" })).toBeVisible();
    // The list itself needs DIRECTORY_ADMIN_KEY on the server; without it the page says so in plain words.
    const join = page.getByTestId("name-join").first();
    await expect(join.or(page.getByText("Admin tools aren't switched on yet."))).toBeVisible();
    if (await join.isVisible()) await expect(join.getByRole("button", { name: "Undo" })).toBeVisible();
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [admin]);
  }
});
