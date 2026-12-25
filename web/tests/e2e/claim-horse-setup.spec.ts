import { expect, test, type Browser } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Claiming a horse from the setup screen, start to finish: the member asks, staff approve it, it's theirs.
// Sample horses only. Members join as "Casey Rider", so a barn name with Rider in it is a match.
const DAY_LIMIT = 5;
const memberId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [email]))[0]!.id;

async function horses(keeper: string, names: string[]) {
  const ids: string[] = [];
  for (const name of names) {
    const [row] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, sex, claim_status)
      values ($1, $2, 'Rider Sample', 'mare', 'unclaimed') returning id`, [keeper, name]);
    ids.push(row!.id);
  }
  return ids;
}

/** A member of staff with their own browser. `leave` takes the role away and stops the sample horses being offered. */
async function staffDesk(browser: Browser) {
  const office = await browser.newContext();
  const desk = await office.newPage();
  const staff = await memberId(await signUpMember(desk, "claim-desk"));
  await sql("insert into horsegpt.admins (user_id) values ($1)", [staff]);
  const leave = async () => {
    await office.close();
    await sql("update horsegpt.animals set claim_status = 'claimed' where owner_id = $1", [staff]);
    await sql("delete from horsegpt.admins where user_id = $1", [staff]);
  };
  return { desk, staff, leave };
}

test("a setup claim waits for staff, who approve it, and then it's theirs", async ({ page, browser }, info) => {
  const me = await memberId(await signUpMember(page, "claim-horse"));
  const { desk, staff, leave } = await staffDesk(browser);
  const name = `Sample Claim Mare ${info.project.name}`;
  const ids = await horses(staff, [name]);
  try {
    await page.goto("/setup/claim");
    const card = page.getByRole("listitem").filter({ hasText: name });
    await card.getByRole("button", { name: "Claim this horse" }).click();
    await expect(page.locator("p.notice").first()).toContainText("Your claim is in");
    await expect(card.getByText("Your claim is waiting for HorseGPT staff.")).toBeVisible();
    await checkA11y(page, "setup claim");

    await desk.goto("/admin/claims");
    const request = desk.getByRole("listitem").filter({ hasText: name });
    await expect(request).toContainText("from the setup screen");
    await request.getByRole("button", { name: "Approve" }).click();
    await expect(request).toHaveCount(0);
    const [horse] = await sql<{ owner_id: string }>("select owner_id from horsegpt.animals where id = $1", [ids[0]]);
    expect(horse!.owner_id).toBe(me);
    await page.goto("/setup/claim");
    await expect(card).toHaveCount(0);
  } finally {
    await leave();
  }
});

test("past the day's limit the setup screen says to come back tomorrow", async ({ page, browser }, info) => {
  await signUpMember(page, "claim-many");
  const { staff, leave } = await staffDesk(browser);
  const names = Array.from({ length: DAY_LIMIT + 1 }, (_, i) => `Sample Limit Mare ${info.project.name} ${i + 1}`);
  await horses(staff, names);
  try {
    await page.goto("/setup/claim");
    for (const name of names.slice(0, DAY_LIMIT)) {
      const card = page.getByRole("listitem").filter({ hasText: name });
      await card.getByRole("button", { name: "Claim this horse" }).click();
      await expect(card.getByText("Your claim is waiting for HorseGPT staff.")).toBeVisible();
    }
    await page.getByRole("listitem").filter({ hasText: names[DAY_LIMIT]! }).getByRole("button", { name: "Claim this horse" }).click();
    await expect(pageAlert(page)).toContainText("That's all your claims for today");
  } finally {
    await leave();
  }
});
