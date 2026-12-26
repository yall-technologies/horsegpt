import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { getT } from "@core/i18n/server";
import { liveNumbers } from "@core/policy/live";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { addDays, todayIn } from "@/lib/care-dates";
import type { LinkRef } from "../domain/links";
import { VIEWS, type LibraryPaper, type View } from "../domain/library";
import { findPapers, missingPapers, paperKinds, paperRoom } from "../services/library";
import { linksFor } from "../services/links-for";
import { myHorseChoices } from "../services/my-horse-choices";
import { readQueueLater } from "../services/read-queue-later";
import { libraryHref, readQuery, type LibraryParams, type LibraryQuery } from "./library/address";
import { FindForm } from "./library/find-form";
import { MissingList } from "./library/missing-list";
import { PaperList } from "./library/paper-list";
import { RoomLine } from "./library/room-line";

export const uploadsMetadata: Metadata = { title: "Papers" };
const WAITING = ["queued", "reading", "failed"];

/** What each file is tied to: the horse it was filed to first, then any links the member added. */
async function tiesOf(papers: LibraryPaper[]): Promise<(p: LibraryPaper) => LinkRef[]> {
  const links = await linksFor("upload", [...new Set(papers.filter((p) => p.mine).map((p) => p.batch_id ?? p.id))]);
  return (p) => {
    const own = links.get(p.batch_id ?? p.id) ?? [];
    if (!p.animal_id || own.some((l) => l.kind === "horse" && l.id === p.animal_id)) return own;
    return [{ kind: "horse", id: p.animal_id, label: p.animal_name ?? "" }, ...own];
  };
}

async function Library({ q, view }: { q: LibraryQuery; view: Exclude<View, "missing"> }) {
  const [t, tz, { paper_expiring_days: soon }, found] = await Promise.all([getT(), getTz(), liveNumbers(["paper_expiring_days"]), findPapers({ ...q, view })]);
  if (found.state !== "ok") return <ErrorState title={t(found.state === "missing" ? "papers.notOn" : "papers.loadFail")} body={t("papers.loadFailBody")} />;
  if (found.rows.some((p) => p.mine && WAITING.includes(p.status))) await readQueueLater();
  const today = todayIn(tz);
  return <PaperList papers={found.rows} more={found.more} links={await tiesOf(found.rows)} q={q} days={{ today, soonBy: addDays(today, soon) }} t={t} />;
}

async function Missing({ hasHorses }: { hasHorses: boolean }) {
  const [t, missing] = await Promise.all([getT(), missingPapers()]);
  if (missing.state !== "ok") return <ErrorState title={t(missing.state === "missing" ? "papers.notOn" : "papers.loadFail")} body={t("papers.loadFailBody")} />;
  return <MissingList missing={missing} hasHorses={hasHorses} t={t} />;
}

export async function UploadsPage({ searchParams }: { searchParams: Promise<LibraryParams> }) {
  const q = readQuery(await searchParams);
  const [t, horses, kinds, room] = await Promise.all([getT(), myHorseChoices(), paperKinds(), paperRoom()]);
  return (
    <>
      <PageHeader title={t("papers.title")} sub={t("papers.sub")} action={<ButtonLink href="/chat?attach=1" variant="primary" icon="plus" size="sm">{t("papers.addFiles")}</ButtonLink>} />
      <Tabs label={t("papers.title")} current={q.view} items={VIEWS.map((v) => ({ key: v, href: libraryHref({ view: v }), label: t(`papers.view.${v}`) }))} />
      {q.view !== "missing" && <FindForm key={libraryHref(q)} q={q} kinds={kinds} horses={horses} t={t} />}
      {q.view === "missing" ? <Missing hasHorses={horses.length > 0} /> : <Library q={q} view={q.view} />}
      <RoomLine room={room} t={t} />
    </>
  );
}
