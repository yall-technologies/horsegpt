import type { HorseRecordData, PedNode } from "../../domain/extract-core";
import { cx } from "@core/ui/cx";
import { TrustChip } from "./trust-chip";
import { type TrustLevel } from "@/lib/community-core";
import { SectionCard } from "./section-card";

const PUBLISHED_SOURCE: TrustLevel = 3;
const COMMUNITY_WITH_PROOF: TrustLevel = 4;
/** Each parent spans four grid rows (its two parents and four grandparents). */
const ROWS_PER_PARENT = 4;

// Pedigree: sire and dam big, then the grandparents and great-grandparents, each with its match status.
const STATUS: Record<PedNode["status"], string> = { new: "New page", linked: "Linked · registry match", skipped: "Not saved", unknown: "UNKNOWN" };
function nodeStatus(n: PedNode) {
  if (n.path === "S" && n.status === "new") return "New stallion page";
  return STATUS[n.status];
}
// Sire and dam carry a trust level: a registry match is a published source (T3); read from a paper the
// member sent, it's community with proof (T4) until an association record or DNA backs it.
function parentTrust(n: PedNode): TrustLevel | null {
  if (n.path !== "S" && n.path !== "D") return null;
  return n.status === "linked" ? PUBLISHED_SOURCE : n.status === "new" ? COMMUNITY_WITH_PROOF : null;
}
function PedCard({ n, big }: { n: PedNode | undefined; big?: boolean }) {
  if (!n) return <div className="rounded-[12px] border border-dashed border-line px-3 py-2 text-[15px] text-muted">UNKNOWN</div>;
  const line = [n.detail || n.year, n.regNo].filter(Boolean).join(" · ");
  return (
    <div className={cx("h-full rounded-[12px] border border-line bg-card px-3 py-2", big && "md:py-3")}>
      <p className="font-bold leading-snug long-text">{n.name}</p>
      {line && <p className="text-[14px] text-muted num">{line}</p>}
      <p className={cx("text-[14px] font-semibold", n.status === "skipped" ? "text-muted" : "text-ink")}>{nodeStatus(n)}</p>
      {big && parentTrust(n) && <TrustChip level={parentTrust(n)!} className="mt-1" />}
    </div>
  );
}

export function PedigreeCard({ record }: { record: HorseRecordData }) {
  if (!record.pedigree.length) return null;
  const at = (p: string) => record.pedigree.find((n) => n.path === p);
  const gg = ["SSS", "SSD", "SDS", "SDD", "DSS", "DSD", "DDS", "DDD"];
  return (
    <SectionCard title="Pedigree" sources={record.pedigreeSource ? [record.pedigreeSource] : undefined} id="pedigree">
      {/* Laptop: three generations side by side. */}
      <div className="hidden md:block">
        <div className="mb-2 grid grid-cols-3 gap-4 text-[13px] font-semibold uppercase tracking-[.04em] text-muted">
          <span>Parents</span><span>Grandparents</span><span>Great-grandparents</span>
        </div>
        <div className="grid grid-cols-3 grid-rows-8 gap-x-4 gap-y-2">
          {["S", "D"].map((p, i) => <div key={p} className="col-start-1 row-span-4 self-center" style={{ gridRowStart: i * ROWS_PER_PARENT + 1 }}><PedCard n={at(p)} big /></div>)}
          {["SS", "SD", "DS", "DD"].map((p, i) => <div key={p} className="col-start-2 row-span-2 self-center" style={{ gridRowStart: i * 2 + 1 }}><PedCard n={at(p)} /></div>)}
          {gg.map((p, i) => <div key={p} className="col-start-3" style={{ gridRowStart: i + 1 }}><PedCard n={at(p)} /></div>)}
        </div>
      </div>
      {/* Phone: sire line, then dam line. */}
      <div className="grid grid-cols-1 gap-4 md:hidden">
        {(["S", "D"] as const).map((p) => {
          const n = at(p);
          return (
            <div key={p}>
              <p className="mb-1.5 text-[14.5px] font-semibold text-muted">{p === "S" ? "Sire" : "Dam"} · {n ? nodeStatus(n).toLowerCase() : "unknown"}</p>
              <PedCard n={n} big />
              <ul className="mt-2 grid grid-cols-1 gap-2 border-l-2 border-line pl-3">
                {[`${p}S`, `${p}D`].map((q) => {
                  const g = at(q);
                  return (
                    <li key={q}>
                      <p className="font-semibold long-text">{g?.name ?? "UNKNOWN"} {g?.year && <span className="font-normal text-muted num">{g.year}</span>}</p>
                      <p className="text-[15px] text-muted long-text">{[at(`${q}S`)?.name ?? "UNKNOWN", at(`${q}D`)?.name ?? "UNKNOWN"].join(" × ")}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {record.conflictsNote && <p className="mt-4 rounded-[12px] bg-side px-3.5 py-3 text-[15px]">{record.conflictsNote}</p>}
    </SectionCard>
  );
}
