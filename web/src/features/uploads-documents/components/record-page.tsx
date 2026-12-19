import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getHorseRecord } from "../services/get-horse-record";
import { isHorse } from "../services/is-horse";
import { signedLinks } from "../services/signed-links";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Tabs } from "@core/ui/tabs";
import { HorseRecordView, RecordHeader, SavedSummary } from "./records";

export const recordMetadata: Metadata = { title: "Horse record" };

const TABS = [
  { key: "overview", label: "Overview" }, { key: "pedigree", label: "Pedigree" }, { key: "results", label: "Results" },
  { key: "media", label: "Media" }, { key: "notes", label: "Notes" },
];

// A horse page made from the member's uploads, shown on its own. The horse page mounts the same sections.
export async function RecordPage({ params, searchParams }: { params: Promise<{ horseId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { horseId } = await params;
  const { tab: t } = await searchParams;
  const tab = TABS.some((x) => x.key === t) ? t! : "overview";
  const r = await getHorseRecord(horseId);
  if (!r.ok) return <div className="mt-4"><ErrorState title={r.missing ? "Horse records aren't switched on yet" : "This horse page didn't load"} body={r.error} /></div>;
  // Horses saved from uploads are horsegpt.animals rows: they open on the horse page.
  if (!r.data && (await isHorse(horseId))) redirect(`/horses/a-${horseId}`);
  if (!r.data) return <EmptyState className="mt-4" icon="horse" title="No horse page here" body="It may have been removed, or the link is wrong. Add papers in chat and I'll make the page." action={{ label: "Add papers in chat", href: "/chat?attach=1" }} />;
  const rec = r.data.data;
  const links = await signedLinks(rec.media.map((m) => m.path).filter((p): p is string => Boolean(p)));
  const photo = rec.media.find((m) => m.kind === "photo" && m.path && links[m.path]);
  return (
    <div className="mx-auto grid max-w-[1000px] grid-cols-1 gap-5 pt-2 md:gap-6">
      <RecordHeader record={rec} photoUrl={photo?.path ? links[photo.path] : null} />
      {rec.summary && <SavedSummary summary={rec.summary} />}
      <div>
        <Tabs label={`${rec.name} sections`} current={tab}
          items={TABS.map((x) => ({ ...x, href: x.key === "overview" ? `/records/${horseId}` : `/records/${horseId}?tab=${x.key}` }))} />
        <HorseRecordView record={rec} recordId={horseId} tab={tab} links={links} />
      </div>
    </div>
  );
}
