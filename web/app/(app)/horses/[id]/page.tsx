import type { HorseProgram } from "@/components/horses/horse-programs";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { getHorse, getHorseAccess, getHorseFiles, getHorseHealth, getHorsePedigree, getHorseResults, type HorseRecord } from "@/lib/data/horses";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { pedigreeLine } from "@/components/horses/pedigree";
import { ParentName, parentHrefs } from "@/components/horses/parent-link";
import { titleCase } from "@/components/horses/horse-card";
import { AddHorseButton } from "@/components/horses/add-horse-button";
import { HorsePhoto } from "@/components/horses/horse-photo";
import { HorseFilesUpload } from "@/components/horses/horse-files-upload";
import { PaperFacts } from "@features/uploads-documents/server";
import { ReportForm } from "@features/trust-safety";
import { horsePage, isBareId } from "@/lib/horse-ref";
import { FollowHorseButton, JOBS, NO_LIFE, lifeWords, wordFor } from "@features/my-horses";
import { AlertNotice, PublishedResults, followNow, loadAlert, loadLives, loadPlace, loadTitles, keptHorse, PageGuide, publishedFor, countVisit } from "@features/my-horses/server";
import { Badge, ButtonLink, EntityShell, Icon, Tabs } from "@core/ui";
import { PostsAbout } from "@features/social-feed/server";
import { AddRecordSheet } from "@/components/care/add-record-sheet";
import { OpenHealth, PapersBadge, healthLists } from "@features/horse-health/server";

import { InfoTab } from "./_tabs/info";
import { JournalTab, PeopleTab } from "./_tabs/people-journal";
import { PhotosTab } from "./_tabs/photos";
import { RecordsTab } from "./_tabs/records";
import { StoryTab } from "./_tabs/story";
import { Videos } from "./_tabs/videos";

export const metadata: Metadata = { title: "Horse" };

const TABS = [["info", "Info"], ["story", "Story"], ["photos", "Photos and videos"], ["health", "Health"], ["results", "Results"], ["files", "Files"], ["journal", "Journal"], ["people", "People"]] as const;
type Tab = (typeof TABS)[number][0];

