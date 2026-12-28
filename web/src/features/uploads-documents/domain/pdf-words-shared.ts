import "server-only";

/** Told to the AI with the words of a form that has ticked boxes. */
export const TICKED_NOTE = "Some boxes on this form are ticked, but its text can't show which ones. Leave out any answer that hangs on a tick; don't guess it.";

export const letters = (t: string) => t.replace(/\s+/g, "").length;
