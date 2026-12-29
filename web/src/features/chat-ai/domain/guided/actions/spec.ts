// What one action looks like to the flow.
import type { Draft } from "./draft.ts";
import type { Args, Need } from "./types.ts";

export type Spec = {
  key: string;
  /** Plain line the AI picks from, and the words used when asking which one is meant. */
  asks: string;
  words: string[];
  /** Does the folded message ask for this? */
  gate: (low: string) => boolean;
  /** Its words settle it: the other actions are not considered beside it. */
  leads?: boolean;
  /** The message carries a text in the member's own words, which no check may touch. */
  ownWords?: (low: string) => boolean;
  needs?: Need[];
  /** The text field that takes words nothing else used. */
  notes?: { key: string; most: number };
  /** The horse may be left out, so a stray "for X" must be asked about. */
  horseOptional?: boolean;
  /** Several sets of details mean several proposals of this one action. */
  fill: (draft: Draft) => Args | Args[];
};
