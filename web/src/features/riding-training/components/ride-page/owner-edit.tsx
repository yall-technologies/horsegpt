import { Card } from "@core/ui/card";
import type { LinkRef } from "@features/uploads-documents";
import { todayIn } from "@/lib/care-dates";
import { loadLogOptions } from "../../data/log-options";
import type { TrainingLogFull } from "../../data/rides";
import { LogForm } from "../ride/log-form";
import { DeleteCard } from "./delete-card";

export async function OwnerEdit({ log, horses, tz, links }: { log: TrainingLogFull; horses: { id: string; name: string }[]; tz: string; links: LinkRef[] }) {
  const options = await loadLogOptions();
  // The form doesn't need the route, so it isn't sent to the browser with it.
  const { route, ...initial } = log;
  return (
    <>
      <Card>
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Change this session</summary>
          <div className="mt-3"><LogForm {...options} horses={horses} today={todayIn(tz)} initial={initial} links={links} /></div>
        </details>
      </Card>
      <DeleteCard logId={log.id} what={`Deleting removes the session${route ? " and its route" : ""} for good.`} />
    </>
  );
}
