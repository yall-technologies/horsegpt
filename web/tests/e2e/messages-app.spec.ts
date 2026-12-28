import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, sql } from "./helpers";
import { another, join, options, pair, say } from "./messages-helpers";

// The Messages app from start to finish on the real database: two members write to each other, a page answers by itself,
// a group starts, a message waits without a signal, and a parent sees and stops a child's chats.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("two members talk: read mark, reply, reaction, changed words, a photo, and delete", async ({ page, browser }) => {
  const { a, b } = await pair(page, browser);
  // Nothing else on the page (the AI button, the tab bar) may lie over the box that sends.
  await a.page.getByLabel("Write a message", { exact: true }).fill("x");
  const covered = await a.page.getByRole("button", { name: "Send", exact: true }).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left + 2, r.right - 2].some((x) => !el.contains(document.elementFromPoint(x, r.top + r.height / 2))); });
  expect(covered).toBe(false);
  await a.page.getByLabel("Write a message", { exact: true }).fill("");
  await expect(a.page.getByText("Seen", { exact: true })).toBeVisible({ timeout: 15_000 });
  await (await options(b.page, "blue halter")).getByRole("button", { name: "Got it" }).click();
  await expect(b.page.getByRole("button", { name: "Got it: 1" })).toBeVisible();
  await (await options(b.page, "blue halter")).getByRole("button", { name: "Reply" }).click();
  await expect(b.page.getByText(/^Answering/)).toBeVisible();
  await say(b.page, "Yes, it's in my truck");
  await expect(b.page.getByRole("link", { name: /^Answering/ })).toBeVisible();
  await (await options(b.page, "in my truck")).getByRole("button", { name: "Change the words" }).click();
  await b.page.getByLabel("Change your message").fill("Yes, it's in my trailer");
  await b.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(b.page.getByText("Edited")).toBeVisible();
  await expect(a.page.getByText("Yes, it's in my trailer")).toBeVisible({ timeout: 15_000 });
  await (await options(a.page, "in my trailer")).getByRole("button", { name: "See what it said before" }).click();
  await expect(a.page.getByText("Yes, it's in my truck")).toBeVisible();
  await a.page.getByRole("button", { name: "Close", exact: true }).click();

  await a.page.getByLabel("Photos and videos").setInputFiles({ name: "halter.png", mimeType: "image/png", buffer: PNG });
  await expect(a.page.getByText("Ready", { exact: true })).toBeVisible();
  await a.page.getByLabel("Describe the photo (optional)").fill("A blue halter on a hook");
  await a.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(a.page.getByRole("button", { name: "Open photo: A blue halter on a hook" })).toBeVisible();
  await expect(b.page.getByRole("button", { name: "Open photo: A blue halter on a hook" })).toBeVisible({ timeout: 15_000 });
  await checkA11y(a.page, "chat");

  const menu = await options(a.page, "blue halter?", "first");
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await menu.getByRole("button", { name: "Tap again to delete it for everyone" }).click();
  await expect(a.page.getByText("Can you bring the blue halter?")).toHaveCount(0);
  await expect(b.page.getByText("That message was removed.")).toBeVisible({ timeout: 15_000 });
  await b.close();
});

const add = (page: Page) => page.getByRole("button", { name: "Add a photo, file, horse or poll" }).click();
test("a vote is counted for both people", async ({ page, browser }) => {
  const { a, b } = await pair(page, browser);
  await add(a.page);
  await a.page.getByRole("button", { name: "A question to vote on" }).click();
  await a.page.getByLabel("Your question").fill("Which day do we haul?");
  await a.page.getByLabel("Choice 1").fill("Friday");
  await a.page.getByLabel("Choice 2").fill("Saturday");
  await a.page.getByRole("button", { name: "Send the question" }).click();
  await expect(a.page.getByRole("group", { name: "Which day do we haul?" })).toBeVisible();
  await b.page.getByRole("button", { name: /Saturday/ }).click({ timeout: 15_000 });
  await expect(b.page.getByRole("button", { name: /Saturday/ })).toHaveAttribute("aria-pressed", "true");
  await expect(a.page.getByRole("button", { name: /Saturday.*1/ })).toBeVisible({ timeout: 15_000 });
  await b.close();
});

