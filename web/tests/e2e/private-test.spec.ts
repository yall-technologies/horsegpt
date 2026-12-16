import { expect, test } from "@playwright/test";
import { checkA11y } from "./helpers";

// Private-test screens: phone sign-in (PHONE_SIGNIN=1) and the Send feedback sheet (FEEDBACK_BUTTON=1 or TESTER_MODE=1).
// Runs against the dev mocks, not the local Supabase stack (it has no text-message provider):
//   node scripts/mock-supabase.mjs & UPSTREAM=http://localhost:4011 node scripts/mock-w1b.mjs &
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4013 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock npm run build
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4013 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock PHONE_SIGNIN=1 FEEDBACK_BUTTON=1 npm run start &
//   MOCK_W1B=http://localhost:4013 npx playwright test private-test --project=laptop
const MOCK = process.env.MOCK_W1B;
test.skip(!MOCK, "needs scripts/mock-w1b.mjs (set MOCK_W1B)");
if (process.env.CHROME) test.use({ launchOptions: { executablePath: process.env.CHROME } });

const SIZES = [
  { name: "phone 390x844", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  { name: "laptop 1440x900", use: { viewport: { width: 1440, height: 900 } } },
];

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use(size.use);
    test.beforeEach(async () => { await fetch(`${MOCK}/__w1b?reset=1`); });

    test("sign in with a cell number and a texted code", async ({ page }) => {
      await page.goto("/sign-in?next=/today");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Use email instead" })).toBeVisible();
      await expect(page.getByLabel("Country")).toHaveValue("US");
      await checkA11y(page, "sign-in-phone");

      // A bad number is caught before any text goes out.
      await page.getByLabel("Cell number").fill("555 0123");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.locator(".error-box")).toContainText("10 digits");

      await page.getByLabel("Cell number").fill("(512) 555-0123");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.getByRole("heading", { name: "Type the code we texted you" })).toBeVisible();
      await expect(page.getByText("+1 (512) 555-0123")).toBeVisible();
      const sent = await (await fetch(`${MOCK}/__w1b`)).json();
      expect(sent.texts[0]).toMatchObject({ phone: "+15125550123", create_user: false });
      await expect(page.getByRole("button", { name: /Send a new code in \d+s/ })).toBeDisabled();
      await checkA11y(page, "sign-in-code");

      // Wrong code: clear message, boxes emptied.
      await page.getByLabel("Digit 1 of 6").fill("999999");
      await expect(page.locator(".error-box")).toContainText("wrong or has expired");
      await expect(page.getByLabel("Digit 1 of 6")).toHaveValue("");

      // Paste the right code into the first box: all six fill and it signs in.
      await page.getByLabel("Digit 1 of 6").focus();
      await page.evaluate(() => {
        const dt = new DataTransfer();
        dt.setData("text", "123 456");
        document.activeElement?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await expect(page).toHaveURL(/\/today$/);
    });

    test("email sign-in is one link away and the phone path comes back", async ({ page }) => {
      await page.goto("/sign-in");
      await page.getByRole("link", { name: "Use email instead" }).click();
      await expect(page.getByLabel("Email")).toBeVisible();
      await expect(page.getByLabel("Password")).toBeVisible();
      await page.getByRole("link", { name: "Use your cell number instead" }).click();
      await expect(page.getByLabel("Cell number")).toBeVisible();
    });

    test("join from an invite with a cell number", async ({ page }) => {
      await page.goto("/join/sampleInviteCode");
      await expect(page.getByLabel("Cell number")).toBeVisible();
      await expect(page.getByLabel(/Email/)).toBeVisible(); // optional
      await page.getByLabel("First name").fill("Casey");
      await page.getByLabel("Last name").fill("Rider");
      await page.getByLabel("13 to 17").check();
      await page.getByLabel("Cell number").fill("512 555 0123");
      await page.getByRole("button", { name: "Text me a code" }).click();
      await expect(page.getByRole("heading", { name: "Type the code we texted you" })).toBeVisible();
      const sent = await (await fetch(`${MOCK}/__w1b`)).json();
      expect(sent.texts[0]).toMatchObject({ phone: "+15125550123", create_user: true, data: { invite_code: "sampleInviteCode", age_group: "13_17" } });
      await page.getByLabel("Digit 1 of 6").fill("123456");
      await expect(page).toHaveURL(/\/setup$/);
    });

    test("send feedback with a screenshot", async ({ page, baseURL }) => {
      const c = await (await fetch(`${MOCK}/__cookie`)).json();
      await page.context().addCookies([{ name: c.name, value: c.value, url: baseURL! }]);
      await page.goto("/today");
      if (size.use.isMobile) {
        await page.getByRole("button", { name: "Send feedback" }).click();
      } else {
        await page.getByRole("button", { name: "Account menu" }).click();
        await page.getByRole("menuitem", { name: "Send feedback" }).click();
      }
      const sheet = page.getByRole("dialog", { name: "Send feedback" });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByText("/today")).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Send feedback" })).toBeDisabled();
      await checkA11y(page, "feedback-sheet");
      await sheet.getByLabel("What happened?").fill("The calendar didn't show my Saturday entry.");
      await sheet.locator('input[type="file"]').setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
      await expect(sheet.getByText("shot.png")).toBeVisible();
      await sheet.getByRole("button", { name: "Send feedback" }).click();
      await expect(sheet.getByRole("status")).toContainText("Thanks. The HorseGPT team got it.");
      const log = await (await fetch(`${MOCK}/__w1b`)).json();
      expect(log.uploads[0].key).toMatch(/^support\/00000000-0000-4000-8000-000000000001\/feedback-[0-9a-f-]{36}\.png$/);
      expect(log.tickets[0]).toMatchObject({ topic: "problem", subject: "[tester feedback] The calendar didn't show my Saturday entry.", page_url: "/today" });
      expect(log.tickets[0].body).toMatch(/App version: local/);
      expect(log.tickets[0].screenshot_path).toBe(log.uploads[0].key.replace(/^support\//, ""));
      await sheet.getByRole("button", { name: "Close" }).first().click();
      await expect(sheet).toBeHidden();

      // Admin: the Tester feedback filter shows only feedback.
      await page.goto("/admin/support?status=feedback");
      await expect(page.getByRole("link", { name: /\[tester feedback\] The calendar/ })).toBeVisible();
      await expect(page.getByText("Charged twice for Plus")).toHaveCount(0);
    });
  });
}
