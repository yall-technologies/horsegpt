import "server-only";
import { switchOn } from "./switch-on";

// Whether HorseGPT chat may offer "Send a message" (feature_switches.messages_ai_tool_on).
export const aiToolOn = () => switchOn("messages_ai_tool_on");
