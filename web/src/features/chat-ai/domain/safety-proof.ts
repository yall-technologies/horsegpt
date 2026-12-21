import { horseHref, matchHotPath, NAVIGATE } from "./hot-paths.ts";
import { applySafeWrite, decideTier, undoSafeWrite } from "./tool-tiers.ts";
import { toolIsLive, type ToolManifestRow } from "./tool-loader.ts";
import { TIER_HIGH_RISK, TIER_SAFE_WRITE } from "./lane5-limits.ts";

export function proofNavigateHorse(horseId: string) {
  const hit = matchHotPath("open this horse status", horseId);
  return hit?.result.type === NAVIGATE && hit.result.href === horseHref(horseId);
}

export function proofTier1Undo() {
  const before = { note: "old" };
  const after = { note: "new" };
  const log = applySafeWrite("log_care_or_feed", before, after);
  const undone = undoSafeWrite(log);
  return log.status === "done" && undone.log.status === "undone" && undone.state.note === "old";
}

export function proofTier2Blocks(confirmed: boolean) {
  return decideTier(TIER_HIGH_RISK, true, confirmed);
}

export function proofKillSwitch(registry: ToolManifestRow[], key: string) {
  return toolIsLive(registry, key);
}

export function proofSafeWriteTier() {
  return decideTier(TIER_SAFE_WRITE, true, false);
}
