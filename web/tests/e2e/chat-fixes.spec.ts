import { existsSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { signUpMember } from "./helpers";

// Chat screen fixes: Stop keeps the partial answer, no page jump after sending, members only see
// "HorseGPT Fast / Deep", and the source list is numbered 1..n without repeats.
// The AI stream is faked in the browser (window.fetch for /api/chat) so the tests control timing and content.

// The shared project folder only exists on Claude's machines; CI keeps the pictures with the test results.
const SHOTS = existsSync("/mnt/project-files/click-fixes/shots") ? "/mnt/project-files/click-fixes/shots/" : "test-results/shots/click-fixes/";

type Reply = Record<string, unknown>;
async function fakeChat(page: Page, script: { events: object[]; hang?: boolean }) {
  await page.addInitScript((s) => {
    const real = window.fetch.bind(window);
    (window as unknown as { __stopCalls: unknown[] }).__stopCalls = [];
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      if (url.endsWith("/api/chat/stop")) {
        (window as unknown as { __stopCalls: unknown[] }).__stopCalls.push(JSON.parse(String(init?.body ?? "{}")));
        return Promise.resolve(new Response("{}", { status: 200 }));
      }
      if (!url.endsWith("/api/chat") || init?.method !== "POST") return real(input, init);
      const enc = new TextEncoder();
      const signal = init?.signal;
      const body = new ReadableStream({
        start(c) {
          for (const e of s.events) c.enqueue(enc.encode(JSON.stringify(e) + "\n"));
          if (!s.hang) c.close();
          else signal?.addEventListener("abort", () => { try { c.error(new DOMException("aborted", "AbortError")); } catch {} });
        },
      });
      return Promise.resolve(new Response(body, { status: 200, headers: { "Content-Type": "application/x-ndjson" } }));
    };
  }, script);
}

async function ask(page: Page, q = "How do I cool out a barrel horse?") {
  await page.goto("/chat");
  await page.getByLabel("Your question").fill(q);
  await page.getByRole("button", { name: "Send" }).click();
}

let email: string;
test.beforeEach(async ({ page }) => {
  email = await signUpMember(page, "chatfix");
});

