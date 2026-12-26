export type NumberState = { ok: boolean; message: string } | null;

export const numberRefused = (code?: string) => (code === "42501" ? "Only this horse's owners and people with Can edit can change its numbers." : "That didn't save. Check your signal and try again.");
