import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { eventSources } from "../../data/admin-video";
import { SourceForm } from "./source-form";
import { FOLD, LoadFailed } from "./parts";

export async function SourcesTab() {
  const { rows, failed } = await eventSources();
  if (failed) return <LoadFailed />;
  return (
    <div className="grid gap-3">
      {!rows.length && <EmptyState icon="video" title="No event videos yet" body="Add one below once an event has said yes in writing." />}
      {rows.map((s) => (
        <details key={s.id} className={FOLD}>
          <summary className="min-h-11 cursor-pointer content-center">
            <span className="long-text mr-2 font-semibold">{s.event_name}</span>
            <Badge tone={s.enabled ? "ok" : "neutral"}>{s.enabled ? "On" : "Off"}</Badge>
            <span className="ml-2 text-[14px] text-muted">{s.clips} clips, {s.waiting} claims waiting</span>
          </summary>
          <SourceForm source={s} />
        </details>
      ))}
      <details className={FOLD} open={!rows.length}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Add an event video</summary>
        <SourceForm />
      </details>
    </div>
  );
}
