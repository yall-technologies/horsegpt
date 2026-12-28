import type { ResultCard, WhoComments } from "@/lib/social-card";
import type { PostFile } from "@/lib/social-more";
import type { Extras } from "./extras";

type Named = { id: string; name: string };
/** What the post form starts with: empty for a new post, or everything on the one being changed. */
export type ComposeStart = {
  id: string | null; live: boolean; kind: "post" | "story"; body: string; audience: string; files: { path: string; url: string | null; alt: string; caption: string; video: boolean }[];
  place: string; whoComments: WhoComments; hideCounts: boolean; poll: string[]; pollDays: number; publishAt: string | null; page: string;
  group: Named | null; quote: { id: string; author: string; body: string } | null; horse: string; profile: string; event: string;
  extras: Extras; file: PostFile | null; sound: string | null;
  /** My series or podcast the post goes into once it is saved. */
  set: Named | null;
};
export type ComposeChoices = {
  horses: Named[]; profiles: Named[]; events: Named[]; teams: Named[]; lists: Named[]; pages: Named[];
  schedule: boolean; limits: { length: number; files: number; pollChoices: number; pollDays: number; fileMb: number; marks: number };
  more: { listings: Named[]; people: Named[]; topics: string[]; nameless: boolean; members: boolean; video: boolean; phone: boolean; help: boolean };
};
export type ComposeRun = { token: string; label: string };
export type { ResultCard };

const PAGE_AUDIENCES = ["everyone", "followers", "only_me"];
/** A page has followers but no farm team, friends or lists of its own. */
export function audienceAllowed(value: string, asPage: boolean): boolean {
  return !asPage || PAGE_AUDIENCES.includes(value);
}

const pad = (n: number) => String(n).padStart(2, "0");
/** A moment as a date-time box wants it, in this phone's own time zone. */
export function forTimeBox(at: Date): string {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const DAY_MS = 86_400_000;
/** A poll that isn't up yet keeps its days counted from the start of time; one that is up says when it ends. */
export const waitingPollDays = (endsAt: string | null | undefined): number => Math.max(1, Math.round(Date.parse(endsAt ?? "1970-01-02T00:00:00Z") / DAY_MS));
