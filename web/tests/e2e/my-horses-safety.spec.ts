import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Halter tag, a stranger's note, and a missing horse from post to found.
test.setTimeout(150_000);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("a stranger scans the tag and the owner gets the note; a missing horse is posted and found", async ({ browser }) => {
  const use = test.info().project.use;
  const owner = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(owner, "tagowner");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color, markings, visibility) values ($1, 'Sample Copper Reed', 'Dusty', 'Quarter Horse', 'mare', 'Bay', 'Star, left hind sock', 'private') returning id`, [me]);
  await sql(`insert into horsegpt_lockbox.emergency_contacts (user_id, name, relation, phone) values ($1, 'Sample Friend', 'friend', '8015550100'), ($1, 'Sample Unpicked', null, '8015550199')`, [me]);

  await open(owner, `/horses/a-${id}`);
  await owner.getByRole("link", { name: "Safety tag and alerts" }).click();
  await expect(owner.getByRole("heading", { name: "QR tag" })).toBeVisible();
  await owner.waitForLoadState("networkidle");
  await owner.getByLabel(/Sample Friend/).check();
  await owner.getByLabel("Handling, allergies and notes").fill("No penicillin.");
  await owner.getByRole("button", { name: "Make the tag" }).click();
  await expect(owner.getByTestId("tag-code")).toBeVisible({ timeout: 20_000 });
  await checkA11y(owner, "horse-safety");
  await shot(owner, "horse-safety");
  const href = await owner.getByRole("link", { name: "See what a finder sees" }).getAttribute("href");

  // Someone with no account scans it.
  const finder = await (await browser.newContext(use)).newPage();
  await open(finder, href!);
  await expect(finder.getByRole("heading", { name: "Dusty", level: 1 })).toBeVisible();
  await expect(finder.getByTestId("tag-note")).toHaveText("No penicillin.");
  await expect(finder.getByRole("link", { name: /Sample Friend/ })).toHaveAttribute("href", "tel:8015550100");
  await expect(finder.getByText("Sample Unpicked")).toHaveCount(0);
  await checkA11y(finder, "horse-tag");
  await shot(finder, "horse-tag");
  await finder.getByRole("button", { name: "Send to the owner" }).click();
  await expect(pageAlert(finder)).toContainText("Write a short note");
  await finder.getByLabel("Your note").fill("Dusty is by the creek.");
  await finder.getByLabel("Where the horse is").fill("Creek road");
  await finder.getByLabel(/How the owner can reach you/).fill("555 0123");
  await finder.getByRole("button", { name: "Send to the owner" }).click();
  await expect(finder.getByText("Sent. The owner has your note.")).toBeVisible({ timeout: 20_000 });

  await open(owner, `/horses/a-${id}/safety`);
  await expect(owner.getByTestId("finder-notes")).toContainText("Dusty is by the creek.");
  await expect(owner.getByTestId("finder-notes")).toContainText("555 0123");

  // Missing: another member sees it, though the horse is private, and opens the poster.
  await owner.getByText("Post Dusty as missing or stolen").click();
  await owner.getByRole("button", { name: "Post the alert" }).click();
  await expect(pageAlert(owner)).toContainText("last seen");
  await owner.getByLabel("Last seen at").fill("Sample Creek");
  await owner.getByRole("button", { name: "Post the alert" }).click();
  await expect(owner.getByTestId("alert-notice")).toContainText("Missing: Dusty", { timeout: 20_000 });
  const other = await (await browser.newContext(use)).newPage();
  await signUpMember(other, "tagother");
  await open(other, "/horses/missing");
  const card = other.getByTestId("alert-list").getByRole("listitem").filter({ has: other.locator(`a[href="${href}"]`) });
  await expect(card).toContainText("Sample Creek");
  await expect(card.getByRole("link", { name: "I’ve seen this horse" })).toBeVisible();
  await checkA11y(other, "horses-missing");
  await shot(other, "horses-missing");
  await open(other, `/horses/a-${id}/poster`);
  await expect(other.getByTestId("poster")).toContainText("Star, left hind sock");
  await checkA11y(other, "horse-poster");
  await shot(other, "horse-poster");
  await open(finder, href!);
  await expect(finder.getByTestId("alert-notice")).toContainText("Sample Creek");

  // Found: the alert closes. A new code closes the old tag.
  await owner.getByRole("button", { name: "Horse is found" }).click();
  await expect(owner.getByTestId("alert-notice")).toHaveCount(0, { timeout: 20_000 });
  await owner.getByRole("button", { name: /Make a new code/ }).click();
  await expect(owner.getByRole("link", { name: "See what a finder sees" })).not.toHaveAttribute("href", href!, { timeout: 20_000 });
  await open(finder, href!);
  await expect(finder.getByRole("heading", { name: "This tag isn’t in use" })).toBeVisible();
});
