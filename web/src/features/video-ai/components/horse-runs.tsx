import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { runPictures } from "../data/run-pictures";
import { listRuns } from "../data/runs";
import { RunList } from "./run-list";

const SHOWN = 6;

/** A horse's filmed runs that the signed-in member may open, newest first. For the horse's own page. */
export async function HorseRuns({ animalId, mine }: { animalId: string; mine: boolean }) {
  const found = await listRuns("horse", { animal: animalId }, SHOWN + 1);
  if (!found.failed && !found.rows.length && !mine) return null;
  const runs = found.rows.slice(0, SHOWN);
  const pictures = await runPictures(runs);
  return (
    <section aria-labelledby="horse-runs" className="mt-6 grid gap-3">
      <h2 id="horse-runs" className="text-[19px]">Runs on video</h2>
      {found.failed ? <ErrorState title="The runs didn't load" body="Reload the page to try again." />
        : runs.length ? <RunList runs={runs} pictures={pictures} />
          : <p className="text-muted">No filmed runs yet.</p>}
      {mine && (
        <p className="flex flex-wrap gap-x-5">
          <Link href="/video/run-clock" className="inline-flex min-h-11 items-center">Time a run from video</Link>
          {found.rows.length > SHOWN && <Link href={`/video/library?horse=${animalId}`} className="inline-flex min-h-11 items-center">All your runs on this horse</Link>}
        </p>
      )}
    </section>
  );
}