test("a message set for later goes out by the timed job with Messages closed, and the screen says when it can't", async ({ page, browser }) => {
  const { a, b, chat } = await pair(page, browser);
  const setOne = async (words: string, promise: RegExp) => {
    await a.page.goto(`/messages/${chat}`);
    await add(a.page);
    await a.page.getByRole("button", { name: "Send a message later" }).click();
    await a.page.getByRole("textbox", { name: "Message", exact: true }).last().fill(words);
    await a.page.getByRole("button", { name: "Set to send" }).click();
    await expect(a.page.getByRole("status").filter({ hasText: promise })).toBeVisible();
    await a.page.goto("/messages/later");
    await expect(a.page.getByText(words)).toBeVisible();
  };
  // The schedule isn't running: no promise of a time, and the next person who opens Messages sends it.
  await sql(`update horsegpt_lockbox.msg_later_timer set ran_at = null`);
  await setOne("Leaving in ten minutes", /goes out the next time anyone opens Messages/);
  await expect(a.page.getByText(/Timed sending isn't running right now/)).toBeVisible();
  await checkA11y(a.page, "send-later");
  await sql(`update horsegpt_lockbox.msg_later set due_at = now() - interval '1 minute' where chat = $1`, [chat]);
  await expect(b.page.getByText("Leaving in ten minutes")).toBeVisible({ timeout: 15_000 });

  // The schedule runs: both leave Messages, and it still goes out, once.
  await sql(`select horsegpt.msg_later_round()`);
  await setOne("Trailer is loaded", /It sends by itself within a few minutes/);
  await expect(a.page.getByText(/Timed sending isn't running/)).toHaveCount(0);
  for (const who of [a, b]) await who.page.goto("/today");
  await sql(`update horsegpt_lockbox.msg_later set due_at = now() - interval '1 minute' where chat = $1 and status = 'waiting'`, [chat]);
  for (let i = 0; i < 2; i += 1) await sql(`select horsegpt.msg_later_round()`);
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.dm_messages where thread_id = $1 and body = 'Trailer is loaded'`, [chat]);
  expect(Number(n.n)).toBe(1);
  await b.page.goto(`/messages/${chat}`);
  await expect(b.page.getByText("Trailer is loaded")).toBeVisible();
  await b.close();
});

test("with send later switched off, the empty list doesn't say to tap a button that isn't there, in English or Spanish", async ({ page, context, baseURL, browser }) => {
  test.setTimeout(120_000);
  const { a, b, chat } = await pair(page, browser);
  await a.page.goto("/messages/later");
  await expect(a.page.getByText("In a chat, tap the plus sign, then Send a message later.")).toBeVisible();
  try {
    await sql(`update horsegpt.feature_flags set enabled = false where key = 'message_schedule'`);
    await a.page.reload();
    await expect(a.page.getByText(/Sending later and reminders about messages are switched off right now/)).toBeVisible();
    await expect(a.page.getByText(/tap the plus sign/)).toHaveCount(0);
    await checkA11y(a.page, "send-later-off");
    // The chat asks for its switches again after 15 seconds, so look until the button is gone.
    await expect(async () => {
      await a.page.goto(`/messages/${chat}`);
      await add(a.page);
      await expect(a.page.getByRole("button", { name: "A horse", exact: true })).toBeVisible({ timeout: 5000 });
      await expect(a.page.getByRole("button", { name: "Send a message later" })).toHaveCount(0, { timeout: 1500 });
    }).toPass({ timeout: 40_000 });
    await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
    await a.page.goto("/messages/later");
    await expect(a.page.getByText(/Enviar después y los recordatorios sobre mensajes están apagados ahora/)).toBeVisible();
    await expect(a.page.getByText(/toca el signo más/)).toHaveCount(0);
  } finally {
    await sql(`update horsegpt.feature_flags set enabled = true where key = 'message_schedule'`);
  }
  await b.close();
});

test("a message written without a signal goes out once, by itself", async ({ page, browser }) => {
  const { a, b, chat } = await pair(page, browser);
  await a.page.context().setOffline(true);
  await a.page.getByLabel("Write a message", { exact: true }).fill("No bars out here");
  await a.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(a.page.getByText(/It goes out by itself/)).toBeVisible();
  await a.page.context().setOffline(false);
  await expect(b.page.getByText("No bars out here")).toBeVisible({ timeout: 25_000 });
  await expect(a.page.getByText(/It goes out by itself/)).toHaveCount(0, { timeout: 15_000 });
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.dm_messages where thread_id = $1 and body = 'No bars out here'`, [chat]);
  expect(Number(n.n)).toBe(1);
  await b.close();
});

test("a stranger's message waits in Requests until it is accepted", async ({ page, browser }) => {
  const a = await join(page, "stranger");
  const b = await another(browser, "asked");
  await a.page.goto(`/messages/new?to=${b.id}`);
  await a.page.getByLabel(/Message to/).fill("Is your gelding still for sale?");
  await a.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(a.page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await b.page.goto("/messages");
  await expect(b.page.getByText("No messages yet")).toBeVisible();
  await b.page.getByRole("link", { name: "Requests (1)" }).click();
  await b.page.getByRole("list", { name: "Conversations" }).getByRole("link").first().click();
  await expect(b.page.getByText(/wants to message you/)).toBeVisible();
  await checkA11y(b.page, "request");
  await b.page.getByRole("button", { name: "Accept" }).click();
  await say(b.page, "Yes, come see him");
  await expect(a.page.getByText("Yes, come see him")).toBeVisible({ timeout: 15_000 });
  await b.close();
});

test("start a group chat, name someone, then mute, pin and archive it", async ({ page, browser }) => {
  const a = await join(page, "crew");
  const b = await another(browser, "crewmate");
  const last = `Crew${randomUUID().slice(0, 6)}`;
  await sql(`update horsegpt.accounts set first_name = 'Robin', last_name = $2 where user_id = $1`, [b.id, last]);
  await a.page.goto("/messages/new/group");
  await a.page.getByLabel("Name of the chat").fill("Saturday haul");
  await a.page.getByLabel("Add people").fill(last);
  await a.page.getByRole("list", { name: "Members found" }).getByRole("button").first().click();
  await checkA11y(a.page, "new-group-chat");
  await a.page.getByRole("button", { name: "Start the chat" }).click();
  await expect(a.page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const chat = a.page.url().split("/").pop()!;
  await sql(`update horsegpt.group_members set status = 'active', joined_at = now() where group_id = $1`, [chat]);
  await a.page.reload();
  const box = a.page.getByLabel("Write a message to the group");
  await box.fill("Meet at six @R");
  await a.page.getByRole("button", { name: /^@Robin/ }).click();
  await a.page.getByRole("button", { name: "Send", exact: true }).click();
  await b.page.goto("/messages?show=groups");
  await b.page.getByRole("link", { name: /Saturday haul/ }).click();
  await expect(b.page.getByText(/Meet at six @Robin/)).toBeVisible();
  await b.page.getByRole("link", { name: "Chat details" }).click();
  await expect(b.page.getByRole("heading", { name: "2 people" })).toBeVisible();
  await checkA11y(b.page, "chat-details");
  await b.page.getByRole("button", { name: "Mute for 8 hours" }).click();
  await expect(b.page.getByText(/^Muted until/)).toBeVisible();
  await b.page.getByRole("button", { name: "Pin to the top" }).click();
  await expect(b.page.getByRole("button", { name: "Unpin" })).toBeVisible();
  await b.page.getByRole("button", { name: "Archive this chat" }).click();
  await expect(b.page).toHaveURL(/\/messages$/);
  await expect(b.page.getByRole("link", { name: /Saturday haul/ })).toHaveCount(0);
  await b.page.goto("/messages?show=archived");
  await expect(b.page.getByRole("link", { name: /Saturday haul/ })).toBeVisible();
  await b.close();
});

test("a page answers by itself, sends news to followers, and its owner replies as the page", async ({ page, browser }) => {
  const owner = await join(page, "pageowner");
  const slug = `sample-${randomUUID().slice(0, 8)}`;
  const [p] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Creek Farm') returning id`, [owner.id, slug]);
  await owner.page.goto(`/messages/pages/${p.id}`);
  await owner.page.getByLabel("Hello message (optional)").fill("Thanks for writing. We answer before noon.");
  await owner.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(owner.page.getByText("Saved.", { exact: true })).toBeVisible();
  await owner.page.getByLabel("Short name").fill("Lesson prices");
  await owner.page.getByLabel("Reply", { exact: true }).fill("Lessons are 60 dollars an hour.");
  await owner.page.getByLabel(/Answer by itself/).fill("price, cost");
  await owner.page.getByRole("button", { name: "Add reply" }).click();
  await expect(owner.page.getByText("Lessons are 60 dollars an hour.").first()).toBeVisible();
  await checkA11y(owner.page, "page-replies");

  const b = await another(browser, "pagefan");
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'profile', $2)`, [b.id, p.id]);
  await b.page.goto(`/profiles/${slug}`);
  await b.page.getByRole("button", { name: "Message", exact: true }).click();
  await expect(b.page.getByRole("heading", { name: "Sample Creek Farm" })).toBeVisible();
  await say(b.page, "What is the price for a lesson?");
  await expect(b.page.getByText("Thanks for writing. We answer before noon.")).toBeVisible({ timeout: 15_000 });
  await expect(b.page.getByText("Lessons are 60 dollars an hour.")).toBeVisible({ timeout: 15_000 });

  await owner.page.reload();
  await owner.page.getByLabel("Your news").fill("Open barn on Sunday");
  await owner.page.getByRole("button", { name: "Send to followers" }).click();
  await expect(owner.page.getByRole("button", { name: "Take it back" })).toBeVisible();
  await b.page.goto("/messages?show=updates");
  await expect(b.page.getByText("Open barn on Sunday")).toBeVisible();
  await owner.page.goto("/messages?show=pages");
  await owner.page.getByRole("list", { name: "Conversations" }).getByRole("link").first().click();
  await say(owner.page, "See you at ten");
  await expect(async () => { await b.page.goto("/messages?show=pages"); await expect(b.page.getByText(/See you at ten/)).toBeVisible(); }).toPass();
  await b.close();
});

test("a linked parent sees a child's chats and can turn private messages off", async ({ page, browser }) => {
  const { a, b, chat } = await pair(page, browser);
  // Ages are fixed at sign-up, so the test member is made younger with the database's own guards off.
  await sql(`begin; set local session_replication_role = replica; update horsegpt.accounts set adult_on = (current_date + interval '3 years')::date, is_18_plus = false, age_group = '13_17' where user_id = '${b.id}'; commit`);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship, approved_at)
    select g.link_id, m.link_id, 'parent', now() from horsegpt_lockbox.links g, horsegpt_lockbox.links m where g.user_id = $1 and m.user_id = $2`, [a.id, b.id]);
  await a.page.goto(`/parent/${b.id}`);
  await a.page.getByRole("link", { name: /^With/ }).click();
  await expect(a.page.getByText("Can you bring the blue halter?")).toBeVisible();
  await checkA11y(a.page, "parent-chat");
  await a.page.goto(`/parent/${b.id}`);
  await a.page.getByText(/^What .* can use$/).click();
  await a.page.getByLabel(/Private messages/).uncheck();
  await a.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(a.page.getByText(/Your child gets a note/)).toBeVisible();
  // The parent's own chat with the child stays open.
  await b.page.goto(`/messages/${chat}`);
  await expect(b.page.getByLabel("Write a message", { exact: true })).toBeVisible();
  await b.close();
});

test("message settings and saved messages keep what was picked", async ({ page, browser }) => {
  const { b } = await pair(page, browser);
  await (await options(b.page, "blue halter")).getByRole("button", { name: "Save for yourself" }).click();
  await expect(b.page.getByText("Saved", { exact: true })).toBeVisible();
  await b.page.goto("/messages/saved");
  await b.page.getByRole("link", { name: /blue halter/ }).click();
  await expect(b.page.getByText("Go to the newest messages")).toBeVisible();
  await expect(b.page.getByText("Can you bring the blue halter?")).toBeVisible();
  await b.page.goto("/messages/settings");
  await b.page.getByLabel(/Only people I know/).check();
  await b.page.getByLabel(/Show when I read a message/).uncheck();
  await b.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(b.page.getByText("Saved.", { exact: true })).toBeVisible();
  await b.page.reload();
  await expect(b.page.getByLabel(/Only people I know/)).toBeChecked();
  await expect(b.page.getByLabel(/Show when I read a message/)).not.toBeChecked();
  await checkA11y(b.page, "message-settings");
  await b.close();
});

test("a private chat leads to asking that person for money", async ({ page, browser }) => {
  const { a, b } = await pair(page, browser);
  const [to] = await sql<{ handle: string }>(`select public_handle as handle from horsegpt.accounts where user_id = $1`, [b.id]);
  await a.page.getByRole("link", { name: "Ask for money" }).click();
  await expect(a.page).toHaveURL(new RegExp(`/wallet/request\\?to=${to.handle}$`));
  await b.close();
});
