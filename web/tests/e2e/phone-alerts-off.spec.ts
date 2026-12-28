import { expect, test } from "@playwright/test";
import { signUpMember } from "./helpers";

test("while Admin has phone alerts off, no screen offers them", async ({ page }) => {
  await signUpMember(page, "alertsoff");
  await page.goto("/notifications/settings");
  await expect(page.getByText("in the app and by email")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Email ?: / }).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Phone alert/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Alerts on this device" })).toHaveCount(0);
  await page.goto("/crm");
  await expect(page.getByRole("heading", { level: 1, name: "Contact list", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Alerts on this device" })).toHaveCount(0);
});
