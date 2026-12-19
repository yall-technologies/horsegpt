import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W32 on the real database: a disappearing timer, then a sealed chat whose words are locked on this device
// (the server keeps only the box), then Tighter protection in settings. The other member is a made-up "Sample".
const FRIEND_KEY = { kty: "EC", crv: "P-256", x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU", y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0" };

test("disappearing timer, sealed chat and tighter protection", async ({ page }) => {
  const friend = await seedMember("Sealy");
  await sql(`insert into horsegpt_lockbox.sealed_keys (link_id, public_jwk) select link_id, $2::jsonb from horsegpt_lockbox.links where user_id = $1`,
    [friend.id, JSON.stringify(FRIEND_KEY)]);
  const email = await signUpMember(page, "protect");
  await page.goto("/messages");
  await expect.poll(async () => (await sql<{ n: string }>(
    `select count(*) n from horsegpt_lockbox.sealed_keys k join horsegpt_lockbox.links l on l.link_id = k.link_id
       join auth.users u on u.id = l.user_id where u.email = lower($1)`, [email]))[0].n).toBe("1");

  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Hello from the barn");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const plain = page.url();
  await page.getByText("Chat info").click();
  await page.getByLabel("Disappearing messages").selectOption("24");
  await page.getByRole("button", { name: "Set timer" }).click();
  await expect(page.getByText(/Messages disappear 1 day after/)).toBeVisible();
  await checkA11y(page, "disappearing");

  const sealedButton = page.getByRole("button", { name: "Start a sealed chat" });
  if (!(await sealedButton.isVisible())) await page.getByText("Chat info").click();
  await sealedButton.click();
  await expect(page).not.toHaveURL(plain);
  await expect(page.getByText(/Sealed chat\. Messages are locked/)).toBeVisible();
  await page.getByLabel("Write a sealed message").fill("Gate code 4410");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Gate code 4410")).toBeVisible();
  const thread = page.url().split("/").pop()!;
  const [row] = await sql<{ body: string; box: string }>(
    `select d.body, b.box from horsegpt_lockbox.dm_messages d join horsegpt_lockbox.dm_sealed_boxes b on b.message_id = d.id where d.thread_id = $1`, [thread]);
  expect(row.body).toBe("Sealed message");
  expect(row.box).not.toContain("4410");
  await checkA11y(page, "sealed");

  await page.goto("/messages/settings");
  await page.getByRole("button", { name: "Turn on tighter protection" }).click();
  await expect(page.getByRole("button", { name: "Turn off tighter protection" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sealed chat devices" }).getByRole("listitem")).toHaveCount(1);
  await checkA11y(page, "protection-settings");
});
