import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Cattle and stock beyond one animal: a list brought in, a herd, the chute, care for many, a job, births, an ad,
// a log made with no signal, and the brands screens. Each on the phone and laptop projects.
const LIST = "tag,kind,sex,color,weight\nS1,Cattle,Steer,Red,480\nS2,Cattle,Steer,Black,500\nS3,Cattle,Cow,Roan,1100\nS1,Cattle,Steer,Red,480";
async function open(page: Page, words: string) {
  const box = page.locator("details", { has: page.locator("summary", { hasText: words }) }).first();
  if ((await box.getAttribute("open")) === null) await box.locator("summary").first().click();
}
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const tomorrow = () => { const d = new Date(`${today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

async function bringIn(page: Page, tag: string) {
  await signUpMember(page, tag);
  await page.goto("/stock/import");
  await page.getByLabel("Or paste the list").fill(LIST);
  await page.getByRole("button", { name: "Read the list" }).click();
  await expect(page.getByText("This tag is in the file twice, so this line is skipped.")).toBeVisible();
  await page.getByRole("button", { name: "Add 3 animals" }).click();
  await expect(page.getByText(/Added 3 animals/)).toBeVisible();
}
async function makeHerd(page: Page, name: string) {
  await page.goto("/stock/herds");
  await open(page, "Add a herd");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Where they are").fill("South trap");
  await page.getByRole("button", { name: "Add herd" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await open(page, "Put animals in");
  await page.getByRole("button", { name: "Pick all" }).click();
  await page.getByRole("button", { name: "Put them in" }).click();
  await expect(page.getByText(/^3 head/).first()).toBeVisible();
}

test("a pasted list, a herd that moves and is checked, and weights at the chute", async ({ page }, info) => {
  await bringIn(page, `herd-${info.project.name}`);
  await checkA11y(page, "stock-import");
  await makeHerd(page, "Sample pen");
  await open(page, "Move them");
  await page.getByLabel("Where they went").fill("North pasture");
  await page.getByRole("button", { name: "Move them" }).click();
  await expect(page.getByText(/3 head from South trap to North pasture/)).toBeVisible();
  await open(page, "Check them");
  await page.getByRole("button", { name: "Everyone seen" }).click();
  await page.getByRole("button", { name: "Save check" }).click();
  await expect(page.getByText("Nobody missing.")).toBeVisible();
  await checkA11y(page, "stock-herd");

  await page.goto("/stock/log?what=weight");
  for (const [tag, lb] of [["S1", "512"], ["S2", "530"]] as const) {
    await page.getByLabel("Tag or ear tag number").fill(tag);
    await page.getByLabel("Tag or ear tag number").press("Enter");
    await page.getByLabel("Weight (lb)").fill(lb);
    await page.getByLabel("Weight (lb)").press("Enter");
  }
  await expect(page.getByRole("heading", { name: "Weighed, not saved yet: 2, average 521 lb" })).toBeVisible();
  await page.getByRole("button", { name: "Save all" }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 animals" })).toBeVisible();
  await page.goto("/stock?q=S1");
  await expect(page.getByText(/512 lb/)).toBeVisible();
});

test("care for a whole herd holds the sale, and one press takes it back", async ({ page }, info) => {
  await bringIn(page, `care-${info.project.name}`);
  await makeHerd(page, "Sample pen");
  await page.goto("/stock/log?what=care");
  await page.getByLabel("Who", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Kind of care").first().selectOption("Medicine");
  await page.getByLabel("Days before it can be sold").first().fill("10");
  await page.getByRole("button", { name: "Save care" }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 animals" })).toBeVisible();
  await page.goto("/stock?show=hold");
  await page.goto("/stock");
  await expect(page.getByText(/Medicine hold through/)).toHaveCount(3);
  await checkA11y(page, "stock-list");
  await page.goto("/stock/log?what=care");
  await page.getByLabel("Who", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Kind of care").first().selectOption("Vaccine");
  await page.getByRole("button", { name: "Save care" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/taken back/i)).toBeVisible();
});

test("on Today, stock care and a stock job say Livestock, not the whole barn", async ({ page }, info) => {
  await bringIn(page, `today-${info.project.name}`);
  await makeHerd(page, "Sample pen");
  await page.goto("/stock/log?what=care");
  await page.getByLabel("Who", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Kind of care").first().selectOption("Vaccine");
  await page.getByLabel("Next due").first().fill(tomorrow());
  await page.getByRole("button", { name: "Save care" }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 animals" })).toBeVisible();
  await page.goto("/stock/jobs");
  await page.getByLabel("Who it's for").fill("Sample spring roping");
  await page.getByLabel("First day").fill(today());
  await page.getByRole("button", { name: "Plan this job" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample spring roping" })).toBeVisible();
  await page.goto("/today");
  const due = page.getByRole("main").getByRole("listitem");
  await expect(due.filter({ hasText: "Haul stock: Sample spring roping" })).toContainText("Livestock");
  await expect(due.filter({ hasText: "Vaccine" }).first()).toContainText("Livestock");
  await expect(due.filter({ hasText: "Whole barn" })).toHaveCount(0);
  await checkA11y(page, "today-stock");
});

test("a job: planned, loaded, runs logged and the price added up", async ({ page }, info) => {
  await bringIn(page, `job-${info.project.name}`);
  await page.goto("/stock/jobs");
  await page.getByLabel("Who it's for").fill("Sample spring roping");
  await page.getByLabel("First day").fill(today());
  await page.getByLabel("Price a head").fill("25");
  await page.getByLabel("Price a run").fill("3");
  await page.getByRole("button", { name: "Plan this job" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample spring roping" })).toBeVisible();
  await page.getByRole("button", { name: "Pick all" }).click();
  await page.getByRole("button", { name: "Put on the job" }).click();
  await page.getByRole("button", { name: "Load everyone" }).click();
  await expect(page.getByText("3 loaded, 0 back")).toBeVisible();
  await page.getByLabel("Runs each").fill("2");
  await page.getByRole("button", { name: "Log runs for 3 head" }).click();
  await expect(page.getByText("6 runs logged at $3 a run")).toBeVisible();
  await expect(page.getByText("$93", { exact: true })).toBeVisible();
  await checkA11y(page, "stock-job");
  await open(page, "Remove this job");
  await page.getByRole("button", { name: "Remove this job" }).click();
  await page.getByRole("button", { name: "Yes, remove it" }).click();
  await expect(page).toHaveURL(/\/stock\/jobs/);
  await expect(page.getByText("No stock jobs yet")).toBeVisible();
});

test("a cow bred shows when she is due, and her calf goes on the list", async ({ page }, info) => {
  await bringIn(page, `births-${info.project.name}`);
  await page.goto("/stock?q=S3");
  await page.getByRole("link", { name: /Tag S3/ }).click();
  await page.getByRole("link", { name: "Family", exact: true }).click();
  await page.getByLabel("What happened").selectOption("bred");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto("/stock/births");
  await expect(page.getByText("Tag S3").first()).toBeVisible();
  await checkA11y(page, "stock-births");
  await page.goto("/stock?q=S3");
  await page.getByRole("link", { name: /Tag S3/ }).click();
  await page.getByRole("link", { name: "Family", exact: true }).click();
  await page.getByLabel("What happened").selectOption("birth");
  await page.getByLabel("Young one's tag").fill("S3-26");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: /S3-26/ }).first()).toBeVisible();
});

test("a herd becomes one draft ad, and never goes live by itself", async ({ page }, info) => {
  await bringIn(page, `sell-${info.project.name}`);
  await makeHerd(page, "Sample pen");
  await page.getByRole("link", { name: "Sell this herd" }).click();
  await expect(page).toHaveTitle(/./); // the title can arrive after the words
  await checkA11y(page, "stock-sell");
  await page.getByLabel("Price for all (optional)").fill("2500");
  await page.getByRole("button", { name: "Make the ad" }).click();
  await expect(page).toHaveURL(/\/market/);
  await expect(page.getByText(/draft/i).first()).toBeVisible();
});

test("a log made with no signal waits on the phone and goes in by itself", async ({ page, context }, info) => {
  await bringIn(page, `offline-${info.project.name}`);
  await page.goto("/stock?q=S2");
  await page.getByRole("link", { name: /Tag S2/ }).click();
  await expect(page.getByLabel("Runs", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel("Runs", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Log use" }).click();
  await expect(page.getByText("1 log is waiting for a signal")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("1 log is waiting for a signal")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/4 runs/).first()).toBeVisible();
});

test("a log kept on the phone is never read or sent by the next member signed in on it", async ({ page, context }, info) => {
  await bringIn(page, `mine-${info.project.name}`);
  await page.goto("/stock/log?what=use");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Pick all" }).click();
  await page.getByLabel("Runs", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Log use" }).click();
  await expect(page.getByText("1 log is waiting for a signal")).toBeVisible();
  await context.clearCookies();
  await context.setOffline(false);
  await signUpMember(page, `next-${info.project.name}`);
  await page.goto("/stock/log");
  await expect(page.getByRole("heading", { name: "No animals to log for" })).toBeVisible();
  await expect(page.getByText(/waiting for a signal|Not saved:/)).toHaveCount(0);
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("horsegpt-stock-kept")).length);
  expect(kept).toBe(1);
});

test("sold while medicine is in it asks first, and a wrong price is put right", async ({ page }, info) => {
  await bringIn(page, `price-${info.project.name}`);
  await page.goto("/stock?q=S1");
  await page.getByRole("link", { name: /Tag S1/ }).click();
  await expect(page).toHaveURL(/\/stock\/[0-9a-f-]{36}$/);
  const at = page.url();
  await page.goto(`${at}?tab=health`);
  await page.getByLabel("Kind of care").first().selectOption("Medicine");
  await page.getByLabel("Days before it can be sold").first().fill("10");
  await page.getByRole("button", { name: "Save care" }).click();
  await expect(page.getByText(/Medicine hold through/).first()).toBeVisible();
  const sell = async (price: string) => {
    await page.goto(`${at}?tab=details`);
    await page.getByLabel("Status", { exact: true }).selectOption("Sold");
    await page.getByLabel("What it sold for").fill(price);
  };
  const saved = page.getByRole("status").filter({ hasText: "1 animal marked sold." });
  await sell("900");
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "still have medicine in them" })).toBeVisible();
  await page.getByLabel("Sell anyway").check();
  await checkA11y(page, "stock-sold");
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(saved).toBeVisible();
  await sell("850");
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(saved).toBeVisible();
  await page.goto(`${at}?tab=costs`);
  await expect(page.getByText(/Sold for · \$850/)).toBeVisible();
  await expect(page.getByText(/\$900/)).toHaveCount(0);
  await page.getByRole("button", { name: /Delete the sale from/ }).click();
  await expect(page.getByText("No costs yet")).toBeVisible();
});

test("a brand is drawn, registered, inspected and deleted", async ({ page }, info) => {
  await bringIn(page, `brand-${info.project.name}`);
  await page.goto("/brands");
  await open(page, "Add a brand");
  const add = page.locator("form", { has: page.getByRole("button", { name: "Add brand" }) });
  await add.getByLabel("Brand", { exact: true }).fill("Rocking S");
  const pad = await add.locator(".cursor-crosshair").first().boundingBox();
  await page.mouse.move(pad!.x + 30, pad!.y + 30);
  await page.mouse.down();
  await page.mouse.move(pad!.x + 90, pad!.y + 90, { steps: 5 });
  await page.mouse.up();
  await add.getByLabel("State it is registered in").selectOption("UT");
  await add.getByLabel("Renew by").fill("2020-01-01");
  await add.getByRole("button", { name: "Add brand" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rocking S" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Ran out Jan 1, 2020" })).toBeVisible();
  await checkA11y(page, "brand");
  await open(page, "Write down an inspection");
  await page.getByLabel("Certificate number").fill("UT-100");
  await page.getByRole("button", { name: "Save inspection" }).click();
  await expect(page.getByText(/Certificate UT-100/)).toBeVisible();
  await page.getByRole("button", { name: "Delete this brand" }).click();
  await page.getByRole("button", { name: /^Yes, delete/ }).click();
  await expect(page.getByText("Brand deleted. Its inspections are still here.")).toBeVisible();
  await expect(page.getByText(/Certificate UT-100/)).toBeVisible();
});
