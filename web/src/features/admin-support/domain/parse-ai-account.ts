import { couldBeOwn } from "@core/ai/pool/own-computer";

/** Reads the AI account form. Shape only: the server checks the address resolves to a public host, the database
 *  checks every bound again. The key is optional on a change (blank keeps the stored one). */
export type AiAccountInput = { id: string | null; label: string; base_url: string; share: number; enabled: boolean; key: string | null; runs_on: "own" | "cloud" };
const SHARE_MAX = 100;
const KEY_MIN = 8;
const LABEL = { min: 2, max: 60 } as const;

export function parseAiAccount(get: (k: string) => string | null): AiAccountInput | { error: string } {
  const id = (get("id") ?? "").trim() || null;
  const label = (get("label") ?? "").trim();
  const base_url = (get("base_url") ?? "").trim();
  const share = Number((get("share") ?? "").trim());
  const key = (get("key") ?? "").trim() || null;
  if (label.length < LABEL.min || label.length > LABEL.max) return { error: "Name the account in 2 to 60 letters." };
  if (!base_url.startsWith("https://")) return { error: "The address must start with https://" };
  if (!Number.isInteger(share) || share < 1 || share > SHARE_MAX) return { error: "Share of traffic is a whole number from 1 to 100." };
  if (!id && !key) return { error: "A new account needs its key." };
  if (key && key.length < KEY_MIN) return { error: "That key looks too short." };
  const runs_on = get("runs_on") === "own" ? "own" : "cloud";
  if (runs_on === "own" && !couldBeOwn(base_url)) return { error: "That address is a cloud service or isn't a plain address, so it can't be marked as our own computer." };
  return { id, label, base_url, share, enabled: get("enabled") === "true", key, runs_on };
}
