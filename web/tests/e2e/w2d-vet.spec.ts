import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";
import { MOCK, PEPPER, TUFF, recordVideos, signedInAs } from "./w2d-helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Wave 2 group d, feature 1: vet practice tools. A vet sees the horses owners shared with them, logs an exam or treatment as a
// care record in the health area, reads the visit history, and bills the owner (invoice lines tied to the record).
// Needs the dev stand-in (see w2d-helpers.ts).
test.skip(!MOCK, "needs E2E_MOCK_SUPABASE (scripts/mock-w2d.mjs)");
recordVideos("w2d-vet");
test.use({ timezoneId: "America/Chicago" }); // the stand-in works in Chicago time, like the app default

test("patients: the vet sees the horses shared with them and what they may do on each", async ({ page }) => {
  await signedInAs(page, "vet");
  await page.goto("/vet");
  await expect(page.getByRole("heading", { name: "Vet practice", level: 1 })).toBeVisible();
  const pepper = page.getByRole("link", { name: /Sample Pepper/ });
  await expect(pepper).toContainText("You can log visits");
  await expect(pepper).toContainText("Listed as their vet");
  await expect(pepper).toContainText("Last visit by you");
  await expect(page.getByRole("link", { name: /Sample Tuff/ })).toContainText("Read only");
  await expect(page.getByText("Nothing logged today.")).toBeVisible();
  await checkA11y(page, "vet-home");
});

test("empty: no horse shared yet says how an owner shares one", async ({ page }) => {
  await signedInAs(page, "vet", "empty");
  await page.goto("/vet");
  await expect(page.getByRole("heading", { name: "No horses shared with you yet" })).toBeVisible();
  await checkA11y(page, "vet-empty");
});

test("log an exam: saves a health record, shows in the history and under today's visits", async ({ page }) => {
  await signedInAs(page, "vet");
  await page.goto(`/vet/${PEPPER}`);
  await expect(page.getByRole("heading", { name: "Sample Pepper", level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Sample Pepper visits" }).getByText("Exam: dental check")).toBeVisible();
  await page.getByLabel("Short title").fill("lameness work-up");
  await page.getByLabel("What you found").fill("Mild off-and-on lameness behind, left hind.");
  const next = chicagoYmd(new Date(Date.now() + 14 * 86_400_000));
  await page.getByLabel("Recheck on").fill(next);
  await page.getByRole("button", { name: "Save visit" }).click();
  await expect(page.getByText(/^Saved for Sample Pepper\. The owner sees it on Sample Pepper's health page/)).toBeVisible();
  await page.reload();
  const hist = page.getByRole("list", { name: "Sample Pepper visits" });
  await expect(hist.getByText("Exam: lameness work-up")).toBeVisible();
  await expect(hist.getByText("Mild off-and-on lameness behind, left hind.")).toBeVisible();
  await checkA11y(page, "vet-patient");
  await page.goto("/vet");
  await expect(page.getByRole("heading", { name: "Today's visits" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sample Pepper: Exam: lameness work-up/ })).toBeVisible();
});

test("treatment and medicine: product and dose go on the record; a missing medicine name is refused", async ({ page }) => {
  await signedInAs(page, "vet");
  await page.goto(`/vet/${PEPPER}`);
  await page.getByRole("radio", { name: "Medicine given" }).check({ force: true });
  await page.getByLabel("Notes").fill("Send home for 3 days.");
  await page.getByRole("button", { name: "Save visit" }).click();
  await expect(page.getByText("Name the medicine.")).toBeVisible();
  await page.getByLabel("Medicine", { exact: true }).fill("Bute paste");
  await page.getByLabel("Dose").fill("1 g twice a day");
  await page.getByRole("button", { name: "Save visit" }).click();
  await expect(page.getByText(/^Saved for Sample Pepper/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Medicine: Bute paste").first()).toBeVisible();
  await expect(page.getByText(/Bute paste, 1 g twice a day/)).toBeVisible();
});

test("read-only share: the history is there but there is no form, and the page says why", async ({ page }) => {
  await signedInAs(page, "vet");
  await page.goto(`/vet/${TUFF}`);
  await expect(page.getByRole("button", { name: "Save visit" })).toHaveCount(0);
  await expect(page.getByText(/Ask the owner to let you edit/).first()).toBeVisible();
  await page.goto("/vet/11111111-1111-4111-8111-0000000000ff");
  await expect(page.getByText(/couldn't find|not found|This page/i).first()).toBeVisible();
});

test("bill the owner: the owner joins as a client first, then the visit becomes a sent bill with a care line", async ({ page }) => {
  await signedInAs(page, "vet");
  await page.goto(`/vet/${PEPPER}`);
  await expect(page.getByText(/owner isn't a client of Sample Equine Vets yet/)).toBeVisible();
  await page.getByLabel("Owner's email").fill("owner@example.test");
  await page.getByRole("button", { name: "Make invite link" }).click();
  await expect(page.getByText(/Invite made for owner@example.test/)).toBeVisible();
  await expect(page.getByLabel("Invite link")).toHaveValue(/\/barn\/join\/w2dInvite/);
  await fetch(`${MOCK}/__w2d?accept=1`); // the owner accepts the invite
  await page.reload();
  await expect(page.getByRole("heading", { name: "Bill the owner" })).toBeVisible();
  const send = page.getByRole("button", { name: "Bill owner" });
  await expect(send).toBeDisabled();
  await page.getByRole("checkbox", { name: /Exam: dental check/ }).check();
  await page.getByLabel("Price for Exam: dental check, in dollars").fill("not a price");
  await send.click();
  await expect(page.getByText(/Type a price for "Exam: dental check"/)).toBeVisible();
  await page.getByLabel("Price for Exam: dental check, in dollars").fill("85");
  await page.getByLabel("Note on the bill").fill("Thanks!");
  await send.click();
  await expect(page.getByText(/^Bill for \$85\.00 sent to Sample Pepper's owner/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Billed $85.00")).toBeVisible();
  await expect(page.getByText(/already on a bill, or you haven't logged one yet/)).toBeVisible();
  await page.goto("/vet");
  const bills = page.getByRole("region", { name: "Bills I sent" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Bills I sent" }) }));
  await expect(bills.getByText("$85.00")).toBeVisible();
  await expect(bills.getByText("Sent", { exact: true })).toBeVisible();
});

test("owner side: the vet's exam is on the horse's health page and the bill waits under Bills", async ({ page }) => {
  await signedInAs(page, "owner");
  await page.goto(`/care/${PEPPER}?tab=vet`);
  await expect(page.getByText("Exam: lameness work-up").first()).toBeVisible();
  await page.goto("/money/bills");
  const bill = page.getByTestId("bill");
  await expect(bill).toContainText("Sample Equine Vets");
  await expect(bill).toContainText("$85.00");
  await expect(bill).toContainText("Exam: lameness work-up (recent)");
  await expect(bill.getByRole("button", { name: /^Pay \$85\.00 to Sample Equine Vets/ })).toBeVisible();
  await checkA11y(page, "owner-bills");
});
