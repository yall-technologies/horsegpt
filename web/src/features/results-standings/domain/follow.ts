// Everything in the results a member can follow, and what an address says about it.
export const FOLLOW_KIND = { horse: "Horse", rider: "Rider", event: "Show", venue: "Arena", producer: "Producer", town: "Town", sire: "Sire", board: "Standings" } as const;
export type FollowKind = keyof typeof FOLLOW_KIND;
export type FollowSrc = "equine" | "barrel" | "prca" | "any";
export type FollowTarget = { kind: FollowKind; src: FollowSrc; ref: string };

const FROM_ONE_SOURCE = new Set<string>(["horse", "rider", "event"]);
const SOURCES = new Set<string>(["equine", "barrel", "prca"]);

/** Horses, riders and shows belong to one source. An arena, producer, town, sire or board goes across them all. */
export function readTarget(kind: string, src: string, ref: string): FollowTarget | null {
  if (!Object.hasOwn(FOLLOW_KIND, kind) || !ref) return null;
  const fits = FROM_ONE_SOURCE.has(kind) ? SOURCES.has(src) : src === "any";
  return fits ? ({ kind, src, ref } as FollowTarget) : null;
}

export function followHref({ kind, src, ref }: FollowTarget): string {
  const at = encodeURIComponent(ref);
  if (kind === "sire") return `/sires/${at}`;
  if (kind === "board") return `/standings?board=${at}`;
  return FROM_ONE_SOURCE.has(kind) ? `/results/${kind}/${src}/${at}` : `/results/events/${kind}/${at}`;
}
