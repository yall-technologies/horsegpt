import "server-only";
import type { Book } from "@features/money";
import { bookAssets } from "@features/money/server";
import type { LoanChoices } from "../domain/loan";
import { applicationsOf } from "./applications";
import { loansOf } from "./loans";

/** What the loan form can link to: debts already listed in Money that no other loan uses, and this book's applications. */
export async function loanChoices(book: Book): Promise<{ failed: boolean; choices: LoanChoices }> {
  const [assets, apps, loans] = await Promise.all([bookAssets(book), applicationsOf(book), loansOf(book)]);
  const used = new Map(loans.rows.flatMap((l) => (l.assetId ? [[l.assetId, l.id] as const] : [])));
  return {
    failed: [assets, apps, loans].some((x) => x.state !== "ok"),
    choices: { debts: assets.rows.filter((a) => a.side === "owe").map((a) => ({ id: a.id, name: a.name, loanId: used.get(a.id) ?? null })), applications: apps.rows.map((a) => ({ id: a.id, name: a.name })) },
  };
}
