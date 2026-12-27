import { expect, test, type Page } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { fits, landMember, longKeyFits, open, removeTwice, shot, unfold } from "./land-helpers";

// Open Ag from an empty start: a circle with a code, a friend who joins and shares, and a partner key from the ask to the stop.
test.setTimeout(300_000);
const look = async (page: Page, name: string) => { await checkA11y(page, name); await fits(page); await shot(page, name); };
const HOME = "/knowledge/open-ag";

test("a circle starts, a friend joins with the code, both share, and a stranger never sees it", async ({ browser }) => {
  const owner = await landMember(browser, "agown"), friend = await landMember(browser, "agfriend"), stranger = await landMember(browser, "agstr");
  const { page } = owner;
  await open(page, HOME);
  await expect(page.getByText("You're not in a circle yet.")).toBeVisible();
  await look(page, "ag-empty");
  let form = await unfold(page, "Start a circle");
  await form.getByLabel("What to call it").fill("Sample Creek neighbors");
  await form.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByRole("heading", { name: "Sample Creek neighbors", level: 1 })).toBeVisible();
  const code = (await page.getByText(/^[A-HJ-NP-Z2-9]{6}$/).textContent())!, circle = page.url();
  form = await unfold(page, "Share something");
  await form.getByLabel("What it is").fill("Sample hay price");
  await form.getByLabel("Web page").fill("http://example.org/hay");
  await form.getByRole("button", { name: "Share it" }).click();
  await expect(pageAlert(page)).toContainText("start with https://");
  await form.getByLabel("Web page").fill("https://example.org/hay");
  await form.getByRole("button", { name: "Share it" }).click();
  const shared = page.getByRole("list", { name: "Shared here" });
  await expect(shared.getByRole("link", { name: "https://example.org/hay" })).toBeVisible();

  await open(friend.page, circle);
  await expect(friend.page.getByText("Sample hay price")).toHaveCount(0);
  await open(friend.page, HOME);
  form = await unfold(friend.page, "Join with a code");
  await form.getByLabel("Code").fill("WRONG9");
  await form.getByRole("button", { name: "Join", exact: true }).click();
  await expect(pageAlert(friend.page)).toContainText("didn't open a circle");
  await form.getByLabel("Code").fill(code.toLowerCase());
  await form.getByRole("button", { name: "Join", exact: true }).click();
  await expect(friend.page.getByText("Sample hay price")).toBeVisible();
  await expect(friend.page.getByRole("button", { name: "Get a new code" })).toHaveCount(0);
  await expect(friend.page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  form = await unfold(friend.page, "Share something");
  await form.getByLabel("What it is").fill("Sample good vet");
  await form.getByLabel("Your words").fill("Comes out on Sundays.");
  await form.getByRole("button", { name: "Share it" }).click();
  await expect(friend.page.getByText("Comes out on Sundays.")).toBeVisible();

  await open(page, circle);
  await expect(shared.getByRole("listitem").filter({ hasText: "Sample good vet" })).toContainText("Shared by");
  await unfold(page, "Who is in it");
  await look(page, "ag-circle");
  await removeTwice(page, "Take them out", "Tap again to take them out");
  await expect(page.locator("summary", { hasText: "Who is in it (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Get a new code" }).click();
  await expect(page.getByText(code, { exact: true })).toHaveCount(0);
  await open(friend.page, circle);
  await expect(friend.page.getByText("Sample good vet")).toHaveCount(0);
  await open(stranger.page, circle);
  await expect(stranger.page.getByText("Sample hay price")).toHaveCount(0);

  await open(page, circle);
  await removeTwice(page, "Close this circle", "Tap again to close it for good");
  await expect(page.getByText("This circle is closed. You can still read it")).toBeVisible();
  await expect(page.locator("summary", { hasText: "Share something" })).toHaveCount(0);
  await open(page, HOME);
  await expect(page.locator("summary", { hasText: "Closed circles (1)" })).toBeVisible();
});

test("a checked find goes to a circle; a partner key is asked for, answered by an admin, made once and stopped", async ({ browser }) => {
  const { page, id } = await landMember(browser, "agkey"), admin = await landMember(browser, "agadm");
  const site = `Sample barn site ${id.slice(0, 6)}`; // its own name: both sizes may run at once, and an admin sees every ask
  const [{ id: find }] = await sql<{ id: string }>("insert into horsegpt.open_ag_web_finds (thing_uuid, source_url, fact_key, verified) values (gen_random_uuid(), 'https://example.org/rule', 'sample_hay_rule', true) returning id");
  await open(page, HOME);
  let form = await unfold(page, "Start a circle");
  await form.getByLabel("What to call it").fill("Sample circle");
  await form.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByRole("heading", { name: "Sample circle", level: 1 })).toBeVisible();
  const circle = page.url();
  await open(page, HOME);
  const row = page.getByRole("region", { name: "Checked finds" }).getByRole("listitem").filter({ hasText: "Sample hay rule" }).first();
  form = await unfold(page, "Share it with a circle", row);
  await form.getByRole("button", { name: "Share it" }).click();
  await expect(form.getByText("Shared with the circle.")).toBeVisible();

  form = await unfold(page, "Ask for a key");
  await form.getByLabel("Your program's name").fill(site);
  await form.getByLabel("What it will do").fill("Answers feed questions for my boarders.");
  await form.getByRole("button", { name: "Send it" }).click();
  await expect(page.getByRole("list", { name: "Your asks" })).toContainText("Waiting for an answer");
  await expect(page.getByRole("heading", { name: "Admin: asks for a partner key" })).toHaveCount(0);

  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [admin.id]);
  await open(admin.page, HOME);
  const ask = admin.page.getByRole("region", { name: "Admin: asks for a partner key" }).getByRole("listitem").filter({ has: admin.page.getByText(site) }).last();
  await look(admin.page, "ag-admin");
  await ask.getByLabel("Why").fill("Sample reason for the click test");
  await ask.getByRole("button", { name: "Say yes" }).click();
  await expect.poll(async () => (await sql<{ status: string }>("select status from horsegpt.open_ag_key_asks where owner_id = $1", [id]))[0]?.status).toBe("yes");

  await open(page, HOME);
  await page.getByRole("button", { name: "Make my key" }).click();
  await expect(page.getByText(/Copy this key now, it won't show again: hgpt_[A-Za-z0-9_-]{43}/)).toBeVisible();
  await fits(page);
  await longKeyFits(page, page.getByText(/Copy this key now/));
  await open(page, HOME);
  await expect(page.getByText(/hgpt_/)).toHaveCount(0);
  const keys = page.getByRole("list", { name: "Your keys" });
  await expect(keys).toContainText("This key works");
  await unfold(page, "How to use your key");
  await look(page, "ag-home");
  await removeTwice(page, "Stop this key", "Tap again to stop it for good");
  await expect(keys.getByText("This key is stopped", { exact: true })).toBeVisible();
  await open(page, circle);
  await expect(page.getByRole("link", { name: "https://example.org/rule" })).toBeVisible();
  await sql("delete from horsegpt.open_ag_web_finds where id = $1", [find]);
});

test("Open Ag reads in Spanish", async ({ browser }) => {
  const { page } = await landMember(browser, "ages");
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await open(page, HOME);
  await expect(page.getByRole("heading", { name: "Tus círculos" })).toBeVisible();
  const form = await unfold(page, "Empezar un círculo");
  await form.getByRole("textbox").fill("Vecinos de prueba");
  await fits(page);
  await shot(page, "ag-home-es");
  await form.getByRole("button").click();
  await expect(page.getByRole("heading", { name: "Compartido aquí" })).toBeVisible();
  await fits(page);
  await shot(page, "ag-circle-es");
});

test("Open Ag can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "agoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_open_ag'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, HOME); await expect(page.getByText("Open Ag is off right now")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  } finally { await flag(true); }
});
