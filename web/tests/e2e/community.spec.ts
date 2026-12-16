// Community (group b): fundraisers, jobs, rescue and rehoming, meet horse people, and show games.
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

test("jobs: post, edit, mark filled, delete; save and reply to someone else's post", async ({ page, context }) => {
  const seed = await start(page, context);
  const role = `Sample weekend feeder ${Date.now().toString(36)}`;
  await page.goto("/community/jobs/new");
  await page.getByLabel("Role").fill(role);
  await page.getByLabel("Pay").fill("$100 a weekend");
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: "Post it" }).click();
  await expect(page.getByText("Saved. Members can see your post on the board.")).toBeVisible();
  await expect(page.getByRole("heading", { name: role, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Pay").fill("$120 a weekend");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("$120 a weekend")).toBeVisible();
  await page.getByRole("button", { name: "Mark filled" }).click();
  await expect(page.getByText("Filled", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Post deleted.")).toBeVisible();

  await page.goto("/community/jobs");
  await page.getByRole("link", { name: seed.jobRole }).first().click();
  await expect(page.getByRole("heading", { name: seed.jobRole, exact: true })).toBeVisible();
  const save = page.getByRole("button", { name: /^Save$|^Saved$/ }).first();
  const wasSaved = (await save.getAttribute("aria-pressed")) === "true";
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", wasSaved ? "false" : "true");
  await page.getByLabel(/Your note to the poster|Change your note/).fill("I can start next week and have groomed for two barns.");
  await page.getByRole("button", { name: /Send reply|Send again/ }).click();
  await expect(page.getByRole("button", { name: "Send again" })).toBeVisible();
  await checkA11y(page, "job");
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

test("meet: make a ride-buddy card, wave back, edit the card, remove it", async ({ page, context }) => {
  const seed = await start(page, context);
  await page.goto("/community/meet/card?kind=buddy");
  await page.getByLabel("Headline").fill("Sample weekend trail rider");
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: /Make my card|Save card/ }).click();
  await expect(page.getByText("Your card is saved.")).toBeVisible();

  await page.getByRole("link", { name: /^Waves/ }).click();
  const card = page.getByRole("listitem").filter({ hasText: seed.waver });
  await card.getByRole("button", { name: /Wave back/ }).click();
  await expect(card.getByText("You both waved.")).toBeVisible();
  await expect(card.getByRole("link", { name: "Message" })).toHaveAttribute("href", /\/messages\/new\?to=/);
  await checkA11y(page, "meet-waves");
  await page.getByRole("link", { name: "Connected" }).click();
  await expect(page.getByRole("list", { name: "Connected" }).getByText(seed.waver)).toBeVisible();

  await page.goto("/community/meet/card?kind=buddy");
  await page.getByLabel("Headline").fill("Sample trail rider, weekdays too");
  await page.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByText("Your card is saved.")).toBeVisible();
  await page.goto("/community/meet/card?kind=buddy");
  await page.getByRole("button", { name: "Remove my card" }).click();
  await expect(page.getByText("Your card is removed.")).toBeVisible();
});

test("meet: dating is closed to members under 18", async ({ page, context }) => {
  await start(page, context, { minor: true });
  await page.goto("/community/meet/card?kind=dating");
  await expect(page.getByRole("heading", { name: "Dating is for adults" })).toBeVisible();
  // Asking for dating mode shows ride buddies instead, with no way into dating.
  await page.goto("/community/meet?mode=dating");
  await expect(page.getByText("Find riding buddies, hauling partners and barn friends near you.")).toBeVisible();
  await expect(page.getByRole("link", { name: /dating/i })).toHaveCount(0);
});

test("games: pick a fantasy stable, change it; score a run as a fan, change it", async ({ page, context }) => {
  const seed = await start(page, context);
  await page.goto(`/community/games/${seed.soonEvent}?tab=fantasy`);
  const boxes = page.getByRole("checkbox");
  for (let i = 0; i < 2; i++) if (!(await boxes.nth(i).isChecked())) await boxes.nth(i).check();
  for (let i = 2; i < (await boxes.count()); i++) if (await boxes.nth(i).isChecked()) await boxes.nth(i).uncheck();
  await page.getByRole("button", { name: "Save my stable" }).click();
  await expect(page.getByText(/Saved your stable: 2 picks/)).toBeVisible();
  await page.reload();
  await expect(boxes.nth(0)).toBeChecked();
  await boxes.nth(1).uncheck();
  await page.getByRole("button", { name: "Save my stable" }).click();
  await expect(page.getByText(/Saved your stable: 1 pick,/)).toBeVisible();
  await checkA11y(page, "fantasy");

  await page.goto(`/community/games/${seed.soonEvent}/judge/${seed.soonClass}`);
  const score = page.getByLabel(/Your score for/).first();
  await score.fill("72.5");
  await score.press("Enter");
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/Your score for/).first()).toHaveValue("72.5");
  await page.getByLabel(/Your score for/).first().fill("71");
  await page.getByLabel(/Your score for/).first().press("Enter");
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
});
