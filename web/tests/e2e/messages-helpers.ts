import { expect, type Browser, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// People and chats the Messages click tests start from.
export type Member = { page: Page; id: string; no: number; email: string; close: () => Promise<void> };

export async function join(page: Page, tag: string, close = async () => {}): Promise<Member> {
  const email = await signUpMember(page, tag);
  const [r] = await sql<{ id: string; member_no: string }>(`select u.id, a.member_no from auth.users u join horsegpt.accounts a on a.user_id = u.id where u.email = $1`, [email]);
  return { page, id: r.id, no: Number(r.member_no), email, close };
}
export async function another(browser: Browser, tag: string): Promise<Member> {
  const ctx = await browser.newContext();
  return join(await ctx.newPage(), tag, () => ctx.close());
}
/** The first message between two members, who follow each other from here on. Returns the chat's id; the writer has it open. */
export async function firstMessage(page: Page, from: string, to: string, words: string): Promise<string> {
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2), ($2, 'member', $1) on conflict do nothing`, [from, to]);
  await page.goto(`/messages/new?to=${to}`);
  await page.getByLabel(/Message to/).fill(words);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}
/** Two members who follow each other, with one message sent, both looking at the chat. */
export async function pair(page: Page, browser: Browser) {
  const a = await join(page, "writer");
  const b = await another(browser, "reader");
  const chat = await firstMessage(a.page, a.id, b.id, "Can you bring the blue halter?");
  await b.page.goto(`/messages/${chat}`);
  await expect(b.page.getByText("Can you bring the blue halter?")).toBeVisible();
  return { a, b, chat };
}
export const say = async (page: Page, words: string) => {
  await page.getByLabel("Write a message", { exact: true }).fill(words);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("list", { name: "Messages" }).getByText(words)).toBeVisible();
};
/** Opens the menu of one message. */
export const options = async (page: Page, words: string, which: "first" | "last" = "last") => {
  const row = page.getByRole("list", { name: "Messages" }).getByRole("listitem").filter({ hasText: words })[which]();
  await row.hover();
  await row.getByRole("button", { name: "Message options" }).click();
  return page.getByRole("dialog", { name: "Message" });
};
