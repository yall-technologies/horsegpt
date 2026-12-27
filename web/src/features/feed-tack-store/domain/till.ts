import { taxOn } from "./tax.ts";
import type { BoothLine, Till } from "./booth-queue.ts";

// What the register knows about the store, kept on the page so it works with no signal.
export type TillAccount = { id: string; name: string; exempt: string | null; owed: number; limit: number | null };
export type TillSetup = { shopName: string; percent: number | string; note: string | null; accounts: TillAccount[]; places: { id: string; name: string }[]; reasons: string[] };

const taxedCents = (lines: BoothLine[]) => lines.reduce((sum, l) => sum + (l.taxed === false ? 0 : l.price_cents * l.qty), 0);

/** The store's part of a sale: who it is charged to, where it came from, and the tax. A tax-free buyer pays none. */
export function tillFor(setup: TillSetup, lines: BoothLine[], picked: { account: string; charge: boolean; place: string; reason: string }): Till {
  const account = setup.accounts.find((a) => a.id === picked.account) ?? null;
  const exempt = account ? account.exempt : picked.reason || null;
  return { account: account && picked.charge ? { id: account.id, name: account.name } : null, place: picked.place || null, exempt, taxCents: exempt ? 0 : taxOn(taxedCents(lines), setup.percent) };
}
/** Whether a charge would pass the account's limit. The sale is kept either way, so this only warns. */
export const pastLimit = (a: TillAccount | undefined, total: number): boolean => Boolean(a && a.limit !== null && a.owed + total > a.limit);

/** Products whose name holds every word typed, or whose own code is what was typed or scanned. */
export function findItems<T extends { title: string; sku?: string | null }>(items: T[], typed: string): T[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const exact = items.filter((i) => i.sku && i.sku.toLowerCase() === typed.trim().toLowerCase());
  return exact.length ? exact : items.filter((i) => words.every((w) => i.title.toLowerCase().includes(w)));
}
