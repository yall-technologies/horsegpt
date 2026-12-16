// "Do it for me" end-to-end proof: a test member asks HorseGPT's AI to add a horse, log care, enter a show,
// post a marketplace ad and set a reminder (then Undo it), on phone and laptop. Screenshots + report.json in OUT.
// Env: BASE, SHARE_TOKEN, PW_PATH, ACCOUNTS, ACCOUNT, OUT
const path = require("path"), fs = require("fs"), os = require("os");
const { chromium, devices } = require(path.join(process.env.PW_PATH || ".", "node_modules/playwright"));
const BASE = process.env.BASE, OUT = process.env.OUT || "agent-proof";
const acct = JSON.parse(fs.readFileSync((process.env.ACCOUNTS || "").replace(/^~/, os.homedir()), "utf8"))[process.env.ACCOUNT || "barrel"];
const stamp = new Date().toISOString().slice(11, 16).replace(":", "");

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const report = [];
  for (const [dev, opts] of [["phone", devices["Pixel 7"]], ["laptop", { viewport: { width: 1366, height: 900 } }]]) {
    const horse = `Agent ${dev === "phone" ? "Phone" : "Laptop"} Dobe ${stamp}`;
    const steps = [
      { k: "add_horse", q: `Add my horse ${horse}, a 2016 sorrel mare, barn name Dobe${dev === "phone" ? "P" : "L"}${stamp}.`, confirm: false },
      { k: "log_care", q: `Log a Coggins test for ${horse} today, given by Dr. Hale.`, confirm: false },
      { k: "enter_show", q: `Enter ${horse} in the open class at the Wave 3 test event.`, confirm: true },
      { k: "post_listing", q: `Post a marketplace ad for my used 15 inch barrel saddle, $1,200, located in Stephenville, TX.`, confirm: true },
      { k: "add_reminder", q: `Remind me to call the farrier for ${horse} tomorrow.`, confirm: false, undo: true },
    ];
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    if (process.env.SHARE_TOKEN) await p.goto(`${BASE}/?_vercel_share=${process.env.SHARE_TOKEN}`);
    await p.goto(BASE + "/sign-in");
    await p.fill("#email", acct.email); await p.fill("#password", acct.password || acct.pw);
    await Promise.all([p.waitForLoadState("networkidle").catch(() => {}), p.click('button:has-text("Sign in")')]);
    await p.waitForTimeout(2500);
    console.log(dev, "signed in ->", new URL(p.url()).pathname);
    await p.goto(BASE + "/chat", { waitUntil: "load" });
    for (const [i, s] of steps.entries()) {
      const t0 = Date.now();
      const before = await p.locator('[data-testid="agent-card"]').count();
      const box = p.getByPlaceholder("Ask HorseGPT anything");
      await box.fill(s.q);
      await p.getByRole("button", { name: "Send message" }).click();
      await p.getByRole("button", { name: "Stop answering" }).waitFor({ timeout: 10000 }).catch(() => {});
      await p.getByRole("button", { name: "Stop answering" }).waitFor({ state: "detached", timeout: 150000 }).catch(() => {});
      await p.waitForTimeout(2500);
      const cards = p.locator('[data-testid="agent-card"]');
      const n = await cards.count();
      let status = n > before ? await cards.nth(n - 1).getAttribute("data-status") : "no-card";
      let after = null;
      const card = n > before ? cards.nth(n - 1) : null;
      if (card) await card.scrollIntoViewIfNeeded().catch(() => {});
      await p.screenshot({ path: `${OUT}/${dev}-${i + 1}-${s.k}-asked.png`, fullPage: false });
      if (card && s.confirm && status === "pending") {
        await card.getByRole("button", { name: "Confirm" }).click();
        await p.waitForFunction((el) => el.getAttribute("data-status") !== "pending", await card.elementHandle(), { timeout: 30000 }).catch(() => {});
        after = await card.getAttribute("data-status");
        await p.screenshot({ path: `${OUT}/${dev}-${i + 1}-${s.k}-confirmed.png` });
      }
      if (card && s.undo && status === "done") {
        await card.getByRole("button", { name: "Undo" }).click();
        await p.waitForFunction((el) => el.getAttribute("data-status") !== "done", await card.elementHandle(), { timeout: 30000 }).catch(() => {});
        after = await card.getAttribute("data-status");
        await p.screenshot({ path: `${OUT}/${dev}-${i + 1}-${s.k}-undone.png` });
      }
      const summary = card ? (await card.innerText()).split("\n")[0] : (await p.locator("main").innerText()).slice(-400);
      const r = { dev, step: i + 1, action: s.k, asked: s.q, card: status, after, summary, seconds: Math.round((Date.now() - t0) / 1000) };
      report.push(r); console.log(JSON.stringify(r));
    }
    await p.goto(BASE + "/ai/activity", { waitUntil: "load" });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/${dev}-activity.png`, fullPage: true });
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
  await b.close();
  console.log("DONE");
})().catch((e) => { console.error(e); process.exit(1); });
