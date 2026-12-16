// Dev-only: one short laptop recording per wave 2 group d feature (Playwright's own video, against scripts/mock-w2d.mjs):
// w2d-vet.webm (log an exam, invite the owner, bill them) and w2d-pay.webm (barn makes and sends the invoice, client pays on test checkout).
//   BASE_URL=http://localhost:55801 MOCK_SUPABASE=http://localhost:55800 OUT=/path/videos [CHROME=...] node scripts/videos-w2d.mjs
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55801";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55800";
const OUT = process.env.OUT ?? "videos";
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const PEPPER = "11111111-1111-4111-8111-000000000003";
const pause = (p, ms = 900) => p.waitForTimeout(ms);

const FLOWS = {
  "w2d-vet": { as: "vet", run: async (p) => {
    await p.goto("/vet"); await pause(p, 1500);
    await p.getByRole("link", { name: /Sample Pepper/ }).click(); await pause(p);
    await p.getByLabel("Short title").fill("lameness work-up");
    await p.getByLabel("What you found").fill("Mild off-and-on lameness behind, left hind."); await pause(p, 600);
    await p.getByRole("button", { name: "Save visit" }).click(); await p.getByText(/^Saved for/).waitFor(); await pause(p, 1500);
    await p.getByLabel("Owner's email").fill("owner@example.test"); await p.getByRole("button", { name: "Make invite link" }).click(); await p.getByText(/^Invite made/).waitFor(); await pause(p, 1500);
    await fetch(`${MOCK}/__w2d?accept=1`); await p.reload(); await pause(p);
    await p.getByRole("checkbox", { name: /Exam: dental check/ }).check();
    await p.getByLabel("Price for Exam: dental check, in dollars").fill("85"); await pause(p, 700);
    await p.getByRole("button", { name: "Bill owner" }).click(); await p.getByText(/^Bill for/).waitFor(); await pause(p, 1800);
    await p.goto("/vet"); await pause(p, 1800);
  } },
  "w2d-pay": { as: "barn", run: async (p) => {
    await p.goto("/barn/billing"); await pause(p, 1800);
    await p.getByRole("button", { name: "Make invoices" }).click(); await p.getByText(/^Made or updated/).waitFor(); await pause(p, 1200);
    await p.reload(); await p.getByText("2 lines").first().click(); await pause(p, 1500);
    await p.getByRole("button", { name: "Send to client" }).click(); await p.getByText(/^Sent\./).waitFor(); await pause(p, 1200);
    await fetch(`${MOCK}/__w2d?as=client`);
    await p.goto("/money/bills"); await pause(p, 1800);
    await p.getByRole("button", { name: /^Pay \$700\.00/ }).click(); await p.waitForURL(/__stripe\/pay/); await pause(p, 1500);
    await p.getByRole("button", { name: "Pay $700.00" }).click(); await p.waitForURL(/money\/bills\?paid/); await pause(p, 2200);
  } },
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [name, f] of Object.entries(FLOWS)) {
  await fetch(`${MOCK}/__w2d?as=${f.as}`);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, baseURL: APP, timezoneId: "America/Chicago", recordVideo: { dir: `${OUT}/.tmp-${name}`, size: { width: 1366, height: 900 } } });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
  const page = await ctx.newPage();
  const v = page.video();
  try { await f.run(page); } catch (e) { console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`); }
  await ctx.close();
  await v.saveAs(`${OUT}/${name}.webm`);
  console.log("saved", `${OUT}/${name}.webm`);
}
await fetch(`${MOCK}/__w2d?as=vet`);
await browser.close();
