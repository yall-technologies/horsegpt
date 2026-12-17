import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// Checklist row 92: with the admin video switch off, the chat + button and its "Photos and files" item
// say nothing about videos and the file picker does not offer video files. With it on, they do.
// The switch is global, so this file runs its tests one after another and always turns video back on.
test.describe.configure({ mode: "serial" });

const setVideo = (on: boolean) =>
  sql("insert into horsegpt.feature_switches (key, enabled) values ('video', $1) on conflict (key) do update set enabled = excluded.enabled", [on]);

test.afterAll(async () => { await setVideo(true); });

for (const on of [false, true]) {
  test(`chat + menu ${on ? "offers" : "does not mention"} videos when the video switch is ${on ? "on" : "off"}`, async ({ page }, info) => {
    await setVideo(on);
    await signUpMember(page, on ? "videoon" : "videooff");
    await page.goto("/chat");
    const plus = page.getByRole("button", { name: on ? "Add photos, papers or videos" : "Add photos or papers" });
    await expect(plus).toBeVisible();
    await plus.click();
    const menu = page.getByRole("menu", { name: "Add files" });
    await expect(menu.getByText("Photos and files")).toBeVisible();
    if (on) await expect(menu).toContainText(/videos/i);
    else await expect(menu).not.toContainText(/video/i);
    const accept = (await page.getByTestId("attach-files").getAttribute("accept")) ?? "";
    expect(/video|\.mp4|\.mov/i.test(accept)).toBe(on);
    await page.screenshot({ path: `test-results/row92-${info.project.name}-video-${on ? "on" : "off"}.png` });
  });
}
