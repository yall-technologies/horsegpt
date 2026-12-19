import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W24-W25 on the real database: start a voice call, the call screen with its big controls, hang up before
// anyone answers, and the "Missed voice call" line with Call back. The phone's microphone is a silent stand-in.
test("calls: start, mute, end before an answer, missed-call line with Call back", async ({ page }) => {
  await page.addInitScript(() => {
    const silent = () => {
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      ctx.createOscillator().connect(dest);
      return dest.stream;
    };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => silent(), getDisplayMedia: async () => silent() } });
  });
  const friend = await seedMember("Pal");
  await signUpMember(page, "calls");
  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Call you in five");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;

  await page.getByRole("button", { name: "Voice call" }).click();
  await expect(page).toHaveURL(/\/messages\/call\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Calling…")).toBeVisible();
  await checkA11y(page, "call-screen");
  await page.getByRole("button", { name: "Mute" }).click();
  await expect(page.getByRole("button", { name: "Unmute" })).toBeVisible();
  await page.getByRole("button", { name: "End call" }).click();
  await expect(page).toHaveURL(new RegExp(`/messages/${thread}$`));
  await expect(page.getByText("Missed voice call")).toBeVisible();
  await expect(page.getByRole("button", { name: "Call back" })).toBeVisible();
});
