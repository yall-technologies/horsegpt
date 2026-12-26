import Link from "next/link";
import { EmptyState } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { NotOnYet } from "@/components/learn/parts";
import { vaultSearch } from "../data/vaults";
import { pageLink } from "../domain/vault-words";

const QUERY_MAX = 300;

export function SearchBox({ action, q, label }: { action: string; q: string; label: string }) {
  return (
    <form method="get" action={action} role="search" className="flex flex-wrap items-end gap-2">
      <div className="field min-w-0 flex-1 basis-56">
        <label htmlFor="vault-q">{label}</label>
        <input id="vault-q" name="q" type="search" className="input" defaultValue={q} maxLength={QUERY_MAX} required />
      </div>
      <button type="submit" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Search</button>
    </form>
  );
}

/** Passages that match, each with where it came from. `vault` is null to search every vault the member may open. */
export async function Hits({ vault, q, back }: { vault: string | null; q: string; back: string }) {
  const r = await vaultSearch(vault, q);
  if (r.state === "missing") return <NotOnYet what="Vault search" />;
  if (r.state === "error") return <LoadFailed what="the search" href={`${back}?q=${encodeURIComponent(q)}`} />;
  if (!r.rows.length) return <EmptyState title="Nothing matched" body="Try fewer words, or a different word for the same thing." action={{ label: "Clear the search", href: back }} />;
  return (
    <ul className="grid gap-2">
      {r.rows.map((h) => (
        <li key={h.id} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4">
          {h.heading && <h3 className="text-[16px] long-text">{h.heading}</h3>}
          <p className="whitespace-pre-line long-text">{h.body}</p>
          <p className="text-[14.5px] text-muted long-text">
            From{" "}
            {h.source_url ? <a href={pageLink(h.source_url, h.page)} target="_blank" rel="noopener noreferrer">{h.document}</a> : h.document}
            {h.page ? `, page ${h.page}` : ""}
            {!vault && <>{" "}in <Link href={`/knowledge/${h.vault_id}`}>{h.vault_title}</Link></>}
          </p>
        </li>
      ))}
    </ul>
  );
}