export default async function HorsePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; tab?: string; added?: string; msg?: string; show?: string; rows?: string; before?: string }>;
}) {
  const { id: rawId } = await params;
  const { name, tab: rawTab, added, msg, show, rows, before } = await searchParams;
  const ref = decodeURIComponent(rawId).slice(0, 80);
  if (isBareId(ref)) redirect(horsePage(ref));
  const tab: Tab = (TABS.find(([k]) => k === rawTab)?.[0] ?? "info");
  // The horse, who may do what with it, and the member's own copy don't wait for each other. Row security answers each one.
  const sb = await supabaseServer();
  const [col, value] = /^a-[0-9a-f-]{36}$/.test(ref) ? ["id", ref.slice(2)] : ["registry_ref", ref];
  const mineAsk = getMe().then((me) => sb.from("animals").select("id").eq("owner_id", me!.userId).eq(col!, value).limit(1));
  const [{ horse, problem }, access, { data: mineRows }, signedIn] = await Promise.all([
    getHorse(ref, name?.trim() || undefined), getHorseAccess(ref), mineAsk, getMe()]);
  if (!horse) {
    const kept = ref.startsWith("a-") ? await keptHorse(ref.slice(2)) : null;
    if (kept) redirect(`/horses/a-${kept}`);
    notFound();
  }

  const me = signedIn!;
  const isMine = Boolean(mineRows?.length);
  const canEdit = access.canEdit;
  const programAnimal = programAnimalId(horse.source, ref, mineRows);
  const [lives, place, follow, alert, titles, saleStatus, programs, { ped, line, parents }, claimToken, lists] = await Promise.all([
    loadLives(access.animalId ? [access.animalId] : []),
    access.animalId ? loadPlace(access.animalId) : null, access.animalId && !isMine ? followNow(access.animalId, me.userId) : null, access.animalId ? loadAlert(access.animalId) : null, access.animalId ? loadTitles(access.animalId) : [],
    programAnimal ? sb.from("animals").select("sale_status").eq("id", programAnimal).maybeSingle().then((r) => r.data?.sale_status ?? null) : null,
    programAnimal ? horsePrograms(sb, programAnimal) : { rows: [], names: [] },
    familyLine(horse, me.userId),
    isMine && programAnimal ? sb.rpc("stablebook_owner_claim_token", { p_animal: programAnimal }).then((r) => r.data as string | null) : null,
    tab === "health" ? healthLists() : null,
    access.animalId && !canEdit ? countVisit(access.animalId) : null,
  ]);

  const life = lives.get(access.animalId ?? "");
  const lifeLine = life ? lifeWords(life, horse.foaled) : null;
  const base = `/horses/${encodeURIComponent(ref)}?${new URLSearchParams(name ? { name } : {}).toString()}`;
  const tabHref = (k: string) => `${base}${name ? "&" : ""}tab=${k}`;

  return (
    <article className="mx-auto grid max-w-[952px] gap-1">
      {added && <p role="status" className="notice mb-3">Added to your horses.</p>}
      <EntityShell entityType="animal" entityUuid={programAnimal ?? horse.ref} title={horse.callName || horse.name} role="Horse" claimed={isMine} claimToken={claimToken} />
      {msg === "edited" && <p role="status" className="notice mb-3">Saved. Your changes show below.</p>}
      {alert && <AlertNotice alert={alert} name={horse.callName || horse.name}><Link href={`/horses/a-${access.animalId}/poster`} className="inline-flex min-h-12 items-center font-semibold">Open the poster</Link></AlertNotice>}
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
            {Boolean(horse.jobs?.length) && <Fact label="Does" value={horse.jobs!.map((j) => wordFor(JOBS, j)).join(", ")} />}
            {place && <Fact label="Lives at" value={place.href ? null : place.text} empty={place.href && <Link href={place.href} className="font-semibold">{place.text}</Link>} />}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            {horse.source === "registry" && !isMine && (
              <AddHorseButton horse={{ ref, name: horse.name, breed: horse.breed, color: horse.color, sex: horse.sex, foaled: horse.foaled }} />
            )}
            {lifeLine && <Badge>{lifeLine}</Badge>}
            {titles.map((t) => <Badge key={t.id} tone="ok"><Icon name="trophy" size={14} />{t.title}</Badge>)}
            {isMine && <Badge tone="ok"><Icon name="check" size={14} />In your horses</Badge>}
            {access.animalId && <PapersBadge animalId={access.animalId} />}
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
            {follow && access.animalId && <FollowHorseButton animalId={access.animalId} name={horse.callName || horse.name} following={follow.following} />}
            {access.animalId && <ButtonLink href={`/horses/${encodeURIComponent(ref)}/passport`} variant="secondary" icon="file">Passport</ButtonLink>}
            {canEdit && access.animalId && (
              <ButtonLink href={`/horses/${encodeURIComponent(ref)}/safety`} variant="secondary" icon="shield">Safety tag and alerts</ButtonLink>
            )}
            {canEdit && access.animalId && (
              <ButtonLink href={`/horses/${encodeURIComponent(ref)}/history${name ? `?name=${encodeURIComponent(name)}` : ""}`} variant="secondary" icon="clock">Change history</ButtonLink>
            )}
            <ButtonLink href={`/chat?q=${encodeURIComponent(`Tell me about ${horse.name}`)}`} variant="secondary" >
              Ask about this horse
            </ButtonLink>
          </div>
          {canEdit && access.animalId && (
            <PageGuide facts={{ photo: Boolean(access.photoUrl), foaled: Boolean(horse.foaled), sex: Boolean(horse.sex), color: Boolean(horse.color), parents: [horse.sire, horse.dam].filter(Boolean).length, number: Boolean(horse.regNo), about: Boolean(life?.about) }}
              hrefs={{ edit: `/horses/${encodeURIComponent(ref)}/edit`, photos: tabHref("photos"), pedigree: `/horses/${encodeURIComponent(ref)}/pedigree`, files: tabHref("files"), story: tabHref("story") }} />
          )}
          {access.animalId && (
            <details className="rounded-[14px] border border-line bg-card">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">More for this horse</summary>
              <ul className="grid gap-x-5 px-4 pb-3 sm:grid-cols-2">
                {[...(isMine ? [["cards", "Share a card by link"], ["audience", "Followers and visits"], ["same", "Same horse added twice"]] : []), ["record", "Full record to print or download"], ["pedigree", "Full pedigree and family"], ["dna", "DNA, records and deadlines"]].map(([k, words]) => (
                  <li key={k}><Link href={`/horses/${encodeURIComponent(ref)}/${k}${name ? `?name=${encodeURIComponent(name)}` : ""}`} className="inline-flex min-h-12 items-center">{words}</Link></li>))}
              </ul>
            </details>
          )}
        </div>
      </header>

      {problem && (
        <p role="alert" className="error-box mt-4">Some horse details didn&rsquo;t load: {problem} Reload the page in a minute.</p>
      )}

      <Tabs label="Horse sections" current={tab} items={TABS.map(([k, l]) => ({ key: k, label: l, href: tabHref(k) }))} />

      {tab === "info" && <InfoTab horse={horse} ped={ped} programs={{ animal: programAnimal, ...programs, canAdd: isMine }} animalId={access.animalId} canEdit={canEdit} me={me.userId} />}
      {tab === "story" && <StoryTab animalId={access.animalId} horse={horse} life={life ?? NO_LIFE} canEdit={canEdit} show={show} rows={rows} href={tabHref("story")} />}
      {tab === "photos" && <PhotosTab animalId={access.animalId} name={horse.callName || horse.name} savedOnHorse={access.photoPath} canEdit={canEdit} isMine={isMine} me={me.userId} />}
      {tab === "photos" && access.animalId && <Videos animalId={access.animalId} name={horse.callName || horse.name} canEdit={canEdit} rows={rows} href={tabHref("photos")} />}
      {tab === "health" && (
        <>
          {canEdit && access.animalId && lists && (
            // 2.105: health records could only be read here, not added. Same form as the care pages.
            <div className="mb-3">
              <AddRecordSheet label="Add a health record" buttonClassName="max-md:w-full" title={`Add a health record for ${horse.callName || horse.name}`} variant="primary"
                form={{ horses: [{ id: access.animalId, name: horse.callName || horse.name }], kinds: lists.kinds.filter((k) => k.tab && k.tab !== "feed" && k.tab !== "files"),
                  area: "health", defaultHorse: access.animalId, defaultKind: "vet_visit", spots: lists.bodySpots, ranges: lists.vitals, today: todayIn(await getTz()) }} />
            </div>
          )}
          {!canEdit && access.animalId && <OpenHealth animalId={access.animalId} name={horse.callName || horse.name} />}
          <RecordsTab what="health" horse={horse} isMine={canEdit} load={getHorseHealth(ref)} />
        </>
      )}
      {tab === "results" && (
        <div className="grid gap-6">
          <RecordsTab what="results" horse={horse} isMine={canEdit} load={getHorseResults(ref)} />
          <PublishedResults found={await publishedFor(horse.name, isMine)} mine={isMine} />
        </div>
      )}
      {tab === "files" && (
        <div className="grid gap-5">
          {canEdit && access.animalId && <HorseFilesUpload animalId={access.animalId} horseName={horse.callName || horse.name} />}
          <RecordsTab what="files" horse={horse} isMine={canEdit} load={getHorseFiles(ref)} />
          {canEdit && access.animalId && <PaperFacts horseId={access.animalId} canPick={isMine} />}
        </div>
      )}
      {tab === "journal" && <JournalTab animalId={access.animalId} canEdit={canEdit} name={horse.callName || horse.name} />}
      {tab === "people" && <PeopleTab horse={horse} msg={msg} nameParam={name} />}

      {tab === "info" && programAnimal && <div className="mt-6"><PostsAbout id={programAnimal} name={horse.callName || horse.name} base={base} q={{ before }} write={isMine ? "horse" : undefined} /></div>}
      {horse.source === "member" && !isMine && (
        <div className="mt-8 max-w-md"><ReportForm kind="animal" id={ref.slice(2)} what={horse.name} /></div>
      )}
    </article>
  );
}

