// Small form helpers shared by the settings and calendar-link actions.
export const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export const str = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
