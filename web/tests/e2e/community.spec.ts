// Community (group b): fundraisers and rescue and rehoming. Jobs, meet and fan games moved to Job E's /jobs, /meet and /fan.
// Each flow creates something, sees it saved, then edits or deletes it, on the phone and laptop projects.
// CI: runs against the local Supabase once the community migration (and the backend migrations it builds on) are in;
// until then it skips itself. Locally without Supabase: E2E_MOCK_SUPABASE=http://localhost:<port> runs it against
// scripts/mock-supabase.mjs (its sample world is reset before each test).
import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";
import { communityReady, makeMinor, seedCommunity, type CommunitySeed } from "./community-seed";

const MOCK = process.env.E2E_MOCK_SUPABASE;
const MOCK_SEED: CommunitySeed = {
  me: "00000000-0000-4000-8000-000000000001",
  pageName: "Cedar Draw",
  jobRole: "Working student, dressage barn",
  horseName: "Sample Dottie",
  waver: "Sample Barrel Racer J.",
  soonEvent: "33333333-0000-4000-8000-000000000001",
  soonClass: "44444444-0000-4000-8000-000000000001",
};

async function start(page: Page, context: BrowserContext, opts: { minor?: boolean } = {}): Promise<CommunitySeed> {
  page.on("dialog", (d) => d.accept());
  if (MOCK) {
    await fetch(`${MOCK}/__community?mode=${opts.minor ? "minor" : "normal"}`);
    const { name, value } = await (await fetch(`${MOCK}/__cookie`)).json();
    await context.addCookies([{ name, value, url: test.info().project.use.baseURL ?? "http://localhost:3000" }]);
    return MOCK_SEED;
  }
  test.skip(!(await communityReady()), "The community tables aren't in this database yet");
  const email = await signUpMember(page, "community");
  const seed = await seedCommunity(email);
  if (opts.minor) await makeMinor(email);
  return seed;
}

test("fundraiser: start, see it saved, edit, give (when payments are on), close", async ({ page, context }) => {
  const seed = await start(page, context);
  const title = `Sample hay fund ${Date.now().toString(36)}`;
  await page.goto("/community/fundraisers/new");
  const pick = page.getByLabel("For which page?");
  if ((await pick.locator("option").count()) > 1) await pick.selectOption({ label: seed.pageName });
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("The story").fill("Hay for the winter for our sample horses.");
  await page.getByLabel("Goal in dollars").fill("1500");
  await page.getByRole("button", { name: "Start fundraiser" }).click();
  await expect(page.getByText("Saved. Members can see this fundraiser now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await checkA11y(page, "fundraiser");

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Title").fill(`${title} (edited)`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: `${title} (edited)`, exact: true })).toBeVisible();

  const give = page.getByRole("button", { name: "Give now" });
  if (await give.isVisible()) {
    await page.getByLabel("Message (optional)").fill("Good luck this winter");
    await give.click();
    await page.getByRole("button", { name: /^Pay / }).click(); // Stripe test checkout (the stand-in locally)
    await expect(page.getByRole("heading", { name: "Thank you!" })).toBeVisible();
    await page.getByRole("link", { name: /Back to|See the fundraiser/ }).first().click();
    await expect(page.getByText("Good luck this winter")).toBeVisible();
  } else {
    await expect(page.getByText("Payments aren’t switched on yet")).toBeVisible();
  }

  await page.getByRole("button", { name: "Close fundraiser" }).click();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
});

test("rescue: list a horse, edit, mark adopted, remove; ask about another horse", async ({ page, context }) => {
  const seed = await start(page, context);
  const horse = `Sample Rocket ${Date.now().toString(36)}`;
  await page.goto("/community/rescue/new");
  await page.getByLabel("Horse's name").fill(horse);
  await page.getByLabel("About this horse").fill("Quiet gelding, good feet, easy to load.");
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: "List this horse" }).click();
  await expect(page.getByText("Saved. Members can see this horse now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: horse, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Color").fill("Bay");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Bay", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mark adopted" }).click();
  await expect(page.getByText("Adopted", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Listing removed.")).toBeVisible();

  await page.goto("/community/rescue");
  await page.getByRole("link", { name: seed.horseName }).first().click();
  await page.getByLabel(`Your message about ${seed.horseName}`).fill("We have 20 acres and two older geldings for company.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("You asked:")).toBeVisible();
  await checkA11y(page, "rescue-horse");
});
