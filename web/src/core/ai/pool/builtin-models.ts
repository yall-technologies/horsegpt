import "server-only";
import { liveText } from "@core/policy/live";
import type { BuiltinNames } from "./platform-default";

/** The model names Admin set for the built-in cloud accounts (settings ai_builtin_model_*). */
export async function builtinModels(): Promise<BuiltinNames> {
  const [fast, tools, deep, vision] = await Promise.all([
    liveText("ai_builtin_model_fast"), liveText("ai_builtin_model_tools"), liveText("ai_builtin_model_deep"), liveText("ai_builtin_model_vision"),
  ]);
  return { fast, tools, deep, vision };
}
