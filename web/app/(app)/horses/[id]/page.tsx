import { HorsePrograms, type HorseProgram } from "@/components/horses/horse-programs";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { REGISTRY_SOURCE } from "@/lib/registry";
import { getHorse, getHorseAccess, getHorseFiles, getHorseHealth, getHorsePedigree, getHorseResults, getOffspring, type HorseRecord } from "@/lib/data/horses";
import { getLines, getPageState } from "@/lib/data/page-people";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { listCareRecords } from "@/lib/data/care";
import { getTz } from "@/lib/tz";
import { JournalForm } from "@/components/horses/journal-form";
import { peopleBase } from "@/lib/people";
import type { Loaded } from "@/lib/data/safe";
import { PedigreeTree, pedigreeLine } from "@/components/horses/pedigree";
import { ParentName, parentHrefs } from "@/components/horses/parent-link";
import { HorseCard, horseLine, titleCase } from "@/components/horses/horse-card";
import { AddHorseButton } from "@/components/horses/add-horse-button";
import { HorsePhoto } from "@/components/horses/horse-photo";
import { HorseFilesUpload } from "@/components/horses/horse-files-upload";
import { RemoveFileButton } from "@/components/horses/remove-file-button";
import { PeopleLists } from "@/components/people/people-lists";
import { Flash } from "@/components/people/flash";
import { ReportForm } from "@/components/report-form";
import { Badge, ButtonLink, EmptyState, Icon, Tabs } from "@/components/ui";
import { AddRecordSheet } from "@/components/care/add-record-sheet";
import { CARE_KINDS } from "@/lib/care-kinds";

export const metadata: Metadata = { title: "Horse" };

const TABS = [["info", "Info"], ["health", "Health"], ["results", "Results"], ["files", "Files"], ["journal", "Journal"], ["people", "People"]] as const;
type Tab = (typeof TABS)[number][0];

