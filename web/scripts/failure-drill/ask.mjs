// Asks HorseGPT a question while the AI company behind it is broken. The app must run with
// MOCK_AI_BASE_URL=https://127.0.0.1:<DRILL_AI_PORT>/v1 and scripts/mock-services.mjs on DRILL_AI.
import { readFileSync } from "node:fs";
import { faultProxy } from "./fault-proxy.mjs";

const WAIT_MS = 60_000;
const COOL_MS = 1500;
const LIMIT = /used today.s questions/i; // the test member ran out: the drill can't say anything about the AI
const HONEST = /can.t reach|couldn.t|didn.t|try again|having trouble|busy|not answering|isn.t (available|answering)/i;

export async function askWhileBroken({ page, base, note, slowMs, kinds }) {
  const ai = await faultProxy({
    port: Number(process.env.DRILL_AI_PORT ?? 4453), target: process.env.DRILL_AI, slowMs,
    tls: { cert: readFileSync(process.env.MOCK_TLS_CERT), key: readFileSync(process.env.MOCK_TLS_KEY) },
  });
  for (const fault of ["ok", ...kinds, "ok"]) {
    await page.waitForTimeout(COOL_MS); // the test copy clears the AI account between questions
    ai.set(fault);
    await page.goto(`${base}/chat`);
    const question = `Drill ${fault}: how often do hooves need a trim?`;
    const send = page.getByRole("button", { name: "Send message" });
    // The box listens a moment after the page shows; type again until Send appears.
    for (let i = 0; i < 20 && !(await send.isEnabled()); i++) {
      await page.getByLabel("Your question").first().fill("");
      await page.getByLabel("Your question").first().fill(question);
      await page.waitForTimeout(500);
    }
    const from = Date.now();
    await send.click();
    const main = page.locator("main").first();
    const seen = await page.waitForFunction(([q, pattern]) => {
      const t = document.querySelector("main")?.innerText ?? "";
      const after = t.slice(t.lastIndexOf(q) + q.length);
      return !document.querySelector("button[aria-label*=Stop]") && (new RegExp(pattern, "i").test(after) || /used today.s questions/i.test(after) || after.length > 200);
    }, [question, HONEST.source], { timeout: WAIT_MS }).then(() => true, () => false);
    const text = (await main.innerText()).split(question).pop().slice(0, 160).replace(/\s+/g, " ");
    if (LIMIT.test(text)) throw new Error("The test member has no questions left today. Clear horsegpt_lockbox.question_log in the test copy.");
    note(`AI ${fault}`, "a question", { sees: !seen ? "never-answered" : HONEST.test(text) ? "says-so" : "page", ms: Date.now() - from, text });
  }
  ai.close();
}
