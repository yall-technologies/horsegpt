import "server-only";
import { liveText } from "@core/policy/live";
import type { FallbackModels } from "./platform-default";

/** The models the backup account answers with, as Admin set them. */
export async function fallbackModels(): Promise<FallbackModels> {
  const [fast, tools, deep, vision] = await Promise.all([liveText("fallback_model_fast"), liveText("fallback_model_tools"), liveText("fallback_model_deep"), liveText("fallback_model_vision")]);
  return { fast, tools, deep, vision };
}
