import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newTag, openAccount, other, pick, seedStore, userId } from "./countertop-seed";
import { signUpMember, sql } from "./helpers";

// ST-046: with Español picked, no fixed words on a CounterTop screen stay in English, closed boxes included.
const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
test.setTimeout(120_000);

/** Every piece of text on the screen, seen or in a closed box, apart from names members typed. */
const wordsOn = (page: Page) => page.locator("main").evaluate((main) => {
  const out: string[] = [], walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest("[data-no-translate],script,style")) out.push((n.nodeValue ?? "").replace(/\s+/g, " ").trim());
  return [...new Set(out)].filter((t) => /[A-Za-z]{2}/.test(t));
});

test("ST-046: the counter, the register and My store read in Spanish", async ({ page, browser, baseURL }) => {
  const tag = newTag(), owner = await userId(await signUpMember(page, "ctes")), s = await seedStore(owner, tag);
  const buyer = await other(browser, "ctesbuyer"), account = await openAccount(s, `Sample Ranch ${tag}`, buyer.id);
  await pick(s, buyer.id);
  await sql("insert into horsegpt.store_zones (shop_id, name, fee_cents) values ($1, 'In town', 500)", [s.shop]);
  await sql("insert into horsegpt.inventory_items (created_by, name, kind, unit, on_hand, use_per_day, reorder_days) values ($1, 'Barn sweet feed', 'grain', 'bag', 2, 1, 7)", [buyer.id]);
  for (const p of [page, buyer.page]) await p.context().addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const seen: Record<string, string[]> = {};
  const look = async (p: Page, path: string) => {
    await p.goto(path, { waitUntil: "networkidle" });
    await expect(p.locator("main h1").first()).toBeVisible();
    seen[path] = await wordsOn(p);
    await expect.poll(async () => (await wordsOn(p)).filter((t) => ES[t] && ES[t] !== t), { message: `${path}: words left in English` }).toEqual([]);
  };
  for (const path of ["/counter", "/pos", "/counter/orders", "/counter/accounts", `/counter/accounts/${account}`, "/counter/stock", "/counter/delivery", "/counter/setup"]) await look(page, path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ES["Setup"]!);
  for (const path of ["/my-store", `/shop/${s.shop}`, "/barn/stock"]) await look(buyer.page, path);
  if (process.env.SEE_WORDS) for (const [path, words] of Object.entries(seen)) console.log(`WORDS ${path}\n  ${words.filter((t) => !Object.values(ES).includes(t)).join("\n  ")}`);
  await buyer.ctx.close();
});
