import { test, expect } from "@playwright/test";
import { checkA11y, joinWithCode, openPlace, pageAlert, setupInvite, signUpMember, sql, uniqueEmail, uniqueUsername } from "./helpers";

test.describe("signed out", () => {
  test("home and sign-in pages say it is invite-only", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("You join with a personal invite link")).toBeVisible();
    await checkA11y(page, "home");
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await checkA11y(page, "sign-in");
  });

  test("app pages send signed-out visitors to sign in", async ({ page }) => {
    await page.goto("/chat");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fchat/);
  });

  test("a made-up invite link is refused", async ({ page }) => {
    await page.goto("/join/notARealCode1234");
    await expect(page.getByRole("heading", { name: "This invite can’t be used" })).toBeVisible();
    await checkA11y(page, "join-invalid");
  });

  test("an invite only works for the email it was made for", async ({ page }) => {
    const code = await setupInvite(uniqueEmail("right"));
    await page.goto(`/join/${code}?method=email`);
    await checkA11y(page, "join");
    await page.getByLabel("First name").fill("Sam");
    await page.getByLabel("Last name").fill("Wrong");
    await page.getByLabel("Email").fill(uniqueEmail("wrong"));
    await page.getByLabel("Username").fill(uniqueUsername("wrong"));
    await page.getByLabel("18 or older").check();
    await page.getByLabel("Create password").fill("test-password-1234");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(pageAlert(page)).toContainText("sent to a different email");
  });
});

test("invite → sign up → profile set-up → lands in the app; link then works no more", async ({ page, context }) => {
  const email = uniqueEmail("joiner");
  const code = await setupInvite(email);
  await joinWithCode(page, code, email, "Jordan", "Barrel");
  await expect(page.getByRole("heading", { name: "Tell us who you are" })).toBeVisible();
  await checkA11y(page, "setup-form");
  await page.getByLabel("Home town (optional)").fill("Ogden");
  await page.getByRole("button", { name: /^Rider/ }).click();
  await page.getByRole("button", { name: "Next: a few quick questions" }).click();
  await expect(page).toHaveURL(/\/setup\/chat/);
  await page.getByRole("button", { name: "I'm signing up for myself" }).click();
  await checkA11y(page, "setup-chat");
  await page.getByRole("button", { name: "Finish later and review" }).or(page.getByRole("button", { name: "Finish later" })).first().click();
  await page.getByRole("button", { name: "Save my profile" }).first().click();
  await expect(page).toHaveURL(/\/chat/);
  const [acc] = await sql<{ member_no: string; invite_id: string }>(
    `select a.member_no, a.invite_id from horsegpt.accounts a join auth.users u on u.id = a.user_id where u.email = $1`, [email]);
  expect(Number(acc.member_no)).toBeGreaterThan(0);
  await context.clearCookies();
  await page.goto(`/join/${code}`);
  await expect(pageAlert(page)).toContainText("already been used");
});

test("chat answers with a source that opens the horse record", async ({ page }) => {
  // Earlier files add members' own horses by this name, and the answer would cite those first. This one is about the registry record.
  await sql("update horsegpt.animals set name = 'Sample Set Aside' where lower(name) = 'sample dusty echo'");
  await signUpMember(page, "chatter");
  await checkA11y(page, "chat-empty");
  await page.getByLabel("Your question").fill("Tell me about Sample Dusty Echo");
  await page.getByRole("button", { name: "Send" }).click();
  // The answer can cite source 1 more than once; each mark links to the same record.
  const source = page.getByRole("link", { name: /Source 1: SAMPLE DUSTY ECHO/ }).first();
  await expect(source).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/);
  await checkA11y(page, "chat-answer");
  await source.click();
  await expect(page.getByRole("heading", { level: 1, name: "SAMPLE DUSTY ECHO" })).toBeVisible();
});

