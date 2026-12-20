import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listPlaybooks, listProofGaps, listProofRuns } from "../server/read-proof";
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

export async function ProofPage() {
  await requireStudioAdmin();
  const t = await getT();
  const [books, gaps, runs] = await Promise.all([listPlaybooks(), listProofGaps(), listProofRuns()]);
  const groups = bySubject(gaps.rows);
  return (
    <>
      <PageHeader title={t("proof.title")} sub={t("proof.sub")} />
      {books.state === "error" || gaps.state === "error" ? <ErrorState title={t("proof.loadFail")} />
        : books.state === "missing" ? <EmptyState icon="clock" title={t("proof.missing")} body={t("proof.missingBody")} />
        : (
          <>
            <section className="mb-6">
              <h2 className="mb-3 text-[18px] font-semibold">{t("proof.owed", { n: gaps.rows.length })}</h2>
              {groups.length === 0 ? <p className="text-[15px] text-muted">{t("proof.noneOwed")}</p> : (
                <ul className="grid gap-4">
                  {groups.map(([key, rows]) => (
                    <li key={key} className="rounded-[12px] border border-line p-4">
                      <p className="font-semibold">{key}{rows[0]?.roadmap_item ? ` · ${rows[0].roadmap_item}` : ""}</p>
                      <ul className="mt-2 grid gap-1 text-[15px]">
                        {rows.map((r) => (
                          <li key={`${r.run_id}-${r.step_id}`}>
                            <span className="font-semibold">{r.step_id}</span> {r.step_name}{" "}
                            <span className="text-muted">({r.status})</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="mb-6">
              <h2 className="mb-3 text-[18px] font-semibold">{t("proof.playbooks", { n: books.rows.length })}</h2>
              {books.rows.length === 0 ? <p className="text-[15px] text-muted">{t("proof.noBooks")}</p> : (
                <ul className="grid gap-2 text-[15px]">
                  {books.rows.map((p) => (
                    <li key={p.playbook_id}>
                      <span className="font-semibold">{p.playbook_id}</span> v{p.version} · {p.hash.slice(0, HASH_SHOWN)} · {p.approval_ref}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2 className="mb-3 text-[18px] font-semibold">{t("proof.runs", { n: runs.rows.length })}</h2>
              <ul className="grid gap-2 text-[15px]">
                {runs.rows.map((r) => (
                  <li key={r.id}>{r.playbook_id} · {r.subject_kind} {r.subject_ref} · {r.status}{r.roadmap_item ? ` · ${r.roadmap_item}` : ""}</li>
                ))}
              </ul>
            </section>
          </>
        )}
    </>
  );
}
