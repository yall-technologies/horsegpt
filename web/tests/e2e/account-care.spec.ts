import { expect, test } from "@playwright/test";
import { makeMember, onDevice, tapTwice } from "../fixtures/account-members";
import { checkA11y, pageAlert, sql, uniqueEmail } from "./helpers";

// Account care on the real tables: sign-in email, devices, page helpers, connecting a parent, and a parent's stop on follows.
test.beforeAll(async () => { await sql(`update horsegpt.feature_flags set enabled = true where key = 'parent_links'`); });
test.afterAll(async () => { await sql(`update horsegpt.feature_flags set enabled = false where key = 'parent_links'`); });
const size = (project: string) => ({ viewport: project === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 } });

test("a member sees both devices, signs the other out, and changes their email", async ({ browser }, info) => {
  const me = await makeMember("devices");
  const old = await onDevice(browser, me, "/settings", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile Safari/604.1" });
  const page = await onDevice(browser, me, "/settings", size(info.project.name));
  await page.getByRole("link", { name: /Sign-in and security/ }).click();
  const devices = page.getByRole("region", { name: "Where you’re signed in" }).getByRole("listitem");
  await expect(devices).toHaveCount(2);
  await expect(devices.filter({ hasText: "This device" })).toHaveCount(1);
  await checkA11y(page, "security");
  const other = devices.filter({ hasText: "iPhone" });
  await tapTwice(other, /^Sign out/, /Tap again/);
  await expect(devices).toHaveCount(1);
  expect((await sql(`select 1 from auth.sessions where user_id = $1`, [me.id])).length).toBe(1);

  const taken = await makeMember("taken");
  await page.getByLabel("New email").fill(taken.email);
  await page.getByRole("button", { name: "Change my email" }).click();
  await expect(pageAlert(page)).toHaveText("That email already has an account. Use a different one.");
  const fresh = uniqueEmail("fresh");
  await page.getByLabel("New email").fill(fresh);
  await page.getByRole("button", { name: "Change my email" }).click();
  await expect(page.getByText(fresh)).toBeVisible();
  await old.context().close();
});

test("a helper is added, can open the page's edit screen, and is taken off", async ({ browser }, info) => {
  const [owner, helper] = [await makeMember("owner"), await makeMember("helper")];
  const slug = `care-${owner.id.slice(0, 8)}`;
  await sql(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Care Farm')`, [owner.id, slug]);
  const page = await onDevice(browser, owner, "/settings/helpers", size(info.project.name));
  await page.getByLabel("Their HorseGPT name or profile link").fill("nobody-by-that-name");
  await page.getByRole("button", { name: "Add helper" }).click();
  await expect(pageAlert(page)).toContainText("No member has that name");
  await page.getByLabel("Their HorseGPT name or profile link").fill(`https://horsegpt.com/members/${helper.handle}`);
  await page.getByRole("button", { name: "Add helper" }).click();
  const row = page.getByRole("region", { name: "Your helpers" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await checkA11y(page, "helpers");

  const theirs = await onDevice(browser, helper, "/settings/helpers", size(info.project.name));
  await theirs.getByRole("link", { name: /Edit.*Sample Care Farm/ }).click();
  await expect(theirs.getByRole("heading", { level: 1, name: "Edit Sample Care Farm" })).toBeVisible();
  await tapTwice(row, /^Take off/, /Tap again/);
  await expect(page.getByText("No helpers yet")).toBeVisible();
  await theirs.reload();
  await expect(theirs.getByText("Only page managers can edit this page")).toBeVisible();
});

test("a teen asks, the parent says yes, our team checks, and only then are they connected", async ({ browser }, info) => {
  const [teen, parent, staff] = [await makeMember("teen", { teen: true }), await makeMember("parent"), await makeMember("staff", { admin: true })];
  const at = size(info.project.name);
  const young = await onDevice(browser, teen, "/settings/parent", at);
  await checkA11y(young, "your parent");
  await young.getByLabel("Their HorseGPT name or profile link").fill(parent.handle);
  await young.getByRole("button", { name: "Ask them" }).click();
  await expect(young.getByText("Waiting for their yes")).toBeVisible();

  const grown = await onDevice(browser, parent, "/parent", at);
  await grown.getByRole("button", { name: "Yes, connect us" }).click();
  await expect(pageAlert(grown)).toContainText("Tick the box");
  await grown.getByLabel(/18 or older/).check();
  await grown.getByRole("button", { name: "Yes, connect us" }).click();
  await expect(grown.getByText("Our team is checking")).toBeVisible();
  await expect(grown.getByText("No linked teens yet")).toBeVisible();

  const admin = await onDevice(browser, staff, "/admin/parents", at);
  const row = admin.getByRole("listitem").filter({ hasText: teen.last });
  await checkA11y(admin, "parents to check");
  await row.getByLabel(/How did you check/).fill("Spoke to them both");
  await row.getByRole("button", { name: "Connect them" }).click();
  await expect(row).toHaveCount(0);

  await grown.reload();
  await expect(grown.getByRole("link", { name: new RegExp(teen.last) })).toBeVisible();
  await young.reload();
  await expect(young.getByText("Connected", { exact: true })).toBeVisible();
  await expect(young.getByRole("button", { name: /Take back/ })).toHaveCount(0);

  await grown.getByRole("button", { name: /Stop new follows/ }).click();
  await expect(grown.getByRole("button", { name: /Allow new follows/ })).toBeVisible();
  await checkA11y(grown, "my kids");
  const friend = await makeMember("friend");
  await young.goto(`/members/${friend.handle}`);
  await young.getByRole("button", { name: /^Follow/ }).first().click();
  await expect(young.getByText("Your parent or guardian has stopped new follows. Ask them to allow it.")).toBeVisible();
});

test("with the switch off a teen can't ask, and members can't open the team's list", async ({ browser }) => {
  await sql(`update horsegpt.feature_flags set enabled = false where key = 'parent_links'`);
  const teen = await makeMember("off", { teen: true });
  const page = await onDevice(browser, teen, "/settings/parent");
  await expect(page.getByRole("heading", { name: "Connected to you" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask them" })).toHaveCount(0);
  await page.goto("/admin/parents");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await sql(`update horsegpt.feature_flags set enabled = true where key = 'parent_links'`);
});

test("a teen blocks a connected parent: our team sees it, and nobody is cut off until the team ends it", async ({ browser }, info) => {
  const [teen, parent, staff] = [await makeMember("teen", { teen: true }), await makeMember("parent"), await makeMember("staff", { admin: true })];
  const linked = () => sql(`select 1 from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links t on t.link_id = g.minor_link where t.user_id = $1 and g.approved_at is not null and g.ended_at is null`, [teen.id]);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, accepted_at, approved_at)
             select p.link_id, t.link_id, now(), now() from horsegpt_lockbox.links p, horsegpt_lockbox.links t where p.user_id = $1 and t.user_id = $2`, [parent.id, teen.id]);
  await sql(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [teen.id, parent.id]);
  expect(await linked()).toHaveLength(1);
  const page = await onDevice(browser, staff, "/admin/parents", size(info.project.name));
  const row = page.getByRole("listitem").filter({ hasText: teen.last });
  await expect(row.getByText("The teen blocked this adult")).toBeVisible();
  await checkA11y(page, "a blocked parent");
  await page.screenshot({ path: `test-results/blocked-${info.project.name}.png` });
  await row.getByLabel(/How did you check/).fill("Spoke to them both");
  await row.getByRole("button", { name: "End the connection" }).click();
  await expect(row).toHaveCount(0);
  expect(await linked()).toHaveLength(0);
});
