import type { Live } from "@/lib/social-more";

/** Who does what on a live right now. */
export const isHost = (l: Live) => l.my_part === "host";
export const canTalk = (l: Live) => l.my_part === "host" || (l.my_part === "speaker" && l.my_said === "yes");
/** A question is a comment with a question mark in it. */
export const isQuestion = (text: string) => text.includes("?");
export const LIVE_KIND = { video: "Live video", sound: "Audio room", together: "Watch together" } as const;
