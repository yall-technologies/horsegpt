import { EmptyState } from "@core/ui/empty-state";
import { eventSources } from "../../data/admin-video";
import { ClipsCutForm } from "./clips-cut-form";
import { CARD, LoadFailed } from "./parts";

export async function ClipsTab() {
  const { rows, failed } = await eventSources();
  if (failed) return <LoadFailed />;
  if (!rows.length) return <EmptyState icon="video" title="No event videos yet" body="Add the event's video first, then paste its draw order here." action={{ label: "Add an event video", href: "/admin/video?tab=events" }} />;
  return <div className={CARD}><ClipsCutForm sources={rows.map((s) => ({ id: s.id, name: s.event_name }))} /></div>;
}
