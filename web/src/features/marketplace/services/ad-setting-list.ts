import "server-only";
import { liveText, type TextSetting } from "@core/policy/live";

/** A list Admin keeps as one setting, separated by semicolons. Empty when it can't be read. */
export async function adSettingList(key: TextSetting): Promise<string[]> {
  try {
    return (await liveText(key)).split(";").map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}
