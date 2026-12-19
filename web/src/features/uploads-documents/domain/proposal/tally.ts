import type { Line, Step } from "../extract-core-shared.ts";

// What the review adds up as the steps are built: the questions, and the create / link / duplicate lines.
export type Tally = { steps: Step[]; creates: Line[]; links: Line[]; duplicates: Line[]; conflicts: string[] };
