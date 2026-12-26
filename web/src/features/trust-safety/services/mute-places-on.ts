import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Can groups and private chats be muted right now? Off leaves out their buttons and what was saved. */
export const mutePlacesOn = cache(() => readLiveFlag("mute_everywhere"));
