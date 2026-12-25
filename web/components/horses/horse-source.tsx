import { REGISTRY_SOURCE } from "@/lib/registry";
import type { HorseRecord } from "@/lib/data/horses";
import { fmtDay } from "@/lib/care-dates";
import { siteName } from "@core/records/site-name";

const TAG = { registry: "Registry data", member: "Added by a member", web: "Public record" } as const;

export const horseSourceTag = (horse: HorseRecord) => TAG[horse.source];

// Where this horse's details came from, in one line. A horse read on the web links to that page.
export function HorseSource({ horse }: { horse: HorseRecord }) {
  if (horse.source === "registry") return <>{REGISTRY_SOURCE}, record {horse.ref}</>;
  if (horse.source === "member" || !horse.sourceUrl) return <>{horse.sourceUrl ? "the horse\u2019s owner" : "the member who added this horse"}</>;
  return (
    <>
      public record, read on{" "}
      <a href={horse.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{siteName(horse.sourceUrl)}</a>
      {horse.readOn && ` on ${fmtDay(horse.readOn.slice(0, 10))}`}. No owner has checked it yet
    </>
  );
}
