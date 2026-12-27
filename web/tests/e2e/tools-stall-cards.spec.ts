import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Stall cards (saved to the account, printed one or many), emergency contacts and QR codes.

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
// The app shell's sidebar scroll area is shared by every page and reported separately.
async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/); // a save swaps the page title for a moment
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
async function addHorse(email: string, name: string) {
  const [h] = await sql<{ id: string }>(
    "insert into horsegpt.animals (owner_id, name, breed, color, sex, foal_year) select id, $2, 'Quarter Horse', 'Bay', 'mare', 2016 from auth.users where email = $1 returning id",
    [email, name]);
  return h.id;
}
const savedCards = (email: string) => sql<{ animal_id: string; notes: string | null; show_feeding: boolean; qr: string; n: number }>(
  `select c.animal_id, c.notes, c.show_feeding, c.qr, cardinality(c.contact_ids) n from horsegpt.stall_cards c join auth.users u on u.id = c.user_id where u.email = $1`, [email]);
async function addContact(page: Page, name: string, phone: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Phone").fill(phone);
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Added ${name}` })).toBeVisible();
}

test("emergency contacts: add, edit, call link, remove with a second tap", async ({ page }) => {
  const email = await signUpMember(page, "tools-contacts");
  await page.goto("/tools/emergency");
  await addContact(page, "Sam Barnes", "555-010-3000");
  await expect(page.getByTestId("contact-list").getByRole("link", { name: "555-010-3000" })).toHaveAttribute("href", "tel:5550103000");
  await page.getByRole("button", { name: "Edit Sam Barnes" }).click();
  await page.getByTestId("contact-list").getByLabel("Phone").fill("555-010-3111");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Updated Sam Barnes" })).toBeVisible();
  const count = async () => (await sql<{ n: number }>("select count(*)::int n from horsegpt_lockbox.emergency_contacts c join auth.users u on u.id = c.user_id where u.email = $1", [email]))[0].n;
  expect(await count()).toBe(1);
  await checkA11y(page, "emergency");
  await shot(page, "emergency");
  await page.getByRole("button", { name: "Remove Sam Barnes" }).click();
  expect(await count()).toBe(1);
  await page.getByRole("button", { name: /Tap again to remove/ }).click();
  await expect(page.getByText("No emergency contacts yet.")).toBeVisible();
  expect(await count()).toBe(0);
});

test("stall card: take over choices from the phone, save them, then print many", async ({ page }) => {
  const email = await signUpMember(page, "tools-cards");
  const horse = await addHorse(email, "Pepper");
  await addHorse(email, "Dunny");
  await page.goto("/tools/emergency");
  await addContact(page, "Sam Barnes", "555-010-3000");
  await page.evaluate((id) => localStorage.setItem(`hg_stall_${id}`, JSON.stringify({ notes: "No penicillin", vetId: "" })), horse);

  await page.goto(`/tools/stall-card/${horse}`);
  const card = page.getByTestId("stall-card");
  await expect(card).toContainText("No penicillin");
  await expect(page.getByText("These choices are only on this phone.")).toBeVisible();
  await page.getByLabel("Show feeding").uncheck();
  await page.getByLabel("QR code on the card").selectOption("page");
  await expect(card.getByRole("img", { name: /QR code linking to Pepper/ })).toBeVisible();
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Card saved to your account." })).toBeVisible();
  expect(await savedCards(email)).toMatchObject([{ animal_id: horse, notes: "No penicillin", show_feeding: false, qr: "page", n: 1 }]);
  expect(await page.evaluate((id) => localStorage.getItem(`hg_stall_${id}`), horse)).toBeNull();
  await page.getByLabel("Allergies and notes").fill("Kicks");
  await expect(page.getByText("Changes not saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Allergies and notes")).toHaveValue("No penicillin");
  await expect(page.getByText("Changes not saved.")).toHaveCount(0);
  await checkA11y(page, "stall-card");
  await shot(page, "stall-card");

  await page.goto("/tools/stall-card");
  await page.getByRole("link", { name: "Print many cards" }).click();
  await expect(page.getByTestId("stall-card")).toHaveCount(2);
  await expect(page.getByTestId("stall-print")).toContainText("No penicillin");
  await checkA11y(page, "stall-print");
  await shot(page, "stall-print");
  await page.getByRole("checkbox", { name: /Dunny/ }).uncheck();
  await expect(page.getByTestId("stall-card")).toHaveCount(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByTestId("stall-card")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print the cards" })).toBeHidden();
});

test("QR codes refuse text that is too long", async ({ page }) => {
  await signUpMember(page, "tools-qrlong");
  await page.goto("/tools/qr");
  await page.getByRole("button", { name: "Any link or text" }).click();
  await page.getByLabel("Link or text").fill("a".repeat(2001));
  await expect(page.getByRole("alert").filter({ hasText: "too much text" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download picture (PNG)" })).toHaveCount(0);
  await checkA11y(page, "qr-long");
  await shot(page, "qr-long");
});