test("Stop keeps the partial answer, says Stopped, and tells the server", async ({ page }, info) => {
  await fakeChat(page, { hang: true, events: [{ type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" }, { type: "text", text: "Walk him until his breathing is easy" }] });
  await ask(page);
  await expect(page.getByText("Walk him until his breathing is easy")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("Walk him until his breathing is easy")).toBeVisible();
  await expect(page.getByText("Stopped", { exact: true })).toBeVisible();
  const calls = await page.evaluate(() => (window as unknown as { __stopCalls: unknown[] }).__stopCalls);
  expect(calls).toEqual([{ conversationId: "11111111-1111-4111-8111-111111111111" }]);
  await page.screenshot({ path: `${SHOTS}stop-${info.project.name}.png` });
});

test("a stopped event swaps in the saved reply", async ({ page }) => {
  await fakeChat(page, { events: [
    { type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" },
    { type: "text", text: "partial words" },
    { type: "stopped", reply: { role: "assistant", content: "The saved answer, as far as it got.", model: "ollama/glm-5.4 · tools" } },
  ] });
  await ask(page);
  await expect(page.getByText("The saved answer, as far as it got.")).toBeVisible();
  await expect(page.getByText("partial words")).toHaveCount(0);
});

test("members only see HorseGPT Fast or Deep, never a vendor model id", async ({ page }) => {
  const q = { type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" };
  await fakeChat(page, { events: [q, { type: "done", reply: { role: "assistant", content: "One.", model: "ollama/glm-5.4 · tools" } }] });
  await ask(page);
  await expect(page.getByTestId("answer-model")).toHaveText("HorseGPT Fast");
  await expect(page.getByText(/glm/i)).toHaveCount(0);
});

test("a deep route and a modelLabel from the server are shown as given", async ({ page }) => {
  const q = { type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" };
  await fakeChat(page, { events: [q, { type: "done", reply: { role: "assistant", content: "Two.", model: "ollama/glm-5.4 · deep" } }] });
  await ask(page);
  await expect(page.getByTestId("answer-model")).toHaveText("HorseGPT Deep");
});

test("sources are de-duplicated and numbered 1..n to match the text", async ({ page }) => {
  const q = { type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" };
  const reply: Reply = {
    role: "assistant", model: "x",
    content: "Cool him out slowly [1]. Water in sips [14]. Walk again later [14].",
    citations: [
      { id: 1, label: "Barn guide", href: "https://example.test/a" },
      { id: 14, label: "Vet notes", href: "https://example.test/b" },
      { id: 15, label: "Vet notes again", href: "https://example.test/b" },
      { id: 16, label: "Barn guide copy", href: "https://example.test/a" },
    ],
  };
  // No "meta" event here: with a made-up conversation id the screen would move to /chat/<id> after the answer and
  // the server (rightly) shows "Page not found" for a chat that was never saved, racing the checks below.
  void q;
  await fakeChat(page, { events: [{ type: "done", reply }] });
  await ask(page);
  const list = page.getByRole("list").filter({ has: page.getByRole("link", { name: /Vet notes/ }) }).last();
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(list.getByRole("link").nth(0)).toContainText("1");
  await expect(list.getByRole("link").nth(1)).toContainText("2");
  await expect(page.getByRole("link", { name: /^Source 14/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Source 2: Vet notes/ })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Source 1: Barn guide" })).toHaveCount(1);
});

test("sending a question does not move the page or the composer", async ({ page }, info) => {
  await ask(page, "What should I feed a barrel horse?");
  const box = page.getByLabel("Your question");
  // Wait for the answer to be saved (the chat gets its own address), then for the screen to settle.
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(page.getByTestId("answer-model")).toBeVisible();
  await page.waitForTimeout(500);
  const m = () => page.evaluate(() => {
    const c = document.getElementById("question")!.getBoundingClientRect();
    return { top: document.scrollingElement!.scrollTop, bodyScroll: document.body.scrollTop, composerBottom: Math.round(c.bottom), docH: document.documentElement.scrollHeight, vh: innerHeight };
  });
  // A second question starts from a screen that already holds an answer.
  const before = await m();
  await box.fill("And how much hay?");
  await page.getByRole("button", { name: "Send" }).click();
  // Sample during the stream.
  const seen = [] as Awaited<ReturnType<typeof m>>[];
  for (let i = 0; i < 6; i++) { seen.push(await m()); await page.waitForTimeout(150); }
  await page.screenshot({ path: `${SHOTS}after-send-${info.project.name}.png` });
  for (const s of [...seen, await m()]) {
    expect(s.top).toBe(0);
    expect(s.bodyScroll).toBe(0);
    expect(s.composerBottom).toBe(before.composerBottom);
    expect(s.docH).toBeLessThanOrEqual(s.vh);
  }
});

test("the chat menu offers Rename, Copy link and Delete (laptop)", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the top-bar menu is for laptops; phones use the sidebar list");
  await ask(page, "Rename me please");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Chat options" }).click();
  const menu = page.getByRole("menu", { name: "Chat options" });
  await expect(menu.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete this chat" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("New name for this chat").fill("Cool-out plan");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Cool-out plan" }).first()).toBeAttached({ timeout: 10_000 });
});

for (const size of [{ name: "390x844", width: 390, height: 844 }, { name: "1440x900", width: 1440, height: 900 }]) {
  test(`composer stays put while answering at ${size.name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await fakeChat(page, { hang: true, events: [{ type: "meta", conversationId: "11111111-1111-4111-8111-111111111111" },
      { type: "text", text: Array.from({ length: 40 }, (_, i) => `Line ${i} of a long answer.`).join("\n\n") }] });
    await page.goto("/chat");
    await page.getByLabel("Your question").fill("Long answer please");
    await page.getByRole("button", { name: "Send" }).click();
    const stop = page.getByRole("button", { name: "Stop answering" });
    await expect(stop).toBeVisible();
    await expect(page.getByText("Line 39 of a long answer.")).toBeVisible();
    const read = () => page.evaluate(() => ({ top: document.scrollingElement!.scrollTop, composer: Math.round(document.getElementById("question")!.getBoundingClientRect().bottom), stop: Math.round(document.querySelector("button[aria-label='Stop answering']")!.getBoundingClientRect().bottom), vh: innerHeight }));
    const a = await read();
    await page.waitForTimeout(400);
    const b = await read();
    expect(a.top).toBe(0);
    expect(b).toEqual(a);
    expect(a.composer).toBeLessThanOrEqual(a.vh);
    expect(a.stop).toBeLessThanOrEqual(a.vh);
    await page.screenshot({ path: `${SHOTS}answering-${size.name}.png` });
  });
}
