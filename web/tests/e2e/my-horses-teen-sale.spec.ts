import { test, expect, type Page } from "@playwright/test";
import { makeMinor } from "./community-seed";
import { checkA11y, signUpMember, sql } from "./helpers";

// With the Admin switch on, a horse a teen owns changes hands only after a linked parent says yes.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const setAsk = (on: boolean) => sql(`update horsegpt.system_settings set value = to_jsonb($1::boolean) where key = 'horse_sale_needs_parent'`, [on]);

test("a teen's sale waits for a parent, who signs it on Invites and requests", async ({ browser }) => {
  const person = async (tag: string) => {
    const page = await (await browser.newContext(test.info().project.use)).newPage();
    const email = await signUpMember(page, tag);
    const [{ id }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
    return { page, email, id };
  };
  const teen = await person("teenseller"), parent = await person("teenparent"), buyer = await person("teenbuyer");
  await makeMinor(teen.email);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt where gp.user_id = $1 and gt.user_id = $2`, [parent.id, teen.id]);
  const [{ id: horse }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Teen Pony', 'private') returning id`, [teen.id]);
  try {
    await setAsk(true);
    await sql(`insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, created_by, buyer_yes_at) values ($1, 'offer', $2, $3, $2, now())`, [horse, teen.id, buyer.id]);

    await open(teen.page, `/horses/a-${horse}/people/sell`);
    await expect(teen.page.getByText("Who has to say yes (2 of 3 done)")).toBeVisible();
    await teen.page.screenshot({ path: test.info().outputPath("teen-sell.png"), fullPage: true });
    await open(buyer.page, "/needs-you");
    await expect(buyer.page.getByText("Sample Teen Pony")).toHaveCount(0);

    await open(parent.page, "/needs-you");
    await expect(parent.page.getByText("asked you to sign the sale of")).toBeVisible();
    // The horse is private, so the parent reads its name and gets no link to a page they can't open.
    await expect(parent.page.getByText("Sample Teen Pony")).toBeVisible();
    await expect(parent.page.getByRole("link", { name: "Sample Teen Pony" })).toHaveCount(0);
    await checkA11y(parent.page, "needs-you-parent-sale");
    await parent.page.screenshot({ path: test.info().outputPath("parent-sign.png"), fullPage: true });
    await parent.page.getByRole("button", { name: "Sign", exact: true }).click();
    await expect.poll(async () => (await sql<{ owner_id: string }>(`select owner_id from horsegpt.animals where id = $1`, [horse]))[0]?.owner_id, { timeout: 20_000 }).toBe(buyer.id);
  } finally {
    await setAsk(false);
  }
});
