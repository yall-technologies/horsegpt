import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W11 on made-up numbers: every one of the 22 measurements shows a number on the health card, a lost save
// raises a stop-ship alert once, and an admin acknowledges it.
test("My Horses health card: 22 numbers, a stop-ship alert, acknowledge", async ({ page }) => {
  const email = await signUpMember(page, "mhhealth");
  const [me] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  await sql(`insert into horsegpt.admins (user_id, note) values ($1, 'e2e my horses health') on conflict do nothing`, [me.id]);
  await sql(`insert into horsegpt.sync_ops (op_id, user_id, kind, received_at, kept_until) values (gen_random_uuid(), $1, 'horse_update', now() - interval '25 hours', now() + interval '1 day')`, [me.id]);
  const tracked: [string, string, number][] = [["add_time_ms", "voice", 18000], ["spoken_count_diff", "", 0], ["picker_ms", "", 120], ["public_card_renders", "", 4],
    ["registry_timeouts", "call", 50], ["registry_timeouts", "timeout", 1], ["offline_queue", "", 2], ["repeat_sends", "", 3], ["locked_refusals", "", 1],
    ["voice_fixes", "en:saved", 20], ["voice_fixes", "en:fixed", 2], ["error_screens", "s01:visit", 200], ["error_screens", "s01:error", 1], ["db_cpu", "", 22],
    ["list_ms", "", 40], ["level_ms", "", 1]];
  for (const [m, d, v] of tracked) {
    await sql(`insert into horsegpt.telemetry_daily (day, app, measure, dim, total, n) values (current_date, 'my-horses', $1, $2, $3, 1)
               on conflict (day, app, measure, dim) do update set total = excluded.total, n = 1`, [m, d, v]);
  }
  await sql(`select horsegpt.my_horses_telemetry_roll()`);
  await sql(`insert into horsegpt.telemetry_daily (day, app, measure, dim, total, n) values (current_date, 'my-horses', 'slowest_writes', '', 0, 1)
             on conflict (day, app, measure, dim) do nothing`);
  await sql(`insert into horsegpt.telemetry_daily (day, app, measure, dim, total, n) values (current_date, 'my-horses', 'ai_proposals', 'accepted', 3, 1),
             (current_date, 'my-horses', 'ai_proposals', 'declined', 1, 1) on conflict (day, app, measure, dim) do update set total = excluded.total`);
  await sql(`select horsegpt.my_horses_alerts_run()`);

  await page.goto("/admin/my-horses/health");
  await expect(page.getByRole("heading", { name: "My Horses health", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All 22 measurements" })).toBeVisible();
  await expect(page.getByText("None yet")).toHaveCount(0);
  await checkA11y(page, "my-horses-health");
  const alert = page.getByRole("listitem").filter({ hasText: "Stop-ship. My Horses: Horse saves that never got lost" });
  await expect(alert).toHaveCount(1);
  await alert.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Stop-ship. My Horses: Horse saves that never got lost" })).toHaveCount(0);
});
