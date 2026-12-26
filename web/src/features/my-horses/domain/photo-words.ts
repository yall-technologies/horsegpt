export type PhotoDone = { ok: true } | { ok: false; error: string };

export const NOT_YOURS: PhotoDone = { ok: false, error: "Only this horse's owners and people with Can edit can change its photos." };
export const FAILED: PhotoDone = { ok: false, error: "That didn't save. Check your signal and try again." };