export default async function HorsePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; tab?: string; added?: string; msg?: string }>;
}) {
  const { id: rawId } = await params;
  const { name, tab: rawTab, added, msg } = await searchParams;
  const ref = decodeURIComponent(rawId).slice(0, 80);
  const tab: Tab = (TABS.find(([k]) => k === rawTab)?.[0] ?? "info");
  const { horse, problem } = await getHorse(ref, name?.trim() || undefined);
  if (!horse) notFound();

  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: mineRows } = horse.source === "registry"
    ? await sb.from("animals").select("id").eq("owner_id", me.userId).eq("registry_ref", ref).limit(1)
    : await sb.from("animals").select("id").eq("owner_id", me.userId).eq("id", ref.slice(2)).limit(1);
  const isMine = Boolean(mineRows?.length);
  const access = await getHorseAccess(ref, horse.photoPath);
  const canEdit = access.canEdit;

  const saleStatus = programAnimalId(horse.source, ref, mineRows) ? ((await sb.from("animals").select("sale_status").eq("id", programAnimalId(horse.source, ref, mineRows)!).maybeSingle()).data?.sale_status ?? null) : null;
  // 1.32: incentive programs this horse is in (program_enrollments), shown on the horse itself.
  const programAnimal = programAnimalId(horse.source, ref, mineRows);
  let programRows: HorseProgram[] = [];
  let programNames: string[] = [];
  if (programAnimal) {
    const [{ data: enr }, { data: progs }] = await Promise.all([
      sb.from("program_enrollments").select("id,program_name,year,paid_status,programs(name)").eq("animal_id", programAnimal).order("year", { ascending: false }).limit(50),
      sb.from("programs").select("name").order("name").limit(200),
    ]);
    type E = { id: string; program_name: string | null; year: number | null; paid_status: string; programs: { name: string } | { name: string }[] | null };
    programRows = ((enr ?? []) as E[]).map((e) => { const p = Array.isArray(e.programs) ? e.programs[0] : e.programs;
      return { id: e.id, name: p?.name ?? e.program_name ?? "Program", year: e.year, paid: e.paid_status }; });
    programNames = Array.from(new Set([...((progs ?? []) as { name: string }[]).map((p) => p.name), ...programRows.map((r) => r.name)]));
  }
  const ped = await getHorsePedigree(horse);
  const line = pedigreeLine(ped.byPath);
  const parents = line ? await parentHrefs([line.sire, line.dam, line.damSire], me.userId) : new Map<string, string>();
  const base = `/horses/${encodeURIComponent(ref)}?${new URLSearchParams(name ? { name } : {}).toString()}`;
  const tabHref = (k: string) => `${base}${name ? "&" : ""}tab=${k}`;

  return (
    <article className="mx-auto grid max-w-[952px] gap-1">
      {added && <p role="status" className="notice mb-3">Added to your horses.</p>}
      {msg === "edited" && <p role="status" className="notice mb-3">Saved. Your changes show below.</p>}
      {saleStatus === "sold" && canEdit && (
        <p className="notice mb-3">{horse.callName || horse.name} is marked sold.{" "}
          <Link href={`/horses/${encodeURIComponent(ref)}/people/new?${new URLSearchParams({ ...(name ? { name } : {}), role: "owner" }).toString()}`} className="font-semibold underline">Invite the buyer</Link>{" "}
          so they get the records and join HorseGPT.</p>
      )}
      <header className="grid gap-3 md:grid-cols-[168px_1fr] md:gap-6">
        <div className="flex items-center gap-3 md:block">
          <HorsePhoto url={access.photoUrl} name={horse.name} animalId={access.animalId} canEdit={canEdit} />
          <div className="min-w-0 md:hidden"><Title horse={horse} /></div>
        </div>
        <div className="grid content-start gap-4">
          <div className="hidden md:block"><Title horse={horse} /></div>
          {line && (
            <p className="text-[16px] long-text">
              <span className="text-muted">By </span><ParentName name={line.sire} href={parents.get(line.sire)} />
              <span className="text-muted"> out of </span><ParentName name={line.dam} href={parents.get(line.dam)} />
              {line.damSire && <><span className="text-muted">, by </span><ParentName name={line.damSire} href={parents.get(line.damSire)} /></>}
            </p>
          )}
          <dl className="flex flex-wrap gap-x-5 gap-y-2 sm:gap-x-8 sm:flex-wrap sm:gap-x-8">
            <Fact label="Breed" value={horse.breed} />
            <Fact label="Color" value={horse.color} />
            <Fact label="Foaled" value={horse.foaled ? fmtDay(horse.foaled) : null} num />
            {horse.sex && <Fact label="Sex" value={horse.sex} />}
            {/* 2.102: "Not on file" beside the papers button read like the papers were lost. Empty = a plain next step. */}
            <Fact label="Registration" value={horse.regNo} num empty={canEdit && access.animalId
              ? <Link href={tabHref("files")} className="font-semibold">Add papers to fill it</Link> : "No number yet"} />
            {horse.markings && <Fact label="Markings" value={horse.markings} />}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            {horse.source === "registry" && !isMine && (
              <AddHorseButton horse={{ ref, name: horse.name, breed: horse.breed, color: horse.color, sex: horse.sex, foaled: horse.foaled }} />
            )}
            {isMine && <Badge tone="ok"><Icon name="check" size={14} />In your horses</Badge>}
            {canEdit && access.animalId && (
              <ButtonLink href={`/horses/${encodeURIComponent(ref)}/edit${name ? `?name=${encodeURIComponent(name)}` : ""}`} variant="primary" icon="pencil">Edit horse</ButtonLink>
            )}
            {canEdit && access.animalId && (
              <ButtonLink href={tabHref("files")} variant="secondary" icon="file">Add papers or files</ButtonLink>
            )}
            {isMine && access.animalId && (
              <ButtonLink href={`/horses/${encodeURIComponent(ref)}/share${name ? `?name=${encodeURIComponent(name)}` : ""}`} variant="secondary" icon="invite">Share with vet or farrier</ButtonLink>
            )}
            {/* Owners and anyone the horse is shared with as Can edit (vet, trainer, barn staff) can scan its Coggins:
                the same rule as adding papers, because the scan files the paper on the horse and saves a record. */}
            {canEdit && access.animalId && (
              <ButtonLink href={`/health/coggins?horse=${access.animalId}`} variant="secondary" icon="camera">Scan Coggins</ButtonLink>
            )}
            <ButtonLink href={`/chat?q=${encodeURIComponent(`Tell me about ${horse.name}`)}`} variant="secondary" >
              Ask about this horse
            </ButtonLink>
          </div>
        </div>
      </header>

      {problem && (
        <p role="alert" className="error-box mt-4">Some horse details didn&rsquo;t load: {problem} Reload the page in a minute.</p>
      )}

      <Tabs label="Horse sections" current={tab} items={TABS.map(([k, l]) => ({ key: k, label: l, href: tabHref(k) }))} />

      {tab === "info" && <InfoTab horse={horse} ped={ped} programs={{ animal: programAnimal, rows: programRows, names: programNames, canAdd: isMine }} />}
      {tab === "health" && (
        <>
          {canEdit && access.animalId && (
            // 2.105: health records could only be read here, not added. Same form as the care pages.
            <div className="mb-3">
              <AddRecordSheet label="Add a health record" buttonClassName="max-md:w-full" title={`Add a health record for ${horse.callName || horse.name}`} variant="primary"
                form={{ horses: [{ id: access.animalId, name: horse.callName || horse.name }], kinds: CARE_KINDS.filter((k) => k.tab && k.tab !== "feed" && k.tab !== "files"),
                  area: "health", defaultHorse: access.animalId, defaultKind: "vet_visit", today: todayIn(await getTz()) }} />
            </div>
          )}
          <RecordsTab what="health" horse={horse} isMine={canEdit} load={getHorseHealth(ref)} />
        </>
      )}
      {tab === "results" && <RecordsTab what="results" horse={horse} isMine={canEdit} load={getHorseResults(ref)} />}
      {tab === "files" && (
        <div className="grid gap-5">
          {canEdit && access.animalId && <HorseFilesUpload animalId={access.animalId} horseName={horse.callName || horse.name} />}
          <RecordsTab what="files" horse={horse} isMine={canEdit} load={getHorseFiles(ref)} />
        </div>
      )}
      {tab === "journal" && <JournalTab animalId={access.animalId} canEdit={canEdit} name={horse.callName || horse.name} />}
      {tab === "people" && <PeopleTab horse={horse} msg={msg} nameParam={name} />}

      {horse.source === "member" && !isMine && (
        <div className="mt-8 max-w-md"><ReportForm kind="animal" id={ref.slice(2)} what={horse.name} /></div>
      )}
    </article>
  );
}

