import "server-only";
import { liveNumbers, type NumberSetting } from "@core/policy/live";

/** Numbers the results screens go by, as Admin set them. Null when they can't be read, and the part that needs them says so or stays away. */
export async function resultNumbers<K extends NumberSetting>(keys: readonly K[]): Promise<Record<K, number> | null> {
  try {
    return await liveNumbers(keys);
  } catch (err) {
    console.error("result-numbers", err instanceof Error ? err.message : err);
    return null;
  }
}
