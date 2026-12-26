import type { Pt } from "../../domain/ride-core";
import { HEX_RADIX } from "@core/config/units";

const NIBBLE = 15;
const UUID_DIVISOR = 4;

export type Status = "idle" | "tracking" | "paused" | "finished";
export type Saved = {
  v: 1; clientRef: string; status: Status; startedAt: number; activeMs: number; resumedAt: number | null;
  pts: Pt[]; breaks: number[]; accSum: number; accN: number;
};
const KEY = "hg-ride-track-v1";


export const load = (): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s && s.v === 1 && Array.isArray(s.pts) ? s : null;
  } catch { return null; }
};
export const store = (s: Saved | null) => {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage full: keep going in memory */ }
};
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ ((crypto.getRandomValues(new Uint8Array(1))[0] ?? 0) & (NIBBLE >> (Number(c) / UUID_DIVISOR)))).toString(HEX_RADIX)));

