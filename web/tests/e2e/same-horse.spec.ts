import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// "Is this the same horse?": the rider named in the records is asked, nobody else. Sample people and horses only.
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
test.beforeEach(async () => {
  await fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "normal" }) });
});

const RIDER = "c0ffee000010";
const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [email]))[0]!.id;
const holdPage = (id: string) => sql("insert into horsegpt.registry_links (kind, slug, page_name, user_id, role) values ('person', $1, 'TESSA QUILLAN', $2, 'self')", [RIDER, id]);

test("the rider who holds the page is asked, and can answer", async ({ page }) => {
  const me = await userId(await signUpMember(page, "sh-rider"));
  await holdPage(me);
  try {
    await page.goto("/needs-you");
    await expect(page.getByText("1 thing to answer")).toBeVisible();
    await expect(page.getByText(/Is SAMPLE QUICK DASH, ridden by WREN SAMPLETON, the same horse as your SAMPLE QUICK DASH\?/)).toBeVisible();
    await expect(page.getByText("9 results · 2019 to 2021 · suggested, 77% match")).toBeVisible();
    await checkA11y(page, "same horse question");
    await page.getByRole("button", { name: "Yes, same horse" }).click();
    // Saving needs DIRECTORY_ADMIN_KEY on the server; without it the page says it didn't save, never that it did.
    await expect(page).toHaveURL(/msg=(horse_waiting|failed)/);
    const saved = page.getByText("The pages join once the other rider or HorseGPT staff agree.", { exact: false }).first();
    await expect(page.url().includes("horse_waiting") ? saved : page.getByText("That didn't save.", { exact: false })).toBeVisible();
  } finally {
    await sql("delete from horsegpt.registry_links where user_id = $1", [me]);
  }
});

test("a member who holds no rider page is asked nothing", async ({ page }) => {
  await signUpMember(page, "sh-other");
  await page.goto("/needs-you");
  await expect(page.getByText("Nothing needs you right now")).toBeVisible();
  await expect(page.getByRole("button", { name: "Yes, same horse" })).toHaveCount(0);
});

test("when the questions can't be read the page says so", async ({ page }) => {
  const me = await userId(await signUpMember(page, "sh-down"));
  await holdPage(me);
  try {
    await fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "fail" }) });
    await page.goto("/needs-you");
    await expect(page.getByText("Questions about your horses didn’t load.")).toBeVisible();
  } finally {
    await sql("delete from horsegpt.registry_links where user_id = $1", [me]);
  }
});
