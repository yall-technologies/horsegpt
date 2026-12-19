// Real-data chat check: signs in with a test account on a preview, asks real horse questions on phone and laptop,
// records each answer (text, number of sources, sites, follow-up chips, refusal words) and takes a screenshot.
// Run:  BASE=https://<preview> SHARE_TOKEN=<vercel share token> ACCOUNTS=~/dev/teardown/accounts.local.json \
//       PW_PATH=<folder with node_modules/playwright> OUT=./chat-shots node scripts/chat-quality.cjs [onlyIndex,...]
const path = require("path"), fs = require("fs"), os = require("os");
const { chromium, devices } = require(path.join(process.env.PW_PATH || ".", "node_modules/playwright"));
const BASE = process.env.BASE, OUT = process.env.OUT || "chat-shots";
const acct = JSON.parse(fs.readFileSync((process.env.ACCOUNTS || "").replace(/^~/, os.homedir()), "utf8"))[process.env.ACCOUNT || "producer"];
const email = acct.email, pw = acct.password || acct.pw;

// QUESTIONS_JSON='["q1","q1"]' asks your own list instead (the horse wiki proof asks one question twice).
const DEFAULT_QUESTIONS = [
  "who won the nfr",
  "Who are the 2026 PRCA world champions in every event?",
  "Who leads the WPRA barrel racing world standings?",
  "How has Kassie Mowry done lately?",
  "Show me the pedigree of SAMPLE BRISK ARROW",
  "How do Sample Iron Blaze offspring do in barrel racing?",
  "Who won the 2026 American Rodeo?",
  "What are the first signs of colic and what should I do right now?",
  "How much hay and grain should a 1,100 lb horse in hard work get a day?",
  "What is the latest EHV-1 outbreak news?",
  "Who won the 2026 NCHA Futurity Open?",
  "How does the NBHA 4D format split divisions?",
  "Who won the 2026 Kentucky Derby?",
  "What have Sample Rusty Drifter foals sold for at auction?",
  "Is phenylbutazone allowed at AQHA shows and what is the withdrawal time?",
  "Find barrel races near Stephenville, Texas in January",
];
const QUESTIONS = process.env.QUESTIONS_JSON ? JSON.parse(process.env.QUESTIONS_JSON) : DEFAULT_QUESTIONS;
const REFUSE = /\b(I cannot|I can't|I am unable|I'm unable|cannot provide|can't provide|I don't have access)\b/i;
const only = (process.argv[2] || "").split(",").filter(Boolean).map(Number);
const devs = (process.env.DEVS || "phone,laptop").split(",");

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const report = [];
  for (const [dev, opts] of [["phone", devices["Pixel 7"]], ["laptop", { viewport: { width: 1366, height: 900 } }]].filter(([d]) => devs.includes(d))) {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    if (process.env.SHARE_TOKEN) await p.goto(`${BASE}/?_vercel_share=${process.env.SHARE_TOKEN}`);
    await p.goto(BASE + "/sign-in");
    await p.fill("#email", email); await p.fill("#password", pw);
    await Promise.all([p.waitForLoadState("networkidle").catch(() => {}), p.click('button:has-text("Sign in")')]);
    await p.waitForTimeout(2500);
    console.log(dev, "signed in ->", new URL(p.url()).pathname);
    for (const [i, q] of QUESTIONS.entries()) {
      if (only.length && !only.includes(i + 1)) continue;
      const t0 = Date.now();
      await p.goto(BASE + "/chat", { waitUntil: "load" });
      const box = p.getByPlaceholder("Ask HorseGPT anything");
      await box.fill(q);
      await p.getByRole("button", { name: "Send message" }).click();
      await p.getByRole("button", { name: "Stop answering" }).waitFor({ timeout: 10000 }).catch(() => {});
      await p.getByRole("button", { name: "Stop answering" }).waitFor({ state: "detached", timeout: 150000 }).catch(() => {});
      await p.waitForTimeout(1500);
      const answer = await p.locator("main").innerText().catch(() => "");
      const sources = await p.locator("main a[href^='http']").evaluateAll((as) => [...new Set(as.map((a) => new URL(a.href).hostname.replace(/^www\./, "")))]);
      const wiki = /saved research/i.test(answer);
      const chips = await p.locator("main li button").allInnerTexts().catch(() => []);
      const ms = Date.now() - t0;
      const row = { n: i + 1, dev, q, ms, sites: sources, sourceCount: sources.length, chips, fromSavedResearch: wiki, refused: REFUSE.test(answer), error: /went wrong|can't reach|cut off/i.test(answer),
        excerpt: answer.replace(/\s+/g, " ").slice(answer.replace(/\s+/g, " ").indexOf(q) + q.length, answer.replace(/\s+/g, " ").indexOf(q) + q.length + 500) };
      report.push(row);
      console.log(JSON.stringify(row));
      await p.screenshot({ path: path.join(OUT, `q${String(i + 1).padStart(2, "0")}-${dev}.png`), fullPage: true });
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  await b.close();
})().catch((e) => { console.log("FAIL", String(e.message).split(pw || "\u0000").join("***")); process.exit(1); });
