import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

// A chat left open gets new messages by itself, and catches up right after the signal was gone.
const OUT_MS = Number(process.env.CATCH_UP_OUT_MS ?? 12_000);

test("an open chat and the inbox catch up without a reload", async ({ page, context }) => {
  test.setTimeout(90_000 + OUT_MS);
  await signInAsMember(page);
  const [me] = await sql<{ id: string }>(`select id from auth.users where lower(email) = lower($1)`, [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"]);
  const [mine] = await sql<{ link_id: string }>(`select link_id from horsegpt_lockbox.links where user_id = $1`, [me.id]);
  const [theirs] = await sql<{ link_id: string }>(`select link_id from horsegpt_lockbox.links where user_id <> $1 limit 1`, [me.id]);
  const thread = randomUUID();
  await sql(`insert into horsegpt_lockbox.dm_threads (id) values ($1)`, [thread]);
  await sql(`insert into horsegpt_lockbox.dm_members (thread_id, link_id) values ($1, $2), ($1, $3)`, [thread, mine.link_id, theirs.link_id]);
  const say = async (body: string) => {
    await sql(`insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body) values ($1, $2, $3)`, [thread, theirs.link_id, body]);
    await sql(`update horsegpt_lockbox.dm_threads set last_message_at = now() where id = $1`, [thread]);
  };
  try {
    await say("sample one");
    await page.goto(`/messages/${thread}`);
    await expect(page.getByText("sample one")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });
    const box = page.getByRole("textbox").last();
    await box.fill("half a reply");
    await say("sample two");
    await expect(page.getByText("sample two")).toBeVisible({ timeout: 20_000 });

    await context.setOffline(true);
    await say("sample three");
    await page.waitForTimeout(OUT_MS);
    await expect(page.getByText("sample three")).toHaveCount(0);
    await context.setOffline(false);
    await expect(page.getByText("sample three")).toBeVisible({ timeout: 8000 });
    await expect(box).toHaveValue("half a reply");
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);

    await page.goto("/messages");
    await say("sample four");
    await expect(page.getByText("sample four")).toBeVisible({ timeout: 20_000 });
  } finally {
    await sql(`delete from horsegpt_lockbox.dm_messages where thread_id = $1`, [thread]);
    await sql(`delete from horsegpt_lockbox.dm_members where thread_id = $1`, [thread]);
    await sql(`delete from horsegpt_lockbox.dm_threads where id = $1`, [thread]);
  }
});
