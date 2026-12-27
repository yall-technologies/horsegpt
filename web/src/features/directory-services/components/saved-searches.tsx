import Link from "next/link";
import { dropSearch } from "../actions/drop-search";
import { saveSearch } from "../actions/save-search";
import { mySearches } from "../data/pages";
import { searchQuery, type ProSearch } from "../domain/search";
import { BizForm } from "./biz-form";
import { TextField } from "./fields";
import { Fold } from "./frame";

const NAME_MAX = 100;
/** Keeps a search and tells the member when somebody new who fits starts taking clients. */
export async function SavedSearches({ s, guess }: { s: ProSearch; guess: string }) {
  const query = searchQuery(s), saved = await mySearches();
  if (!query && !saved.length) return null;
  return (
    <Fold title={saved.length ? `Saved searches (${saved.length})` : "Save this search"}>
      {query && !saved.some((x) => x.query === query) && (
        <BizForm action={saveSearch} submit="Save and tell me about new ones" hidden={{ query, fits: s.proKind }} variant="secondary"><TextField label="Name for this search" name="name" defaultValue={guess} maxLength={NAME_MAX} required /></BizForm>
      )}
      {saved.length > 0 && (
        <ul className="grid gap-2">
          {saved.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 first:border-0 first:pt-0"><Link href={`/directory?${x.query}`} className="inline-flex min-h-12 items-center font-semibold long-text">{x.name}</Link><BizForm action={dropSearch} submit="Remove" label={`Remove ${x.name}`} hidden={{ id: x.id }} variant="ghost" size="sm" /></li>)}
        </ul>
      )}
    </Fold>
  );
}
