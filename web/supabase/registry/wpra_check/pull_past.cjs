// Pull WPRA official world standings (barrels) for past seasons from wpra.com (primary source).
// Polite: one page per season, waits for the table, 8 s between pages. Saves rendered HTML to ../raw/pw_<year>.html
const { chromium } = require('/Users/superandy/dev/horsegpt-teardown/web/node_modules/playwright');
const fs = require('fs'), os = require('os');
const years = process.argv.slice(2).length ? process.argv.slice(2) : ['2025', '2024'];
const dir = os.homedir() + '/equine_load/wpra_penny/raw';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  for (const y of years) {
    const url = `https://wpra.com/pro-rodeo-world-standings/?svcUrl=pro-gb-world&standingYear=${y}`;
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let n = 0;
    try { await p.waitForSelector('tr.standings-data-row', { timeout: 45000 }); } catch (e) { console.log(y, 'no rows selector:', e.message.split('\n')[0]); }
    // let the whole table settle
    for (let i = 0; i < 10; i++) { const c = await p.locator('tr.standings-data-row').count(); if (c === n && c > 0) break; n = c; await p.waitForTimeout(1500); }
    n = await p.locator('tr.standings-data-row').count();
    const html = await p.content();
    fs.writeFileSync(`${dir}/pw_${y}.html`, html);
    const sel = await p.locator('select').evaluateAll(s => s.map(x => x.name + '=' + x.value)).catch(() => []);
    console.log(y, 'rows', n, 'bytes', html.length, 'selects', JSON.stringify(sel));
    await p.waitForTimeout(8000);
  }
  await b.close();
})();
