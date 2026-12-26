import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// A horse's and rider's page in depth: form, how often it pays, filters, the spreadsheet, and two of them side by side (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
const HORSE = "/results/horse/barrel/sample%20quick%20dash";
const RIDER = "/results/rider/barrel/two-sports-rider";

test("a rider's page shows form, how often it pays and since when, and filters the list", async ({ page }) => {
  await signUpMember(page, "records-depth");
  await page.goto(RIDER);
  await expect(page.getByTestId("form-strip").getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("Got a check", { exact: true })).toBeVisible();
  await expect(page.getByTestId("held-note")).toContainText("Jun 1, 2024");
  await page.getByLabel("Sport", { exact: true }).selectOption("Barrel racing");
  await page.getByRole("button", { name: "Update list" }).click();
  await expect(page).toHaveURL(/sport=Barrel\+racing/);
  const list = page.locator("section[aria-labelledby=all-h] ol > li");
  await expect(list).toHaveCount(3);
  await page.getByLabel("Order", { exact: true }).selectOption("fastest"); // offered once one sport is picked
  await page.getByRole("button", { name: "Update list" }).click();
  await expect(list.first()).toContainText("6.61 s");
  await expect(list.last()).toContainText("Out");
  await fits(page);
  await checkA11y(page, "records in depth");
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(list).toHaveCount(10);
});

test("the spreadsheet holds the lines the page shows", async ({ page }) => {
  await signUpMember(page, "records-csv");
  await page.goto(`${HORSE}?year=2023`);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download a spreadsheet" }).click()]);
  expect(file.suggestedFilename()).toBe("sample-quick-dash-results.csv");
  const res = await page.request.get("/results/download/horse/barrel/sample%20quick%20dash?year=2023");
  const rows = (await res.text()).trim().split("\r\n");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toContain("2023-09-16");
});

test("two riders stand side by side, with who beat whom", async ({ page }) => {
  await signUpMember(page, "records-compare");
  await page.goto(HORSE);
  await page.getByRole("link", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Compare results" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Compare with which horse?" }).fill("sample");
  await page.getByTestId("compare-hits").getByRole("link").first().click();
  await expect(page.getByRole("table", { name: "Results side by side" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Head to head" })).toBeVisible();
  await fits(page);
  await checkA11y(page, "compare");
});

test("a show says what it took and can be shared with a code", async ({ page }) => {
  await signUpMember(page, "records-event");
  await page.goto("/results/event/barrel/962");
  await expect(page.getByTestId("what-it-took")).toContainText("14.873 s");
  await page.getByText("Show a QR code").click();
  await expect(page.getByRole("img", { name: /QR code for/ })).toBeVisible();
  await fits(page);
  await checkA11y(page, "event depth");
});
