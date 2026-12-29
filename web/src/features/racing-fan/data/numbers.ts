import "server-only";
import { liveNumbers, liveText, type NumberSetting, type TextSetting } from "@core/policy/live";

/** Numbers of the game as Admin set them. Null when they can't be read: the part that needs them says so or stays away. */
export async function raceNumbers<K extends NumberSetting>(keys: readonly K[]): Promise<Record<K, number> | null> {
  try { return await liveNumbers(keys); } catch (err) { console.error("race numbers", err instanceof Error ? err.message : err); return null; }
}
export async function raceText(key: TextSetting): Promise<string> {
  try { return await liveText(key); } catch (err) { console.error("race text", err instanceof Error ? err.message : err); return ""; }
}
/** Minutes before post time that picks close. The database decides; this is only for what the screen says. */
export const lockMinutes = async () => (await raceNumbers(["race_lock_minutes"]))?.race_lock_minutes ?? 0;
