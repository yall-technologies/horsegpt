import type { HorseGroup } from "./horse-groups.ts";
import { type VitalDetails, type VitalKey, type VitalRanges, type VitalStatus } from "./vitals.ts";

// ---------------------------------------------------------------- types
export type QHorse = { id: string; name: string; callName?: string | null };
export type QClient = { id: string; name: string };
export type QContext = { horses: QHorse[]; clients?: QClient[]; today: string; tz?: string; /** The usual ranges Admin set. */ ranges?: VitalRanges; groups?: HorseGroup[] };

export type VitalFlag = { key: VitalKey; label: string; value: string; status: Exclude<VitalStatus, "normal" | "none">; words: string };
export type VitalsDraft = { type: "vitals"; horseId: string; horseName: string; date: string; details: VitalDetails; flags: VitalFlag[] };

export type CareDraft = {
  type: "care"; horseIds: string[]; horseNames: string[]; appKind: string; area: string; kindLabel: string; title: string; date: string;
  product: string | null; nextDueOn: string | null; nextSource: "said" | "default" | "none"; centsEach: number | null; centsTotal: number | null;
};
export type FeedLine = { time: "morning" | "noon" | "evening" | "night"; kind: "hay" | "grain" | "supplement" | "other"; product: string; amount: number | null; unit: string | null; soaked: boolean };
export type FeedDraft = { type: "feed"; horseId: string; horseName: string; lines: FeedLine[] };
export type ReminderDraft = {
  type: "reminder"; title: string; date: string; time: string | null; repeat: string | null; repeatWords: string | null;
  horseId: string | null; horseName: string | null; area: string;
  /** Set instead of horseId when the sentence names a group ("the broodmares"). */
  horseIds?: string[]; horseNames?: string[]; groupLabel?: string;
};
export type ExpenseDraft = { type: "expense"; kind: string; kindLabel: string; cents: number; date: string; vendor: string | null; horses: { id: string; name: string; cents: number }[]; notes: string | null };
export type InvoiceDraft = { type: "invoice"; clientId: string; clientName: string; cents: number; description: string; date: string };
export type ShareDraft = { type: "share"; horseId: string; horseName: string; days: 1 | 7 | 30; preset: "vet" | "sale" | "all"; presetWords: string; recipient: string | null };
export type RideKind = "ride" | "lesson" | "trail" | "workout" | "pattern" | "fitness";
export type RideDraft = {
  type: "ride"; kind: RideKind; kindLabel: string; horseId: string | null; horseName: string | null; date: string; minutes: number | null;
  what: string | null; howItWent: number | null; notes: string;
};
export type Draft = VitalsDraft | CareDraft | FeedDraft | ReminderDraft | ExpenseDraft | InvoiceDraft | ShareDraft | RideDraft;

export type Fail = { ok: false; reason: "empty" | "unclear" | "no_horse" | "no_client" | "bad_number"; message: string; examples: string[]; fixHref?: string; fixLabel?: string };
export type QuickResult = { ok: true; draft: Draft; notes: string[] } | Fail;

export const EXAMPLES = [
  "Dobe 99.8, pulse 38, resp 12, 1100 lb",
  "Dobe got Flu/Rhino today, due in 6 months",
  "farrier for Dobe and Lucy yesterday $85",
  "dewormed all horses with ivermectin",
  "Dobe: 6 lb Senior, 2 flakes, SmartPak at night",
  "remind me Friday to call the farrier",
  "every 8 weeks farrier for Dobe",
  "spent $85 on farrier for Dobe",
  "bill Jo $450 for December training",
  "share Dobe's health with Dr. Lee for 7 days",
  "rode Dobe 45 minutes, loping circles",
];
export const fail = (reason: Fail["reason"], message: string, extra: Partial<Fail> = {}): Fail => ({ ok: false, reason, message, examples: EXAMPLES, ...extra });
