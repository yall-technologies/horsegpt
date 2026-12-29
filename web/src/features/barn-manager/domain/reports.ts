import type { Need } from "./screens.ts";

export type ReportKey = "chores" | "care" | "stock" | "repairs" | "fields" | "horses" | "codes";
/** Every report this barn can read or download, and who may. */
export const REPORTS: readonly { key: ReportKey; label: string; about: string; need: Need; dated: boolean }[] = [
  { key: "chores", label: "Chores", about: "Who did which chore, and when.", need: "team", dated: true },
  { key: "care", label: "Horse care", about: "Rides, stalls and other jobs ticked for each horse.", need: "team", dated: true },
  { key: "stock", label: "Stock", about: "What came in, what was used and what is left.", need: "team", dated: true },
  { key: "repairs", label: "Repairs", about: "What broke, who fixed it and what it cost.", need: "team", dated: true },
  { key: "fields", label: "Field work", about: "Water turns, cuttings and bales.", need: "team", dated: true },
  { key: "horses", label: "Where the horses are", about: "Every horse and its place today.", need: "team", dated: false },
  { key: "codes", label: "Gate codes", about: "Who looked at which code.", need: "manage", dated: true },
];