test("horse lookup and pedigree", async ({ page }) => {
  await signUpMember(page, "looker");
  await openPlace(page, "Horses");
  await checkA11y(page, "horses-empty");
  await page.getByLabel("Registered name").fill("dusty echo");
  await page.getByRole("button", { name: "Search horses" }).click();
  await checkA11y(page, "horses-results");
  await page.getByRole("link", { name: "SAMPLE DUSTY ECHO" }).click();
  await expect(page.getByText("SAMPLE HIGH GROVE").first()).toBeVisible();
  await expect(page.getByText("SAMPLE PRAIRIE HOLLOW").first()).toBeVisible();
  await checkA11y(page, "pedigree");
  await page.goto("/horses?q=zzzz");
  await expect(page.getByText("No horses named like")).toBeVisible();
});

test("make each kind of page, and put a horse inside a farm", async ({ page }) => {
  await signUpMember(page, "maker");
  const kinds: [string, string][] = [["Farm or ranch", "Test Farm"], ["Business", "Test Tack"], ["Rider", "Test Rider"],
    ["Trainer", "Test Trainer"], ["Event", "Test Barrel Race"], ["Event producer", "Test Productions"]];
  const stamp = Date.now();
  for (const [label, name] of kinds) {
    await page.goto("/profiles/new");
    await page.getByLabel(label, { exact: true }).check();
    await page.getByLabel("Name", { exact: true }).fill(`${name} ${stamp}`);
    await page.getByRole("button", { name: "Make page" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
    if (label === "Farm or ranch") await checkA11y(page, "farm-page");
  }
  await page.goto("/profiles?kind=farm");
  await checkA11y(page, "pages-list");
  // This member's own farm (other tests' farms are listed too).
  await page.getByRole("link", { name: new RegExp(`Test Farm ${stamp}`) }).first().click();
  await page.getByRole("link", { name: "Add horse" }).first().click(); // the header button and the empty list both offer it
  await checkA11y(page, "add-horse");
  await page.getByLabel("Registered or show name").fill("Dash Of Test");
  await page.getByLabel("Year foaled").fill("2019");
  await page.getByRole("button", { name: "Add horse" }).click();
  await expect(page.getByText("Dash Of Test", { exact: true })).toBeVisible();
});

test("youth riders must be initials only", async ({ page }) => {
  await signUpMember(page, "parent");
  await page.goto("/profiles/new?kind=rider");
  await page.getByLabel("This rider is under 18.").check();
  await page.getByLabel("Initials", { exact: true }).fill("Jane Doe");
  await page.getByRole("button", { name: "Make page" }).click();
  await expect(pageAlert(page)).toContainText("initials only");
});

test("members invite by email; admin sees all invites and downloads them", async ({ page, context }) => {
  const email = await signUpMember(page, "inviter");
  await page.goto("/invite");
  await checkA11y(page, "invite");
  const friend = uniqueEmail("friend");
  await page.getByLabel("Their cell number or email").fill(friend);
  await page.getByRole("button", { name: "Make invite link" }).click();
  await expect(page.getByText(`Invite link for ${friend} is ready.`)).toBeVisible();
  const link = await page.getByTestId("invite-link").innerText();
  // Open the page fresh (a reload could re-send the form if it was posted before the page finished loading).
  await page.goto("/invite");
  await expect(page.getByRole("heading", { name: friend })).toBeVisible();

  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [email]);
  await page.goto("/admin/invites");
  await checkA11y(page, "admin-invites");
  await page.getByLabel("Search by email, note, code or inviter").fill(friend.slice(0, 12));
  await page.getByRole("button", { name: "Search invites" }).click();
  await expect(page.getByRole("cell", { name: friend })).toBeVisible();
  const csv = await page.request.get("/admin/invites/export");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain(friend);

  await context.clearCookies();
  await page.goto(new URL(link).pathname);
  await joinWithCode(page, new URL(link).pathname.split("/").pop()!, friend, "Friend", "Joined");
  const [row] = await sql<{ inviter: string }>(
    `select inv.email as inviter from horsegpt.accounts a join auth.users u on u.id = a.user_id join auth.users inv on inv.id = a.invited_by where u.email = $1`, [friend]);
  expect(row.inviter).toBe(email);
});
