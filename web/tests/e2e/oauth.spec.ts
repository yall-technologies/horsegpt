import { test, expect } from "@playwright/test";

// Google / Apple sign-in. The buttons appear only when NEXT_PUBLIC_AUTH_PROVIDERS names them, so CI (switch off)
// checks the switch is honoured and that each failure the callback can send back shows a plain message.
// The full Google/Apple round trip needs the real providers and is checked by hand once they are switched on.
const ON = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "").toLowerCase();

test("sign-in shows Google/Apple buttons only when switched on", async ({ page }) => {
  await page.goto("/sign-in");
  const google = page.getByRole("button", { name: "Continue with Google" });
  const apple = page.getByRole("button", { name: "Continue with Apple" });
  if (ON.includes("google")) await expect(google).toBeVisible(); else await expect(google).toHaveCount(0);
  if (ON.includes("apple")) await expect(apple).toBeVisible(); else await expect(apple).toHaveCount(0);
});

for (const [kind, text] of [
  ["not_invited", "HorseGPT is invite-only"],
  ["cancelled", "Sign-in was cancelled"],
  ["failed", "didn’t go through"],
] as const) {
  test(`sign-in explains a ${kind} Google/Apple return`, async ({ page }) => {
    await page.goto(`/sign-in?oauth=${kind}`);
    await expect(page.locator("p.error-box[role=alert]")).toContainText(text);
  });
}

test("callback turns a provider error into a plain message", async ({ page }) => {
  await page.goto("/auth/callback?error=server_error&error_description=Database+error+saving+new+user");
  await expect(page).toHaveURL(/\/sign-in\?oauth=not_invited/);
  await expect(page.locator("p.error-box[role=alert]")).toContainText("HorseGPT is invite-only");
});
