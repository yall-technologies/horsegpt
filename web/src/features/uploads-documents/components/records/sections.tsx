import Image from "next/image";
import type { HorseRecordData, ResultRow } from "../../domain/extract-core";
import { dollars, ordinal, shortDate, longDate } from "../../domain/extract-core";
import { Avatar } from "@core/ui/avatar";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { FactGrid } from "./fact-grid";
import { SourceTags } from "./source-tag";
import { TrustChip } from "./trust-chip";
import { trustOfResult } from "@/lib/community-core";
import { WrongButton } from "@/components/community/wrong-sheet";
import { SectionCard } from "./section-card";


// Horse page sections built from saved uploads. Each one is exported so the horse page can mount it;
// /records/[horseId] shows them together. Every fact shows where it came from.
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
              <Avatar initials={`${first?.[0] ?? ""}${rest.at(-1)?.[0] ?? ""}`} size={40} />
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
