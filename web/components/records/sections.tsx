import Image from "next/image";
import type { ReactNode } from "react";
import type { HorseRecordData, MediaItem, PedNode, ResultRow } from "@/lib/extract/core";
import { dollars, money, ordinal, shortDate, longDate } from "@/lib/extract/core";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { FactGrid } from "./fact-grid";
import { SourceTag, SourceTags } from "./source-tag";
import { RecordQuestion } from "./record-question";
import { TrustChip } from "./trust-chip";
import { trustOfResult, type TrustLevel } from "@/lib/community-core";
import { WrongButton } from "@/components/community/wrong-sheet";

// Horse page sections built from saved uploads. Each one is exported so the horse page can mount it;
// /records/[horseId] shows them together. Every fact shows where it came from.

export function SectionCard({ title, sources, aside, children, className, id }: {
  title: string; sources?: HorseRecordData["sources"]; aside?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  return (
    <section aria-labelledby={id ? `${id}-h` : undefined} className={cx("rounded-[16px] border border-line bg-card p-4 md:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 id={id ? `${id}-h` : undefined} className="text-[19px] md:text-[18px]">{title}</h2>
        {sources && <SourceTags sources={sources} />}
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

const pron = (sex: string | null) => (/mare|filly/i.test(sex ?? "") ? { obj: "her", pos: "Her" } : /stallion|gelding|colt/i.test(sex ?? "") ? { obj: "him", pos: "His" } : { obj: "it", pos: "Its" });

export function RecordHeader({ record, photoUrl, askHref = "/chat", addHref = "/chat?attach=1" }: { record: HorseRecordData; photoUrl?: string | null; askHref?: string; addHref?: string }) {
  const { obj } = pron(record.sex);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[240px_minmax(0,1fr)] md:gap-7">
      {photoUrl ? (
        <Image src={photoUrl} alt={`Registration paper for ${record.name}`} width={480} height={330} unoptimized
          className="aspect-[16/10] w-full rounded-[16px] border border-line object-cover md:aspect-[24/17]" />
      ) : (
        <div className="hidden aspect-[24/17] place-items-center rounded-[16px] border border-line bg-side text-muted md:grid">
          <Icon name="horse" size={40} />
        </div>
      )}
      <div className="min-w-0">
        <h1 className="text-[34px] leading-tight tracking-[-0.02em] long-text md:text-[30px]">{record.name}</h1>
        <SourceTags sources={record.sources} className="mt-2" />
        <FactGrid facts={record.facts.map((f) => ({ label: f.label, value: f.value, title: f.quote ? `Read as: ${f.quote}` : undefined }))} className="mt-4 md:mt-3.5" />
        <div className="mt-5 grid grid-cols-1 gap-3 md:mt-4 md:flex md:flex-wrap">
          <ButtonLink href={askHref} variant="primary" className="md:px-5">Ask about {obj}</ButtonLink>
          <ButtonLink href={addHref} variant="secondary" icon="plus">Add photos or videos</ButtonLink>
        </div>
      </div>
    </div>
  );
}

export function SavedSummary({ summary }: { summary: NonNullable<HorseRecordData["summary"]> }) {
  return (
    <div role="status" className="flex gap-3 rounded-[16px] border border-line bg-side px-4 py-3.5 md:px-5">
      <Icon name="check" className="mt-1 text-ok" />
      <p className="text-[16.5px] md:text-[15.5px]">
        <strong>Saved from your {summary.uploads === 1 ? "upload" : `${summary.uploads} uploads`}.</strong>{" "}
        {summary.creates} new {summary.creates === 1 ? "page" : "pages"}, {summary.links} linked, {summary.duplicates} {summary.duplicates === 1 ? "duplicate" : "duplicates"} avoided.
        {summary.pending && <span className="text-muted"> {summary.pending}</span>}
      </p>
    </div>
  );
}

export function PeopleCard({ record }: { record: HorseRecordData }) {
  if (!record.people.length) return null;
  const sources = [...new Map(record.people.slice(0, 1).map((p) => [p.source.label, p.source])).values()];
  return (
    <SectionCard title="People" sources={sources} id="people">
      <ul className="divide-y divide-line">
        {record.people.map((p) => {
          const [first, ...rest] = p.name.split(" ");
          return (
            <li key={p.name} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <Avatar initials={`${first[0] ?? ""}${rest.at(-1)?.[0] ?? ""}`} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.name}</p>
                <p className="text-[14.5px] text-muted">{p.role}</p>
              </div>
              <span className={cx("text-[14.5px] font-semibold", p.linked ? "text-teal-dark" : "text-muted")}>{p.linked ? "Linked" : "Not linked"}</span>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

function resultLine(r: ResultRow) {
  return [r.className, r.place != null ? `${r.tie ? "T-" : ""}${ordinal(r.place)}` : null, r.rider ? `ridden by ${r.rider}` : null, r.producer].filter(Boolean).join(" · ");
}

export function ResultsCard({ record, title }: { record: HorseRecordData; title?: string }) {
  const { pos, obj } = pron(record.sex);
  const rows = record.results;
  return (
    <SectionCard title={title ?? `${pos} results`} id="his-results"
      sources={rows.length ? [...new Map(rows.flatMap((r) => [r.source, ...(r.status === "confirmed" ? [{ kind: "confirmed" as const, label: "You confirmed" }] : [])]).map((s) => [s.label, s])).values()] : undefined}>
      {rows.length ? (
        <ul className="grid grid-cols-1 gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <p><strong>{r.event}</strong> <span className="text-muted">· {[r.city, longDate(r.date)].filter(Boolean).join(" · ")}</span></p>
              <p className="text-[15px] text-muted">{resultLine(r)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <TrustChip level={trustOfResult(r)} />
                <WrongButton className="-mx-2" target={{ kind: "result", id: r.id, label: [record.name, r.event, r.className].filter(Boolean).join(" · "), imported: r.source.kind === "registry",
                  current: { placing: r.place != null ? `${r.tie ? "T-" : ""}${ordinal(r.place)}` : null, money: r.money ? dollars(r.money) : null, date: shortDate(r.date) || null, rider: r.rider, horse: record.name } }} />
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">No results for {obj} in our data yet.</p>
      )}
      <p className="mt-4 text-[15px] text-muted">Add a run video and I&apos;ll tag {obj}, the rider and the event.</p>
    </SectionCard>
  );
}

const STATUS: Record<PedNode["status"], string> = { new: "New page", linked: "Linked · registry match", skipped: "Not saved", unknown: "UNKNOWN" };
function nodeStatus(n: PedNode) {
  if (n.path === "S" && n.status === "new") return "New stallion page";
  return STATUS[n.status];
}
// Sire and dam carry a trust level: a registry match is a published source (T3); read from a paper the
// member sent, it's community with proof (T4) until an association record or DNA backs it.
function parentTrust(n: PedNode): TrustLevel | null {
  if (n.path !== "S" && n.path !== "D") return null;
  return n.status === "linked" ? 3 : n.status === "new" ? 4 : null;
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
          {["S", "D"].map((p, i) => <div key={p} className="col-start-1 row-span-4 self-center" style={{ gridRowStart: i * 4 + 1 }}><PedCard n={at(p)} big /></div>)}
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

export function EarningsCard({ record }: { record: HorseRecordData }) {
  const e = record.earnings;
  if (!e) return null;
  return (
    <SectionCard title={`${e.relation === "Dam" ? "Dam: " : ""}${e.horse}`} sources={[e.source]} id="earnings">
      <dl className="grid grid-cols-1 gap-4 md:grid-cols-[auto_auto_1fr] md:gap-10">
        <div>
          <dt className="text-[14.5px] text-muted">Earnings on the report, {e.years}</dt>
          <dd className="text-[32px] font-bold leading-tight tracking-[-0.01em] num md:text-[30px]">{dollars(e.total)}</dd>
        </div>
        <div>
          <dt className="text-[14.5px] text-muted">Placings</dt>
          <dd className="text-[32px] font-bold leading-tight num md:text-[30px]">{e.placings}</dd>
        </div>
        {e.best && (
          <div>
            <dt className="text-[14.5px] text-muted">Best check</dt>
            <dd className="font-semibold">{e.best}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[15.5px] num">
          <caption className="sr-only">Earnings by year for {e.horse}</caption>
          <thead>
            <tr className="border-b border-line text-[13.5px] text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">Year</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Owner</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Rider</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Placings</th>
              <th scope="col" className="py-2 text-right font-semibold">Earnings</th>
            </tr>
          </thead>
          <tbody>
            {e.rows.map((r) => (
              <tr key={r.year} className="border-b border-line align-top">
                <th scope="row" className="py-2.5 pr-3 font-semibold">
                  {r.year}
                  <span className="block text-[14px] font-normal text-muted md:hidden">{r.owners.join(", ")}, ridden by {r.riders.join(", ")}</span>
                </th>
                <td className="hidden py-2.5 pr-3 md:table-cell">{r.owners.join(", ")}</td>
                <td className="hidden py-2.5 pr-3 md:table-cell">{r.riders.join(", ")}</td>
                <td className="py-2.5 pr-3 text-right">{r.placings}</td>
                <td className="py-2.5 text-right">{money(r.earnings)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className="py-2.5 pr-3">Total</th>
              <td className="hidden md:table-cell" /><td className="hidden md:table-cell" />
              <td className="py-2.5 pr-3 text-right">{e.placings}</td>
              <td className="py-2.5 text-right">{money(e.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-[15px] text-muted">
        {e.reportDate && <>Report run {shortDate(e.reportDate)}, so later results aren&apos;t on it. </>}{e.note}
      </p>
    </SectionCard>
  );
}

export function LaterResultsCard({ record, recordId }: { record: HorseRecordData; recordId?: string }) {
  const rows = record.laterResults;
  if (!rows.length && !record.question) return null;
  const groups = new Map<string, ResultRow[]>();
  for (const r of rows) groups.set(`${r.event}|${r.date}`, [...(groups.get(`${r.event}|${r.date}`) ?? []), r]);
  return (
    <SectionCard title="Since the report" sources={rows.length ? [rows[0].source] : undefined} id="later">
      <ul className="divide-y divide-line">
        {[...groups.values()].map((g) => {
          const r = g[0];
          const won = g.reduce((t, x) => t + (x.money ?? 0), 0);
          const paid = g.filter((x) => x.place != null);
          return (
            <li key={r.id} className="flex gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                <p><strong>{r.event}</strong> <span className="text-muted">· {[r.city, shortDate(r.date), r.producer].filter(Boolean).join(" · ")}</span></p>
                <p className="text-[15px] text-muted">
                  {paid.length ? paid.map((x) => `${x.className ?? "Class"} ${ordinal(x.place!)}`).join(" · ") : `${g.length} ${g.length === 1 ? "entry" : "entries"}, no checks listed`}
                  {r.rider && ` · ${r.rider}`}
                </p>
              </div>
              {won > 0 && <span className="shrink-0 font-bold num">{dollars(won)}</span>}
            </li>
          );
        })}
      </ul>
      {record.question && <RecordQuestion recordId={recordId} id={record.question.id} text={record.question.text} />}
    </SectionCard>
  );
}

export function OffspringCards({ record }: { record: HorseRecordData }) {
  if (!record.offspring.length) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {record.offspring.map((o) => (
        <SectionCard key={o.title} title={o.title} sources={[o.source]}>
          {o.note && <p className="-mt-1 mb-2 text-[15px] text-muted">{o.note}</p>}
          <ul className="divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.name} className="flex gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold long-text">{i.name}</p>
                  {i.detail && <p className="text-[14.5px] text-muted">{i.detail}</p>}
                </div>
                {i.money != null && <span className="shrink-0 font-semibold num">{dollars(i.money)}</span>}
              </li>
            ))}
          </ul>
        </SectionCard>
      ))}
    </div>
  );
}

const TAG_LABEL: Record<string, string> = { horse: "Horse", event: "Events", rider: "Riders", breeder: "Breeder" };
export function MediaCard({ media, links = {}, addHref = "/chat?attach=1" }: { media: MediaItem[]; links?: Record<string, string>; addHref?: string }) {
  return (
    <SectionCard title="Files and media" id="media">
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {media.map((m) => {
          const url = m.path ? links[m.path] : undefined;
          return (
            <li key={m.id} className="overflow-hidden rounded-[14px] border border-line">
              <div className="grid aspect-[16/9] place-items-center bg-side text-muted">
                {url && m.kind === "photo"
                  ? <Image src={url} alt={m.title} width={400} height={225} unoptimized className="h-full w-full object-cover" />
                  : <Icon name={m.kind === "video" ? "video" : m.kind === "photo" ? "photo" : "doc"} size={36} />}
              </div>
              <div className="p-3">
                <p className="font-semibold">{url ? <a href={url} target="_blank" rel="noopener noreferrer">{m.title}</a> : m.title}</p>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[14.5px]">
                  {m.tags.map((t) => (
                    <div key={t.kind + t.label} className="contents">
                      <dt className="text-muted">{TAG_LABEL[t.kind] ?? t.kind}</dt><dd className="long-text">{t.label}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          );
        })}
        <li className="grid grid-cols-1 content-center gap-2 rounded-[14px] border border-dashed border-line-strong p-4">
          <ButtonLink href={addHref} variant="secondary" icon="plus">Add a photo or run video</ButtonLink>
          <p className="text-[14.5px] text-muted">I&apos;ll tag the horse, rider and event from what I see and the date.</p>
        </li>
      </ul>
    </SectionCard>
  );
}

// Everything together, in the order of the approved horse page mockup.
export function HorseRecordView({ record, recordId, tab = "overview", photoUrl, links }: {
  record: HorseRecordData; recordId?: string; tab?: string; photoUrl?: string | null; links?: Record<string, string>;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:gap-5">
      {(tab === "overview" || tab === "pedigree") && (
        <>
          {tab === "overview" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-4">
              <PeopleCard record={record} />
              <ResultsCard record={record} />
            </div>
          )}
          <PedigreeCard record={record} />
        </>
      )}
      {(tab === "overview" || tab === "results") && (
        <>
          {tab === "results" && <ResultsCard record={record} />}
          <EarningsCard record={record} />
          <LaterResultsCard record={record} recordId={recordId} />
          <OffspringCards record={record} />
        </>
      )}
      {(tab === "overview" || tab === "media") && <MediaCard media={record.media} links={links} />}
      {tab === "notes" && (
        <SectionCard title="Notes">
          <p className="text-muted">No notes yet. Ask in chat to add one, for example &quot;note that he pulls left at the first barrel&quot;.</p>
        </SectionCard>
      )}
    </div>
  );
}
