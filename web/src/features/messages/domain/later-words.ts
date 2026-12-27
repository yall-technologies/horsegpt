import type { LaterState } from "./types";

// What the screens may promise about a message or reminder set for later. Pure, unit-tested in tests/unit/messages-later.test.mjs.
type Kind = "send" | "remind";
const HOW: Record<Kind, Record<LaterState, string>> = {
  send: {
    timed: "It sends by itself within a few minutes of that time.",
    waits: "Timed sending isn't running right now. Your message goes out the next time anyone opens Messages after that time. If that takes too long, it isn't sent and you get a note.",
    off: "Sending later is switched off right now, so this waits until it's back on.",
  },
  remind: {
    timed: "You'll get a note within a few minutes of that time.",
    waits: "Timed reminders aren't running right now. Yours comes the next time anyone opens Messages after that time.",
    off: "Reminders are switched off right now, so this waits until they're back on.",
  },
};
export const laterHow = (kind: Kind, state: LaterState): string => HOW[kind][state];

/** The database's answer, or the smaller promise when there is none. */
export const laterStateOf = (answer: unknown): LaterState => (answer === "timed" || answer === "off" ? answer : "waits");

/** The line on top of the Send later list, or null when everything there goes out on time. */
export const laterNotice = (state: LaterState): string | null =>
  state === "timed" ? null
    : state === "off" ? "Sending later is switched off right now. Nothing here goes out until it's back on."
      : "Timed sending isn't running right now. What's here goes out the next time anyone opens Messages after its time.";

/** What the empty Send later list says to do next. With the switch off the chat has no such button, so it can't say to tap it. */
export const laterEmpty = (state: LaterState): string =>
  state === "off" ? "Sending later and reminders about messages are switched off right now. You can't set one until they're back on."
    : "In a chat, tap the plus sign, then Send a message later.";
