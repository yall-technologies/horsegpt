import { test } from "@playwright/test";
import { signUpMember, sql } from "../e2e/helpers";

const OUT = process.env.SHOTS_DIR ?? "/mnt/project-files/wave3/shots/rules/";

test("rules screens", async ({ page }, info) => {
  const email = await signUpMember(page, "rules-shots");
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, jobs) values ($1, 'FAMOUS EFFORT BUG', '{competing}') returning id`, [u.id]);
  await sql(`insert into horsegpt.racing_partnerships (animal_id, name, expense_note, updated_by) values ($1, 'Bug Racing Partners', 'Training, vet and entry fees split by share. The managing partner pays bills and sends a statement monthly.', $2)`, [h.id, u.id]);
  await sql(`insert into horsegpt.racing_partners (animal_id, seq, name, share_pct, is_managing) values ($1, 0, 'Casey Rider', 50, true), ($1, 1, 'Dale Ames', 30, false), ($1, 2, 'Lee Park', 20, false)`, [h.id]);
  await sql(`insert into horsegpt.saved_patterns (owner_id, title, discipline, link_url) values ($1, 'NRHA Pattern 5 for Saturday', 'Reining', 'https://nrha.com/wp-content/uploads/2026/01/patterns.pdf')`, [u.id]);
  const p = info.project.name;
  const shots: [string, string][] = [
    ["rules", "/rules"],
    ["rules-nrha", "/rules/nrha"],
    ["rules-search-none", "/rules/nbha?q=knocked%20barrel%20rerun"],
    ["rules-medication", "/rules/medication"],
    ["rules-patterns-barrels", "/rules/patterns"],
    ["rules-patterns-poles", "/rules/patterns?p=poles"],
    ["rules-patterns-keyhole", "/rules/patterns?p=keyhole"],
    ["rules-patterns-stake", "/rules/patterns?p=stake"],
    ["rules-patterns-goat", "/rules/patterns?p=goat"],
    ["racing-partnership", `/horses/a-${h.id}/people/shares/racing`],
  ];
  for (const [name, url] of shots) {
    await page.goto(url);
    await page.waitForLoadState("load");
    await page.waitForTimeout(400);
    // The app scrolls inside <main>, so grow the window to the page's height for a whole-page picture.
    const vp = page.viewportSize()!;
    const h = await page.evaluate(() => { const m = document.getElementById("main"); return m ? m.scrollHeight + (window.innerHeight - m.clientHeight) : document.body.scrollHeight; });
    await page.setViewportSize({ width: vp.width, height: Math.min(Math.max(h, vp.height), 6000) });
    await page.screenshot({ path: `${OUT}${name}-${p}.png` });
    await page.setViewportSize(vp);
  }
});
