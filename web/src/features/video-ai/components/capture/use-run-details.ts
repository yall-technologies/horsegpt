"use client";
import { useState } from "react";
import type { Audience, Pattern, VideoRules } from "../../domain/run-types";

export type RunDetails = { horse: string; date: string; audience: Audience; arena: string; eventName: string; ground: string; tags: string[]; pattern: string; size: string };
export type FormSetup = { horses: { id: string; name: string }[]; today: string; rules: VideoRules; canShare: boolean; patterns: Pattern[] };

const BARREL_TURNS = 3;

export type PatternChoice = { pattern: string; size: string };

/** What the member says about a run, kept while marks are changed or another video is picked. */
export function useRunDetails({ horses, today, rules, canShare, patterns }: FormSetup, initial?: PatternChoice) {
  const [details, setDetails] = useState<RunDetails>(() => {
    const first = patterns.find((p) => p.key === "barrels") ?? patterns[0];
    return {
      horse: horses[0]?.id ?? "", date: today, audience: canShare ? rules.audience : "only_me", arena: "", eventName: "", ground: "", tags: [],
      pattern: first?.key ?? "barrels", size: first?.sizes[0]?.key ?? "standard", ...initial,
    };
  });
  const change = (part: Partial<RunDetails>) => setDetails((d) => ({ ...d, ...part }));
  const chosen = patterns.find((p) => p.key === details.pattern);
  const size = chosen?.sizes.find((s) => s.key === details.size) ?? chosen?.sizes[0];
  // With no list of patterns, barrels are assumed. The barrel steps only fit a pattern with three turns.
  const threeTurns = size ? size.turns.length === BARREL_TURNS : true;
  return { details, change, threeTurns, turns: size?.turns ?? [] };
}
