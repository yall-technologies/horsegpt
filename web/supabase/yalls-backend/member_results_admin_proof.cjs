// Admin proof for member results (Dec 16). TEST data only. Env BASE, SHARE, STAGE.
// STAGE=1: phone = admin (roper, temp role) rejects the TEST phone row; laptop = admin approves the TEST laptop row.
// STAGE=2: phone = roper (not the submitter) disputes the approved TEST row (undo); laptop = admin rejects it from the queue.
// STAGE=3: phone + laptop = roper after the role is removed: /admin/sport-results must be 404.
const { chromium, devices } = require('/Users/superandy/dev/horsegpt-teardown/web/node_modules/playwright');
const fs = require('fs'), os = require('os');
const all = JSON.parse(fs.readFileSync(os.homedir() + '/dev/teardown/accounts.local.json', 'utf8'));
const secrets = Object.values(all).map((a) => a.password || a.pw).filter(Boolean);
const BASE = process.env.BASE, SHARE = process.env.SHARE, STAGE = process.env.STAGE;
const OUT = os.homedir() + '/dev/sport-uploads-proof/shots-admin'; fs.mkdirSync(OUT, { recursive: true });
const log = (...x) => { let s = x.join(' '); for (const k of secrets) s = s.split(k).join('***'); console.log(s); };
const txt = async (p) => (await p.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ');
const res = [];
const check = (name, ok, extra = '') => { res.push({ stage: STAGE, name, ok, extra }); log(ok ? 'PASS' : 'FAIL', name, extra); };

async function signIn(b, dev, key) {
  const ctx = await b.newContext(dev === 'phone' ? devices['Pixel 7'] : { viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(25000);
  const a = all[key];
  await p.goto(SHARE); await p.goto(BASE + '/sign-in');
  await p.fill('#email', a.email); await p.fill('#password', a.password || a.pw);
  await Promise.all([p.waitForLoadState('networkidle').catch(() => {}), p.click('button:has-text("Sign in")')]);
  await p.waitForTimeout(2500); log(dev, key, 'after sign-in:', new URL(p.url()).pathname);
  return { ctx, p };
}
const card = (p, horse) => p.locator('li', { hasText: horse }).first();

async function decide(p, dev, horse, decision, note) {
  await p.goto(BASE + '/admin/sport-results'); await p.waitForTimeout(2500);
  await p.screenshot({ path: `${OUT}/s${STAGE}-${dev}-1-queue.png`, fullPage: true });
  const c = card(p, horse);
  check(`${dev}: queue shows ${horse}`, await c.count() > 0);
  const form = c.locator('form', { has: p.locator(`button:has-text("${decision}")`) });
  await form.locator('input[name=note]').fill(note);
  await form.locator(`button:has-text("${decision}")`).click(); await p.waitForTimeout(3000);
  await p.screenshot({ path: `${OUT}/s${STAGE}-${dev}-2-after-${decision.toLowerCase()}.png`, fullPage: true });
  await p.goto(BASE + '/admin/sport-results'); await p.waitForTimeout(2500);
  check(`${dev}: ${horse} left the queue after ${decision}`, !(await txt(p)).includes(horse));
}

(async () => {
  const b = await chromium.launch();
  try {
    if (STAGE === '1') {
      { const { ctx, p } = await signIn(b, 'phone', 'roper');
        await decide(p, 'phone', 'TEST Proof Horse phone 094544', 'Reject', 'TEST row from a proof run, not a real result.'); await ctx.close(); }
      { const { ctx, p } = await signIn(b, 'laptop', 'roper');
        await decide(p, 'laptop', 'TEST Proof Horse laptop 094702', 'Approve', 'TEST approve to prove totals, undone next.');
        await p.goto(BASE + '/add-results/sports?sport=vaulting'); await p.waitForTimeout(2500);
        await p.screenshot({ path: `${OUT}/s1-laptop-3-reviewed-list.png`, fullPage: true });
        check('laptop: approved TEST row shows in Reviewed vaulting results', (await txt(p)).includes('TEST Proof Horse laptop 094702'));
        await ctx.close(); }
    } else if (STAGE === '2') {
      { const { ctx, p } = await signIn(b, 'phone', 'roper');
        await p.goto(BASE + '/add-results/sports?sport=vaulting'); await p.waitForTimeout(2500);
        const c = card(p, 'TEST Proof Horse laptop 094702');
        await c.locator('summary').click();
        await c.locator('input[name=reason]').fill('TEST undo: this proof row is not a real result.');
        await c.locator('button:has-text("Send dispute")').click(); await p.waitForTimeout(3000);
        await p.screenshot({ path: `${OUT}/s2-phone-1-disputed.png`, fullPage: true });
        check('phone: dispute sent', /marked Disputed|Disputed, back in review/.test(await txt(p)));
        await ctx.close(); }
      { const { ctx, p } = await signIn(b, 'laptop', 'roper');
        await decide(p, 'laptop', 'TEST Proof Horse laptop 094702', 'Reject', 'TEST row from a proof run, undone after the totals check.'); await ctx.close(); }
    } else if (STAGE === '3') {
      for (const dev of ['phone', 'laptop']) {
        const { ctx, p } = await signIn(b, dev, 'roper');
        const r = await p.goto(BASE + '/admin/sport-results'); await p.waitForTimeout(2000);
        await p.screenshot({ path: `${OUT}/s3-${dev}-admin-gone.png`, fullPage: true });
        const t = (await p.locator("body").innerText()).replace(/\s+/g, " ");
        check(`${dev}: admin page closed after role removed`, r.status() === 404 || /Page not found/i.test(t), `status ${r.status()}`);
        await ctx.close();
      }
    }
  } catch (e) { check('script error', false, String(e.message).slice(0, 300)); }
  await b.close();
  fs.writeFileSync(`${OUT}/report-stage${STAGE}.json`, JSON.stringify(res, null, 1));
  log('DONE', res.filter((r) => r.ok).length + '/' + res.length);
})();
