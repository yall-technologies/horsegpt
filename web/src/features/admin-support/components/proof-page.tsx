import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { Section } from "@/components/admin/bits";
import { listProof } from "../services/list-proof";
import type { GapRow } from "../domain/proof-rows";

export const proofMetadata: Metadata = { title: "Process proof" };
const HASH_SHOWN = 12;

function bySubject(gaps: GapRow[]): [string, GapRow[]][] {
  const out = new Map<string, GapRow[]>();
  for (const g of gaps) {
    const key = `${g.playbook_id} · ${g.subject_kind} ${g.subject_ref}`;
    out.set(key, [...(out.get(key) ?? []), g]);
  }
  return [...out.entries()];
}

/** Admin Process proof: the locked playbooks (git and database copies match), every step still owed, change requests. */
export async function ProofPage() {
  const { view, error } = await listProof();
  const groups = bySubject(view.gaps);
  return (
    <>
      <PageHeader title="Process proof" sub="Every build, load and change follows a locked playbook and leaves proof. Steps still owed are listed here until they are done." />
      {error && <p role="alert" className="error-box">{error}</p>}
      <Section id="owed" title={`Steps still owed (${view.gaps.length})`}>
        {groups.length === 0 ? <p className="text-[15px] text-muted">Nothing owed. Every run has its proof.</p> : (
          <ul className="grid gap-4">
            {groups.map(([key, rows]) => (
              <li key={key} className="rounded-[12px] border border-line p-4">
                <p className="font-semibold">{key}{rows[0]?.roadmap_item ? ` · roadmap ${rows[0].roadmap_item}` : ""}</p>
                <ul className="mt-2 grid gap-1 text-[15px]">
                  {rows.map((r) => <li key={r.step_id}><span className="font-semibold">{r.step_id}</span> {r.step_name} <span className="text-muted">({r.status}, {r.when_at.replace("_", " ")})</span></li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section id="playbooks" title={`Locked playbooks (${view.playbooks.length})`}>
        {view.playbooks.length === 0 && <p className="text-[15px] text-muted">No playbooks loaded yet.</p>}
        <ul className="grid gap-2 text-[15px]">
          {view.playbooks.map((p) => (
            <li key={p.id}><span className="font-semibold">{p.id}</span> version {p.version} · {p.hash.slice(0, HASH_SHOWN)} · approved: {p.approval_ref}</li>
          ))}
        </ul>
      </Section>
      <Section id="requests" title={`Change requests (${view.requests.length})`}>
        {view.requests.length === 0 ? <p className="text-[15px] text-muted">No change requests.</p> : (
          <ul className="grid gap-2 text-[15px]">
            {view.requests.map((r) => <li key={r.id}><span className="font-semibold">{r.status}</span> · {r.kind} {r.target_ids.join(", ")}: {r.what}</li>)}
          </ul>
        )}
      </Section>
    </>
  );
}
