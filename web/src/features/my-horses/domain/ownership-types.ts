// Shapes of the one ownership table's reads (horsegpt.shares_for).
export type Owner = { kind: "member" | "page" | "group" | "person"; id: string | null; name: string | null; percent: number | null; joint: boolean; managing: boolean; mine: boolean };
export type RealShare = { kind: string; name: string | null; percent: number; joint: boolean; through: boolean };
export type Line = { kind: Owner["kind"]; id?: string | null; name?: string | null; percent?: number | null; joint?: boolean; managing?: boolean };
export type Waiting = { id: string; lines: Line[]; note: string | null; signers: number; signed: number; i_signed: boolean; source: string };
export type Shares = { owners: Owner[]; real: RealShare[]; waiting: Waiting | null };

