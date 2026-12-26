import { EmptyState, PageHeader } from "@core/ui";
import { QuickForm } from "@features/learn";
import { ReportItem } from "@features/learn/server";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { myBarns } from "@/lib/data/learn";
import { isUuid } from "@/lib/learn-core";
import { putAwayVault, removeDoc } from "../actions/vaults";
import { vaultDocs, vaultOne, type Vault } from "../data/vaults";
import { whoCanSee } from "../domain/vault-words";
import { DocForms } from "./doc-forms";
import { Hits, SearchBox } from "./hits";
import { VaultForm } from "./vault-form";

async function Documents({ vault }: { vault: Vault }) {
  const docs = await vaultDocs(vault.id);
  if (docs.state === "missing") return <NotOnYet what="Documents" />;
  if (docs.state === "error") return <LoadFailed what="the documents" href={`/knowledge/${vault.id}`} />;
  if (!docs.rows.length) return <EmptyState title="No documents yet" body={vault.mine ? "Add one below. Then you can search it." : "The owner hasn't added one yet."} />;
  return (
    <ul className="grid gap-2">
      {docs.rows.map((d) => (
        <li key={d.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          <p className="font-semibold long-text">{d.title}</p>
          <p className="text-[14.5px] text-muted">{d.passages} {d.passages === 1 ? "passage" : "passages"}</p>
          {d.source_url && <a href={d.source_url} target="_blank" rel="noopener noreferrer" className="tap-link justify-self-start">Open the source<span className="sr-only"> of {d.title}</span></a>}
          {vault.mine && <QuickForm action={removeDoc} hidden={{ id: d.id }} label="Take out" busyLabel="Taking out…" confirm="Tap again to take it out" variant="danger" size="sm" />}
        </li>
      ))}
    </ul>
  );
}

export async function VaultPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params;
  const q = ((await searchParams).q ?? "").trim();
  const here = `/knowledge/${id}`;
  const { row: vault, state } = isUuid(id) ? await vaultOne(id) : { row: null, state: "ok" as const };
  if (!vault) {
    return (
      <div className="mx-auto max-w-[760px]">
        <BackLink href="/knowledge" label="Knowledge vaults" />
        {state === "missing" ? <NotOnYet what="Knowledge vaults" />
          : state === "error" ? <LoadFailed what="this vault" href={here} />
          : <EmptyState title="That vault isn't available" body="It may have been put away, or it isn't shared with you." action={{ label: "See your vaults", href: "/knowledge" }} />}
      </div>
    );
  }
  const away = vault.status !== "active";
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>
        <BackLink href="/knowledge" label="Knowledge vaults" />
        <PageHeader title={vault.title} sub={`${vault.mine ? "Your vault" : `By ${vault.owner_name ?? "HorseGPT"}`}. ${away ? "It is put away, so only you can see it." : whoCanSee(vault.visibility, vault.team_name)}`} />
      </div>
      {vault.documents > 0 && <SearchBox action={here} q={q} label="Search this vault" />}
      {q && (
        <section aria-labelledby="vault-hits" className="grid gap-2">
          <h2 id="vault-hits">What we found</h2>
          <Hits vault={vault.id} q={q} back={here} />
        </section>
      )}
      <section><SectionTitle>Documents</SectionTitle><Documents vault={vault} /></section>
      {vault.mine && !away && <section><SectionTitle>Add a document</SectionTitle><DocForms vault={vault} /></section>}
      {vault.mine && (
        <section className="grid gap-3">
          <SectionTitle>This vault</SectionTitle>
          <details className="rounded-[16px] border border-line bg-card">
            <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">Change the name or who can open it</summary>
            <div className="border-t border-line p-4"><VaultForm teams={await myBarns()} vault={vault} /></div>
          </details>
          <QuickForm action={putAwayVault} hidden={{ id: vault.id, away: away ? "0" : "1" }} label={away ? "Bring it back" : "Put this vault away"}
            confirm={away ? undefined : "Tap again to put it away"} variant="secondary" />
        </section>
      )}
      {!vault.mine && vault.visibility === "public" && <ReportItem kind="vault" id={vault.id} what="this vault" />}
    </div>
  );
}
