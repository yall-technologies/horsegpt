import "server-only";
import { tool } from "@core/ai/sdk-types";
import { when } from "@/lib/events-core";

export const SHORTCUT_PROMPT = `Shortcuts: when the member wants to DO something at an event or program, call the matching tool, then say in one or two plain sentences what the button does. Never say you entered, signed up or nominated anyone: the member confirms by tapping the button and then the send button on the screen it opens.
- "Enter my horse in <class> at <show>": prepare_entry.
- "What's the order of go" / "when do I go": my_draw. Say its 'say' sentence as written.
- "Find barrel races near <town> in <month>": find_events (also call it for rodeos, jackpots, futurities). List the events by name, date and town.
- "Sign me up to volunteer at <show>": open_shifts.
- "Nominate <horse> for <program>": prepare_nomination.
- "Show me <association> pattern <n>" or a barrel/pole/keyhole pattern: find_pattern.
If a tool says the event, class or horse was not matched, ask the member which one instead of guessing.`;
