import type { IconName } from "@core/ui";

// Quick answers to a message: a line icon and a plain word, never an emoji.
export const REACTIONS = [
  { kind: "like", label: "Like", icon: "thumbUp" },
  { kind: "love", label: "Love it", icon: "heart" },
  { kind: "yes", label: "Got it", icon: "check" },
  { kind: "win", label: "Good run", icon: "ribbon" },
  { kind: "watching", label: "Watching", icon: "eye" },
  { kind: "no", label: "Not this time", icon: "thumbDown" },
] as const satisfies readonly { kind: string; label: string; icon: IconName }[];
export const reactionOf = (kind: string) => REACTIONS.find((r) => r.kind === kind);
