import { expect, test } from "@playwright/test";
import { checkA11y } from "./helpers";

// Phone-first sign-up (Admin switch phone_signin): invite by phone, join with a number and code, finish a half-done sign-up,
// add or change the number on your account, the backup-email step and the "add your number" banner.
// Runs against the dev mocks (see private-test.spec.ts for how to start them); the mock stands in for Supabase and the
// text-message provider, so none of this is tested against the real database.
//   MOCK_W1B=http://localhost:4013 npx playwright test phone-signup --project=laptop
const MOCK = process.env.MOCK_W1B;
if (process.env.CHROME) test.use({ launchOptions: { executablePath: process.env.CHROME } });

const SIZES = [
  { name: "phone 390x844", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  { name: "laptop 1440x900", use: { viewport: { width: 1440, height: 900 } } },
];
const state = async () => (await fetch(`${MOCK}/__w1b`)).json();
const signedIn = async (page: import("@playwright/test").Page, baseURL: string) => {
  const c = await (await fetch(`${MOCK}/__cookie`)).json();
  await page.context().addCookies([{ name: c.name, value: c.value, url: baseURL }]);
};

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use(size.use);
    test.beforeEach(async () => { await fetch(`${MOCK}/__w1b?reset=1`); });

    test("invite someone by cell number", async ({ page, baseURL }) => {
      await signedIn(page, baseURL!);
      await page.goto("/invite");
      await expect(page.getByLabel("Their cell number or email")).toBeVisible();
      await checkA11y(page, "invite-phone");
      const box = page.getByLabel("Their cell number or email");

      await box.fill("555-0142");
      await page.getByRole("button", { name: "Make invite link" }).click();
      await expect(page.locator(".error-box")).toContainText("10 digits");

      await box.fill("(406) 555-0000");
      await page.getByRole("button", { name: "Make invite link" }).click();
      await expect(page.locator(".error-box")).toContainText("doesn't look like a cell number");

      await box.fill("406 555 0199");
      await page.getByRole("button", { name: "Make invite link" }).click();
      await expect(page.locator(".error-box")).toContainText("25 invites today");

      await box.fill("(406) 555-0142");
      await page.getByRole("button", { name: "Make invite link" }).click();
      await expect(page.locator(".error-box")).toContainText("That number already has an account.");

      await box.fill("(307) 555-0188");
      await expect(page.getByLabel(/Email the invite for me/)).toHaveCount(0);
      await page.getByLabel("Note for you").fill("Met at the barrel race");
      await page.getByRole("button", { name: "Make invite link" }).click();
      await expect(page.getByText("Invite link for +1 (307) 555-0188 is ready.")).toBeVisible();
      await expect(page.getByTestId("invite-link")).toContainText("/join/phoneInviteCode");
      await expect(page.getByRole("link", { name: "Send by email" })).toHaveCount(0);
      expect((await state()).invites[0]).toMatchObject({ phone: "+13075550188", label: "Met at the barrel race", channel: "text" });

      // The list shows the number.
      await page.reload();
      await expect(page.getByRole("heading", { name: "+1 (307) 555-0188" })).toBeVisible();

      // An email still works the old way (the email box is back).
      await box.fill("friend@example.test");
      await expect(page.getByLabel(/Email the invite for me/)).toBeVisible();
    });

    test("join with a number: shows the last digits, then the code, then the email step (skip)", async ({ page }) => {
      await fetch(`${MOCK}/__w1b?noemail=1`);
      await page.goto("/join/phoneInviteCode");
      await expect(page.getByText("This invite was sent to the number ending 23.")).toBeVisible();
      await page.getByLabel("First name").fill("Casey");
      await page.getByLabel("Last name").fill("Rider");
      await page.getByLabel("Username").fill("caseyrider");
      await page.getByLabel("18 or older").check();
      await page.getByLabel("Email (optional)").fill("casey@example.test");
      await page.getByLabel("Cell number").fill("(307) 555-0188");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.locator(".error-box")).toContainText("different number");
      await page.getByLabel("Cell number").fill("512 555 0123");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.getByRole("heading", { name: "Type the code we texted you" })).toBeVisible();
      expect((await state()).texts[0]).toMatchObject({ phone: "+15125550123", create_user: true, data: { invite_code: "phoneInviteCode", contact_email: "casey@example.test" } });
      await page.getByLabel("Digit 1 of 6").fill("123456");

      await expect(page).toHaveURL(/\/setup\/email$/);
      await expect(page.getByRole("heading", { name: "Add an email for backup" })).toBeVisible();
      await checkA11y(page, "email-backup");
      await page.getByRole("link", { name: "Skip for now" }).click();
      await expect(page).toHaveURL(/\/setup$/);
      expect((await state()).user).toEqual([]); // nothing was saved
    });

    test("email step: add an email", async ({ page, baseURL }) => {
      await fetch(`${MOCK}/__w1b?noemail=1`);
      await signedIn(page, baseURL!);
      await page.goto("/setup/email");
      await page.getByLabel("Email").fill("not an email");
      await page.getByRole("button", { name: "Add email" }).click();
      await expect(page.locator(".error-box")).toContainText("Check your email address");
      await page.getByLabel("Email").fill("Casey@Example.test");
      await page.getByRole("button", { name: "Add email" }).click();
      await expect(page).toHaveURL(/\/setup$/);
      expect((await state()).user).toEqual([{ email: "casey@example.test" }]);
    });

    test("finish a half-done sign-up on a used invite", async ({ page }) => {
      await page.goto("/join/usedInviteCode");
      await expect(page.getByRole("heading", { name: "This invite can’t be used" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Started joining with your cell number?" })).toBeVisible();
      await checkA11y(page, "join-resume");
      await page.getByLabel("Cell number").fill("307 555 0188");
      await page.getByRole("button", { name: "Finish here" }).click();
      await expect(page.locator(".error-box").last()).toContainText("can't finish a sign-up for that number");
      await page.getByLabel("Cell number").fill("512 555 0123");
      await page.getByRole("button", { name: "Finish here" }).click();
      await expect(page.getByRole("heading", { name: "Type the code we texted you" })).toBeVisible();
      expect((await state()).texts[0]).toMatchObject({ phone: "+15125550123", resend: true });
      await page.getByLabel("Digit 1 of 6").fill("123456");
      await expect(page).toHaveURL(/\/setup(\/email)?$/);
    });

    test("add and change the cell number on the account page", async ({ page, baseURL }) => {
      await signedIn(page, baseURL!);
      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "Cell number" })).toBeVisible();
      await expect(page.getByText("You haven’t added a cell number yet.")).toBeVisible();
      await page.getByRole("button", { name: "Add my cell number" }).click();
      await checkA11y(page, "account-cell");

      await page.locator("#cell-phone").fill("(406) 555-0142");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.locator(".error-box")).toContainText("That number already has an account.");

      await page.locator("#cell-phone").fill("(307) 555-0188");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.getByText("We sent a 6-digit code to")).toBeVisible();
      expect((await state()).texts.at(-1)).toMatchObject({ phone: "+13075550188", change: true });

      await page.getByLabel("Digit 1 of 6").fill("999999");
      await expect(page.locator(".error-box")).toContainText("wrong or has expired");
      await page.getByLabel("Digit 1 of 6").fill("123456");
      await expect(page.getByText("Your cell number is saved")).toBeVisible();
      await page.reload();
      await expect(page.getByText("+1 (307) 555-0188")).toBeVisible();
      await expect(page.getByRole("button", { name: "Change number" })).toBeVisible();
    });

    test("banner asks members with no number to add one, and can be dismissed", async ({ page, baseURL }) => {
      await signedIn(page, baseURL!);
      await page.goto("/today");
      const banner = page.getByRole("region", { name: "Add your cell number" });
      await expect(banner).toContainText("Add your cell number so you can sign in with a text code.");
      await banner.getByRole("link", { name: "Add it" }).click();
      await expect(page).toHaveURL(/\/account#cell$/);
      await page.goto("/today");
      await page.getByRole("region", { name: "Add your cell number" }).getByRole("button", { name: "Not now" }).click();
      await expect(page.getByRole("region", { name: "Add your cell number" })).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole("region", { name: "Add your cell number" })).toHaveCount(0);
    });

    test("no banner once the member has a number", async ({ page, baseURL }) => {
      await fetch(`${MOCK}/__w1b?phone=15125550123`);
      await signedIn(page, baseURL!);
      await page.goto("/today");
      await expect(page.getByRole("heading").first()).toBeVisible();
      await expect(page.getByRole("region", { name: "Add your cell number" })).toHaveCount(0);
    });
  });
}