function programAnimalId(source: string, ref: string, mineRows: { id: string }[] | null) {
  return source === "member" ? ref.slice(2) : (mineRows?.[0]?.id ?? null);
}

function Title({ horse }: { horse: HorseRecord }) {
  return (
    <div className="grid gap-1.5">
      <h1 className="text-[26px] leading-[1.08] tracking-[-.02em] md:text-[32px] long-text">{horse.name}</h1>
      {horse.callName && <p className="text-[17px]"><span className="text-muted">Called </span><span className="font-semibold">{horse.callName}</span></p>}
      <p className="flex items-center gap-1.5 text-[14.5px] text-muted">
        <Icon name="file" size={17} />{horse.source === "registry" ? "Registry data" : "Added by a member"}
      </p>
    </div>
  );
}

function Fact({ label, value, num, empty }: { label: string; value: string | null; num?: boolean; empty?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className={`text-[17px] font-semibold long-text ${num ? "tabular-nums" : ""}`}>{value ? (num ? value : titleCase(value)) : <span className="font-normal text-muted">{empty ?? "Not on file"}</span>}</dd>
    </div>
  );
}

async function InfoTab({ horse, ped, programs }: { horse: HorseRecord; ped: Awaited<ReturnType<typeof getHorsePedigree>>; programs: { animal: string | null; rows: HorseProgram[]; names: string[]; canAdd: boolean } }) {
  const kids = await getOffspring(horse.name);
  return (
    <div className="grid gap-8">
      <section aria-labelledby="ped" className="grid gap-3">
        <h2 id="ped">Pedigree</h2>
        {ped.problem ? (
          <p role="alert" className="error-box">The pedigree didn&rsquo;t load: {ped.problem} Check your signal and reload in a minute.</p>
        ) : ped.byPath.size === 0 ? (
          <EmptyState icon="horse" title="No pedigree on file"
            body={horse.source === "registry" ? "The registry copy has no ancestors listed for this horse." : "Sire and dam appear here once they are filled in. Owners and editors tap Edit horse to add them."} />
        ) : (
          <>
            <PedigreeTree byPath={ped.byPath} />
            <p className="text-[14px] text-muted">Source: {horse.source === "registry" ? `${REGISTRY_SOURCE}, record ${horse.ref}` : "the member who added this horse"}. Tap a name to look it up.</p>
          </>
        )}
      </section>

      {programs.animal && (
        <section aria-labelledby="programs" className="grid gap-3">
          <h2 id="programs">Incentive programs</h2>
          <HorsePrograms animalId={programs.animal} horse={horse.callName || horse.name} rows={programs.rows} canAdd={programs.canAdd} suggestions={programs.names} />
        </section>
      )}

      <section aria-labelledby="sales-tools" className="grid gap-3">
        <h2 id="sales-tools">Sales and breeding</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          <li><Link href={`/sales?q=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Sale results</Link></li>
          <li><Link href={`/sales?sire=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Foals&rsquo; sale prices</Link></li>
          <li><Link href={`/stallions/${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center underline">Incentive programs</Link></li>
          <li><Link href={horse.source === "registry" ? `/sales/price?reg=${encodeURIComponent(horse.ref)}&horse=${encodeURIComponent(horse.name)}${horse.sex ? `&sex=${encodeURIComponent(horse.sex)}` : ""}${horse.foaled ? `&foal=${encodeURIComponent(horse.foaled.slice(0, 4))}` : ""}` : `/sales/price?mine=${encodeURIComponent(horse.ref.slice(2))}`} className="inline-flex min-h-12 items-center underline">Price and prospect score</Link></li>
        </ul>
      </section>

      <section aria-labelledby="kids" className="grid gap-3">
        <h2 id="kids">Offspring</h2>
        {kids.problem ? (
          <p role="alert" className="error-box">Offspring didn&rsquo;t load: {kids.problem}</p>
        ) : kids.rows.length === 0 ? (
          <p className="text-muted">No foals on record under this name.</p>
        ) : (
          <>
            <ul className="grid gap-2 md:grid-cols-2">
              {kids.rows.slice(0, 12).map((f) => (
                <HorseCard key={f.horse_id} href={`/horses/${encodeURIComponent(f.horse_id)}?name=${encodeURIComponent(f.name)}`} name={f.name}
                  details={horseLine(f.breed, f.foaled)} />
              ))}
            </ul>
            {kids.rows.length > 12 && <Link href={`/horses?foals=${encodeURIComponent(horse.name)}`} className="inline-flex min-h-12 items-center">See all {kids.rows.length} foals</Link>}
          </>
        )}
      </section>
    </div>
  );
}

const RECORD_COPY = {
  health: { title: "No health records yet", icon: "shield", body: "Shots, Coggins, farrier visits and vet notes for this horse show here." },
  results: { title: "No results yet", icon: "ribbon", body: "Runs, placings and times for this horse show here." },
  files: { title: "No files yet", icon: "file", body: "Papers, Coggins, X-rays and photos for this horse show here." },
} as const;

async function RecordsTab({ what, horse, isMine, load }: {
  what: keyof typeof RECORD_COPY; horse: HorseRecord; isMine: boolean;
  load: Promise<Loaded<Record<string, string | boolean | null | undefined>>>;
}) {
  const res = await load;
  const copy = RECORD_COPY[what];
  if (res.state === "error") return <p role="alert" className="error-box">These records didn&rsquo;t load. Reload the page to try again.</p>;
  if (res.rows.length === 0) {
    return (
      <EmptyState icon={copy.icon} title={copy.title}
        body={<>{copy.body} {isMine ? (what === "files" ? "Add the first one above." : "Your own records are free on every plan.") : `Only people listed on ${horse.name} can add them.`}</>}>
        {!isMine && horse.source === "registry" && <p className="text-[14.5px] text-muted">Is this your horse? Add it to your horses first.</p>}
      </EmptyState>
    );
  }
  return (
    <ul className="grid gap-2">
      {res.rows.map((r) => (
        <li key={String(r.id)} className="rounded-[14px] border border-line bg-card p-3.5">
          {r.url ? (
            <a href={String(r.url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold underline long-text">
              <Icon name={r.is_pdf ? "doc" : "image"} size={18} />{String(r.title ?? "File")}
            </a>
          ) : <p className="font-semibold long-text">{String(r.title ?? r.event_name ?? "Record")}</p>}
          {r.note && <p className="text-[15.5px] long-text">{String(r.note)}</p>}
          <p className="text-[15px] text-muted tabular-nums">{[r.kind, r.class_name, r.placing, r.time_text, fmtDay((r.done_on ?? r.event_date ?? r.added_at) as string | null)].filter(Boolean).join(" · ")}</p>
          {what === "files" && r.mine === true && (
            <RemoveFileButton uploadId={String(r.id)} horseRef={horse.ref} title={String(r.title ?? "this file")} horseName={horse.callName || horse.name} />
          )}
        </li>
      ))}
    </ul>
  );
}

async function PeopleTab({ horse, msg, nameParam }: { horse: HorseRecord; msg?: string; nameParam?: string }) {
  const page = { kind: "animal" as const, ref: horse.ref };
  const [lines, st] = await Promise.all([getLines(page), getPageState(page)]);
  const { base, q } = peopleBase("animal", horse.ref, nameParam || horse.name);
  const short = horse.callName || horse.name;
  return (
    <section aria-labelledby="people" className="grid max-w-[720px] gap-4">
      <h2 id="people" className="sr-only">People</h2>
      <Flash msg={msg} />
      <PeopleLists lines={lines.rows} state={st.state} load={lines.state} what={short} base={base} q={q} isHorse />
    </section>
  );
}

// Journal: dated notes on this horse (care notes), newest first. Owners and editors add them here or in chat.
async function JournalTab({ animalId, canEdit, name }: { animalId: string | null; canEdit: boolean; name: string }) {
  if (!animalId) return <EmptyState className="mt-6" icon="horse" title="No journal for this horse" body="Add the horse to your horses to keep a journal on it." />;
  const [all, tz] = await Promise.all([listCareRecords({ horseId: animalId, limit: 1000 }), getTz()]);
  // Notes are stored per area ("note_<area>"), so read the horse's records and keep the notes.
  const notes = { failed: all.failed, rows: all.rows.filter((r) => r.kind === "note") };
  return (
    <div className="mt-6 grid gap-6">
      {canEdit && <section aria-labelledby="j-add" className="rounded-[16px] border border-line bg-card p-4"><h2 id="j-add" className="mb-3 text-[19px]">Add to {name}&apos;s journal</h2><JournalForm animalId={animalId} today={todayIn(tz)} /></section>}
      <section aria-labelledby="j-list">
        <h2 id="j-list" className="mb-2">Journal</h2>
        {notes.failed ? <p role="alert" className="error-box">The journal didn&apos;t load. Reload the page to try again.</p>
          : notes.rows.length === 0 ? <p className="text-muted">No notes yet.{canEdit ? " Add one above, or tell the chat, for example \"note that he pulled left at the first barrel\"." : ""}</p>
          : (
            <ul className="grid gap-3" data-testid="journal">
              {notes.rows.map((n) => (
                <li key={n.id} className="rounded-[14px] border border-line px-4 py-3">
                  <p className="text-[14.5px] text-muted">{fmtDay(n.date)}{n.area !== "health" ? ` · ${n.area}` : ""}</p>
                  {n.title && <p className="font-semibold">{n.title}</p>}
                  <p className="long-text whitespace-pre-line">{n.details?.findings ?? ""}</p>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
