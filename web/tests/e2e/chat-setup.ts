import { test, type Page } from "@playwright/test";
import { signUpMember } from "./helpers";

// Shared by the chat click-throughs (chat-fixes.spec.ts, chat-menu.laptop.spec.ts): a scripted AI stream and a new member.
export async function fakeChat(page: Page, script: { events: object[]; hang?: boolean }) {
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

export async function ask(page: Page, q = "How do I cool out a barrel horse?") {
  await page.goto("/chat");
  await page.getByLabel("Your question").fill(q);
  await page.getByRole("button", { name: "Send" }).click();
}


/** Signs up a new member before each test in the calling spec file. */
export function newMemberEachTest(): void {
  test.beforeEach(async ({ page }) => {
    email = await signUpMember(page, "chatfix");
  });
}
