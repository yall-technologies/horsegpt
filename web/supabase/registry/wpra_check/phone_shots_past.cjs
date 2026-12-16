// usage: node pages.cjs <tag>  -- signs in as hgtest producer on the one preview, opens results + standings pages, phone + laptop
const { chromium, devices } = require('/Users/superandy/dev/horsegpt-teardown/web/node_modules/playwright');
const fs = require('fs'), os = require('os');
const a = JSON.parse(fs.readFileSync(os.homedir() + '/dev/teardown/accounts.local.json', 'utf8')).producer;
const BASE = 'https://horsegpt-web-git-wave1-web-app-yall-technologies.vercel.app';
const tag = process.argv[2] || 'x';
const dir = os.homedir() + '/equine_load/wpra_penny/shots'; fs.mkdirSync(dir, { recursive: true });
const PAGES = [
  ['wpra_barrels-2024', '/standings?board=wpra_barrels&season=2024'],
  ['barrel_horses-2024', '/standings?board=barrel_horses&season=2024'],
  ['wpra_barrels-2026', '/standings?board=wpra_barrels&season=2026'],
  ['rider-mowry', '/results/rider/barrel/kassie%20mowry?all=1'],
];
(async () => {
  const b = await chromium.launch();
  for (const [dev, opts] of [['phone', devices['iPhone 13']]]) {
    const ctx = await b.newContext(opts); const p = await ctx.newPage();
    // phone fix (Dec 16): the 'load' wait timed out on iPhone; use domcontentloaded, close the cookie banner, submit the form itself
    await p.goto(BASE + '/?_vercel_share=xXe5EMAWMtvwVJtD5qic3DLKzFSxKnJ0', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await p.goto(BASE + '/sign-in', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await p.locator('button:has-text("Decline")').first().click({ timeout: 3000 }).catch(() => {});
    await p.waitForSelector('#email', { timeout: 15000 });
    await p.fill('#email', a.email || 'admin+hgtest-producer@yallsai.com'); await p.fill('#password', a.password || a.pw);
    await p.locator('form:has(#password) button[type="submit"], form:has(#password) button:has-text("Sign in")').first().click();
    await p.waitForURL((u) => !/sign-in/.test(u.pathname), { timeout: 20000 }).catch(() => {});
    console.log(dev, 'signed-in', !/sign-in/.test(new URL(p.url()).pathname));
    for (const [n, path] of PAGES) {
      const t = Date.now();
      try {
        const r = await p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        const body = await p.locator('main').innerText().catch(() => '');
        const bad = /not allowed|something went wrong|couldn.t load|error/i.test(body);
        const rows = await p.locator('main li, main tr').count();
        console.log(dev, n, 'http', r && r.status(), bad ? 'ERRORTEXT' : 'ok', 'items', rows, Date.now() - t + 'ms', JSON.stringify(body.slice(0, 120)));
      } catch (e) { console.log(dev, n, 'FAIL', String(e.message).split('\n')[0].slice(0, 160)); }
      await p.getByText(/\$\d{2,3},\d{3}/).first().evaluate((e) => e.scrollIntoView({ block: 'start' })).catch(() => {}); await p.waitForTimeout(500);
      await p.screenshot({ path: `${dir}/${tag}-${dev}-${n}.png` });
    }
    await ctx.close();
  }
  await b.close();
})();
