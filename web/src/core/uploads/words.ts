import { UploadError } from "./pieces";

const PERCENT = 100;
const pct = (part: number) => `${Math.floor(part * PERCENT)}%`;

/** What the member reads while a file is on its way. */
export const progressWords = (what: string, part: number, waiting: boolean) =>
  waiting ? `Waiting for signal. ${pct(part)} of ${what} is saved, and it carries on by itself.` : `Uploading ${what}… ${pct(part)}`;

/** What went wrong, and what is left to do. `off` is said when storage isn't switched on. */
export function uploadProblem(e: unknown, what: string, off: string): string {
  switch (e instanceof UploadError ? e.trouble : null) {
    case "stopped": return `The signal is still out. ${pct((e as UploadError).part)} of ${what} is saved: try again and it carries on from there.`;
    case "too-big": return `That's too big to send. Trim it and try again.`;
    case "no-storage": return off;
    case "signed-out": return "Sign in again, then try once more.";
    case "cancelled": return "Stopped.";
    default: return `We couldn't upload ${what}. Check your signal and try again.`;
  }
}
