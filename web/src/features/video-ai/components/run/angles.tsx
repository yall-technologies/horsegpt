import Link from "next/link";
import { ButtonLink } from "@core/ui/button";

/** Other films of the same run, and for the rider a way to add one. */
export function Angles({ logId, angles, mine, canAdd }: { logId: string; angles: string[]; mine: boolean; canAdd: boolean }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">Other films of this run</h3>
      {angles.length ? (
        <ul className="flex flex-wrap gap-x-4">
          {angles.map((a, i) => <li key={a}><Link href={`/video/${a}`} className="inline-flex min-h-11 items-center">Other film {i + 1}</Link></li>)}
        </ul>
      ) : (
        <p className="text-muted">{mine ? "No other film yet. If someone filmed from another spot, add it here." : "No other film of this run."}</p>
      )}
      {mine && canAdd && <div><ButtonLink href={`/video/run-clock?angle_of=${logId}`} icon="video">Add another film of this run</ButtonLink></div>}
    </div>
  );
}
