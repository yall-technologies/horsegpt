import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// One page for a person listed under several names, and the event pages their results open.
// Answers come from scripts/mock-wave4/entities.mjs and tests/fixtures/name-pages.json (made-up names).
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
// Other files switch the stand-in to its failing mode; start each test from the normal one.
test.beforeEach(async () => {
  await fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "normal" }) });
});

test("a person listed under several names has one page, and every result opens its event, producer and town", async ({ page }) => {
  await signUpMember(page, "ent-names");
  await page.goto("/person/c0ffee000012"); // the joined name
  await expect(page).toHaveURL(/\/person\/c0ffee000010$/);
  await expect(page.getByTestId("other-names").getByText("TESSA QUILLAN-SAMPLE", { exact: true })).toBeVisible();
  await expect(page.getByText(/12 identical checks in PRCA and WPRA records, 2019 to 2023/)).toBeVisible();
  await checkA11y(page, "person with other names");
  await page.getByTestId("other-names").getByRole("button", { name: /That isn't me/ }).first().click();
  await page.getByLabel("Why (short)").fill("She is my sister");
  await checkA11y(page, "that isn't me form");
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("Claim sent")).toBeVisible();
  await page.getByRole("link", { name: "Follow this claim" }).click();
  await expect(page.getByText("This name is a different person").first()).toBeVisible();
  await page.goto("/person/c0ffee000010");
  await page.getByRole("link", { name: "Barrel Race - Open 4D" }).first().click();
  await expect(page).toHaveURL(/\/results\/event\/barrel\/962$/);
  const details = page.getByTestId("event-page");
  await expect(details.getByRole("link", { name: "Sample Arena" })).toBeVisible();
  await details.getByText("Entry details and instructions").click();
  await expect(details.getByText("Office fee $15. No dogs in the arena.")).toBeVisible();
  await checkA11y(page, "event with details");
  await details.getByRole("link", { name: "Sample Barrels LLC" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Barrels LLC" })).toBeVisible();
  await expect(page.getByTestId("events-at").getByRole("link", { name: /SGP Barrel Race/ })).toBeVisible();
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
  await checkA11y(page, "events of one producer");
});

test("the joined person page shows in Spanish", async ({ page, context, baseURL }) => {
  await signUpMember(page, "ent-es");
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/person/c0ffee000010");
  await expect(page.getByRole("heading", { name: "También aparece como" })).toBeVisible();
  await expect(page.getByText(/No sumamos las listas/)).toBeVisible();
  await expect(page.getByText(/12 premios idénticos en los registros de PRCA y WPRA, 2019 a 2023/)).toBeVisible();
});

test("a person with two lists of results: the top numbers say they aren't a total, and each list names who it is under", async ({ page, context, baseURL }) => {
  await signUpMember(page, "ent-lists");
  await page.goto("/person/c0ffee000014");
  await expect(page.getByText("Class results in the longest list")).toBeVisible();
  await expect(page.getByText("Money in the biggest list")).toBeVisible();
  await expect(page.getByText("Not a total. The same run can be in two lists, so we don't add them up.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Barrel results · WREN SAMPLETON" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Barrel results · WREN MOCKLEY" })).toBeVisible();
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
  await checkA11y(page, "person with two lists");
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.reload();
  await expect(page.getByText("Dinero en la lista mayor")).toBeVisible();
  await expect(page.getByText(/No es un total\. La misma carrera/)).toBeVisible();
});
