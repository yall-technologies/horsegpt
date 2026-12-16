import { test, expect } from "@playwright/test";
import { signUpMember } from "./helpers";

// The small AI helper on every page: the "Ask AI" button opens a panel that lists what the AI can do on that page,
// sends the question tagged with the page, and shows the answer with its Undo card.
// The AI reply is faked in the browser (window.fetch for /api/chat), so this checks the screen, not the model.

test("Ask AI on the calendar lists what it can do and sends the page with the question", async ({ page }) => {
  await signUpMember(page, "pagehelper");
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    (window as unknown as { __sent: unknown[] }).__sent = [];
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      if (url.endsWith("/api/chat") && init?.method === "POST") {
        (window as unknown as { __sent: unknown[] }).__sent.push(JSON.parse(String(init.body)));
        return Promise.resolve(new Response(JSON.stringify({
          conversationId: "00000000-0000-4000-8000-000000000001",
          reply: { content: "You have nothing due this week.", actions: [] },
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      return real(input, init);
    };
  });
  await page.goto("/calendar");
  await page.getByTestId("page-helper-open").click();
  const panel = page.getByTestId("page-helper");
  await expect(panel.getByRole("heading", { name: "AI on Calendar" })).toBeVisible();
  await expect(panel.getByText("Move something on the calendar to another day")).toBeVisible();
  await panel.getByRole("button", { name: "What's due this week?" }).click();
  await expect(panel.getByText("You have nothing due this week.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { __sent: { page: string; message: string }[] }).__sent);
  expect(sent[0]).toMatchObject({ page: "/calendar", message: "What's due this week?" });
  await expect(panel.getByRole("link", { name: "Open in chat" })).toBeVisible();

  // Not on the chat screen itself.
  await page.goto("/chat");
  await expect(page.getByTestId("page-helper-open")).toHaveCount(0);
});
