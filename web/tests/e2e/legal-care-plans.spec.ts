import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { idIn, look, newHorse, other, pick, planRow, prints, twice, userId } from "./legal-papers-helpers";

// DealPapers: a care plan written, shared, answered, changed, taken back and deleted.
// Runs against a local Supabase with every migration. Every step is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

test("write a care plan, share it, get a yes, stop sharing and delete it", async ({ page, browser }) => {
  const x = await other(browser, "planfriend");
  const me = await userId(await signUpMember(page, "planwriter"));
  await page.goto("/deal-papers/care-plans", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "No care plans yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to your horses" })).toBeVisible();
  const horse = await newHorse(me);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByLabel("Horse", { exact: true }).selectOption(horse);
  await page.getByLabel("Who takes the horse").fill("Xavi Sample");
  await page.getByLabel("Money set aside ($)").fill("plenty");
  await page.getByLabel("Daily care").fill("Hay twice a day");
  await look(page, "plans-new");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect(page.getByText("Write a dollar amount, like 1,250 or 1250.50, here:")).toBeVisible();
  await expect(page.getByLabel("Daily care")).toHaveValue("Hay twice a day");
  await page.getByLabel("Money set aside ($)").fill("2,500");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect(page.getByRole("article", { name: "The plan" })).toContainText("$2,500.00");
  const id = idIn(page);
  await x.page.goto(`/deal-papers/care-plans/${id}`, { waitUntil: "networkidle" });
  await expect(x.page.getByRole("heading", { name: "Plan not found" })).toBeVisible();
  await pick(page, "The person who takes the horse", x.last);
  await page.getByRole("button", { name: "Share this plan" }).click();
  await expect.poll(async () => (await planRow(id)).guardian_id).toBe(x.id);
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  await look(page, "plan-shared");
  await prints(page, "The plan", "print-plan");
  await x.page.goto("/deal-papers/care-plans", { waitUntil: "networkidle" });
  await x.page.getByRole("list", { name: "Shared with you" }).getByRole("link").click();
  await expect(x.page.getByRole("article", { name: "The plan" })).toContainText("Hay twice a day");
  await look(x.page, "plan-guardian");
  await twice(x.page, "Yes, I'll take the horse", "Yes, tell them");
  await expect.poll(async () => (await planRow(id)).answer).toBe("yes");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("They said yes")).toBeVisible();
  await page.getByText("Change the plan", { exact: true }).click();
  await expect(page.getByText("the person named is told and answers again")).toBeVisible();
  await page.getByLabel("Daily care").fill("Hay three times a day");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect.poll(async () => (await planRow(id)).care).toBe("Hay three times a day");
  // the yes was to the old words, so the plan waits for a new one
  expect((await planRow(id)).answer).toBeNull();
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  // a page opened before the next change can't say yes to words it doesn't show
  await x.page.reload({ waitUntil: "networkidle" });
  await expect(x.page.getByRole("article", { name: "The plan" })).toContainText("Hay three times a day");
  await expect(x.page.getByRole("button", { name: "Yes, I'll take the horse" })).toBeVisible();
  await page.getByLabel("Daily care").fill("Hay and grain");
  await page.getByRole("button", { name: "Save the plan" }).click();
  await expect.poll(async () => (await planRow(id)).care).toBe("Hay and grain");
  await twice(x.page, "Yes, I'll take the horse", "Yes, tell them");
  await expect(x.page.getByText("The plan changed since you opened it. Refresh the page and read it again.")).toBeVisible();
  expect((await planRow(id)).answer).toBeNull();
  await x.page.reload({ waitUntil: "networkidle" });
  await expect(x.page.getByRole("article", { name: "The plan" })).toContainText("Hay and grain");
  await twice(x.page, "Yes, I'll take the horse", "Yes, tell them");
  await expect.poll(async () => (await planRow(id)).answer).toBe("yes");
  await twice(page, "Stop sharing", "Yes, stop sharing");
  await expect.poll(async () => (await planRow(id)).guardian_id).toBeNull();
  await x.page.reload({ waitUntil: "networkidle" });
  await expect(x.page.getByRole("heading", { name: "Plan not found" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share this plan" })).toBeVisible();
  await twice(page, "Delete this plan", "Yes, delete it");
  await expect(page).toHaveURL(/\/care-plans$/);
  expect(await sql("select 1 from horsegpt.legal_care_plans where id = $1", [id])).toHaveLength(0);
  await x.ctx.close();
});
