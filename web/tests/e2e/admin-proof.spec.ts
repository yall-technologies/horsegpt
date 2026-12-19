import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Admin Studio: the Process proof screen (locked playbooks, steps still owed) and the Switches screen (every on/off
// switch flipped with a reason). Each test leaves a full-page picture in the click-through report as screen proof.

test("admin sees the locked playbooks and what proof is still owed", async ({ page }, info) => {
  const email = await signUpMember(page, `proof-${info.project.name}`);
  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [email]);
  await page.goto("/admin/process-proof");
  await expect(page.getByRole("heading", { level: 1, name: "Process proof" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Locked playbooks \(\d+\)/ })).toBeVisible();
  await expect(page.getByText("mini-app", { exact: true })).toBeVisible();
  await checkA11y(page, "admin-process-proof");
  await info.attach("process-proof", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
});

test("admin flips a switch with a reason and it holds after a reload", async ({ page }, info) => {
  const email = await signUpMember(page, `switch-${info.project.name}`);
  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [email]);
  const key = `sample_switch_${info.project.name.replace(/\W/g, "_")}`;
  await sql(`insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ($1, false, false, 'Sample switch for the click-through.')
    on conflict (key) do update set enabled = false`, [key]);
  await page.goto("/admin/switches");
  await expect(page.getByRole("heading", { level: 1, name: "Switches" })).toBeVisible();
  await checkA11y(page, "admin-switches");
  await info.attach("switches", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  const row = page.locator("form").filter({ hasText: key.replaceAll("_", " ") });
  await row.getByLabel("Reason (saved in the audit log)").fill("Click-through check of the Switches screen");
  await row.getByRole("button", { name: "Switch on" }).click();
  await expect(page.getByText("Switched on. Works right away.")).toBeVisible();
  const saved = await sql<{ enabled: boolean }>(`select enabled from horsegpt.feature_flags where key = $1`, [key]);
  expect(saved[0]?.enabled).toBe(true);
  await page.reload();
  await expect(page.locator("form").filter({ hasText: key.replaceAll("_", " ") }).getByText("On", { exact: true })).toBeVisible();
});