function programAnimalId(source: string, ref: string, mineRows: { id: string }[] | null) {
  return source === "member" ? ref.slice(2) : (mineRows?.[0]?.id ?? null);
}

// 1.32: incentive programs this horse is in (program_enrollments), shown on the horse itself.
async function horsePrograms(sb: Awaited<ReturnType<typeof supabaseServer>>, animal: string): Promise<{ rows: HorseProgram[]; names: string[] }> {
  const [{ data: enr }, { data: progs }] = await Promise.all([
    sb.from("program_enrollments").select("id,program_name,year,paid_status,programs(name)").eq("animal_id", animal).order("year", { ascending: false }).limit(50),
    sb.from("programs").select("name").order("name").limit(200),
  ]);
  type E = { id: string; program_name: string | null; year: number | null; paid_status: string; programs: { name: string } | { name: string }[] | null };
  const rows = ((enr ?? []) as E[]).map((e) => { const p = Array.isArray(e.programs) ? e.programs[0] : e.programs;
    return { id: e.id, name: p?.name ?? e.program_name ?? "Program", year: e.year, paid: e.paid_status }; });
  return { rows, names: Array.from(new Set([...((progs ?? []) as { name: string }[]).map((p) => p.name), ...rows.map((r) => r.name)])) };
}

// The family tree, then links to the parents named in it.
async function familyLine(horse: HorseRecord, me: string) {
  const ped = await getHorsePedigree(horse);
  const line = pedigreeLine(ped.byPath);
  return { ped, line, parents: line ? await parentHrefs([line.sire, line.dam, line.damSire], me) : new Map<string, string>() };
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
