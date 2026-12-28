import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { liveText } from "@core/policy/live";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { ownWords, stockNumbers } from "../data/rules";
import type { ListKey } from "../domain/types";
import { adminStatuses, splitWords } from "../domain/words";
import { WordList } from "./word-list";

export const wordsMetadata: Metadata = { title: "Your lists" };
const LISTS = [
  ["kind", "Kinds of animal", "stock_kinds"], ["use", "Used for", "stock_uses"], ["status", "Statuses", "stock_statuses"],
  ["sex", "Sexes", "stock_sexes"], ["care", "Kinds of care", "stock_care_kinds"], ["cost", "Kinds of cost", "stock_cost_kinds"],
] as const satisfies readonly (readonly [ListKey, string, string])[];

/** The /stock/words screen: the words in each pick list, and the member's own. */
export async function WordsPage() {
  const [own, numbers, admin] = await Promise.all([ownWords(), stockNumbers(), Promise.all(LISTS.map(([, , key]) => liveText(key)))]);
  return (
    <>
      <p className="mb-2"><Link href="/stock" className="inline-flex min-h-11 items-center underline">Back to cattle and stock</Link></p>
      <PageHeader title="Your lists" sub={`Add your own words to the lists you pick from. You can keep up to ${numbers.stock_own_list_max} of your own in each list.`} />
      {own.failed ? <ErrorState title="Your lists can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {LISTS.map(([list, title], i) => <WordList key={list} list={list} title={title} admin={list === "status" ? adminStatuses(admin[i] ?? "").map((s) => s.word) : splitWords(admin[i] ?? "")} own={own.rows.filter((w) => w.list === list)} />)}
        </div>
      )}
    </>
  );
}
