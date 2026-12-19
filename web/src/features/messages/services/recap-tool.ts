import "server-only";
import { call } from "./call";

// Say yes or no to a recap, or add my own words while the call is live (horsegpt.call_recap_consent, call_recap_add).
export function recapTool(tool: "yes" | "no" | "line", callId: string, text = "") {
  if (tool === "line") return call<null>("call_recap_add", { p_call: callId, p_text: text });
  return call<null>("call_recap_consent", { p_call: callId, p_yes: tool === "yes" });
}
