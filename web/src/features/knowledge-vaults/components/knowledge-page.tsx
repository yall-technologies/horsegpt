import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { NotOnYet, SectionTitle } from "@/components/learn/parts";
import { myBarns } from "@/lib/data/learn";
import { vaultsList, type Vault } from "../data/vaults";
import { groupVaults } from "../domain/vault-words";
import { Hits, SearchBox } from "./hits";
import { VaultForm } from "./vault-form";

export const knowledgeMetadata: Metadata = { title: "Knowledge vaults" };

function VaultList({ rows }: { rows: Vault[] }) {
  return (
    <ul className="grid gap-2">
      {rows.map((v) => (
        <li key={v.id}>
          <Link href={`/knowledge/${v.id}`} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="font-bold long-text">{v.title}</span>
              <span className="text-[14.5px] text-muted long-text">
                {v.documents} {v.documents === 1 ? "document" : "documents"} · {v.visibility === "public" ? "All members" : v.team_name ?? "Private"}
                {!v.mine && v.owner_name ? ` · by ${v.owner_name}` : ""}
              </span>
            </span>
            <Icon name="chevronRight" className="text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function KnowledgePage({ searchParams }: { searchParams?: Promise<{ q?: string }> }) {
  const q = ((await searchParams)?.q ?? "").trim();
  const [vaults, teams] = await Promise.all([vaultsList(), myBarns()]);
  const groups = groupVaults(vaults.rows, teams.map((t) => t.barn_id));
  const sections = [["Your vaults", groups.mine], ["From your teams", groups.team], ["Open to all members", groups.open], ["Seen as an editor", groups.other]] as const;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Knowledge vaults" sub="Keep rules, policies and notes in one place, then search them and see which page each answer came from." />
      {vaults.state === "missing" ? <NotOnYet what="Knowledge vaults" />
        : vaults.state === "error" ? <LoadFailed what="your vaults" href="/knowledge" />
        : (
          <>
            {vaults.rows.length > 0 && <SearchBox action="/knowledge" q={q} label="Search all vaults" />}
            {q && (
              <section aria-labelledby="vault-hits" className="grid gap-2">
                <h2 id="vault-hits">What we found</h2>
                <Hits vault={null} q={q} back="/knowledge" />
              </section>
            )}
            {vaults.rows.length === 0 && <EmptyState title="No vaults yet" body="Make your first one below, then add a document to it." />}
            {sections.map(([title, rows]) => rows.length > 0 && (
              <section key={title}><SectionTitle>{title}</SectionTitle><VaultList rows={rows} /></section>
            ))}
            <section aria-labelledby="new-vault" className="mt-4 grid gap-3 rounded-[16px] border border-line bg-side p-4">
              <h2 id="new-vault">Make a vault</h2>
              <VaultForm teams={teams} />
            </section>
            {groups.away.length > 0 && (
              <details className="rounded-[16px] border border-line bg-card">
                <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">Put away ({groups.away.length})</summary>
                <div className="border-t border-line p-4"><VaultList rows={groups.away} /></div>
              </details>
            )}
          </>
        )}
    </div>
  );
}
