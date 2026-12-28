import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { finishSetup, joinWithCode, setupInvite, sql, uniqueEmail } from "./helpers";

// Proof screenshots go to PROOF_DIR (set it to save them; nothing is written otherwise).
const PROOF = process.env.PROOF_DIR;
export async function shot(page: Page, info: TestInfo, name: string) {
  if (!PROOF) return;
  mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: `${PROOF}/${name}-${info.project.name}.png`, fullPage: true });
}

// Same rules as helpers.checkA11y. One known problem outside Riding is left out: the shell's chat-history
// sidebar is a scroll box with nothing focusable in it for a new member (components/shell, not this area).
export async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/, { timeout: 10_000 }); // the title streams in after the page changes; helpers.checkA11y waits for it too
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .filter((v) => !(v.id === "scrollable-region-focusable" && v.nodes.every((n) => n.html.includes('aria-label="Your chats"'))));
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

export async function addHorse(email: string, name: string) {
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name) select id, $2 from auth.users where email = $1 returning id`, [email, name]);
  return h.id;
}
export const userId = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;

/** A second signed-in person in their own browser window. */
export async function otherMember(browser: Browser, first: string, last: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail("extra");
  await joinWithCode(page, await setupInvite(email), email, first, last);
  await finishSetup(page);
  return { page, email, context };
}
