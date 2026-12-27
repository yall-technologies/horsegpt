const FALLBACK = "That didn't save. Check your signal and try again.";
/** A database refusal in plain words. Our functions say "HG_CODE: words"; anything else stays general and is logged by the caller. */
export function plainError(message: string | undefined): string {
  const m = /HG_[A-Z0-9_]+: (.+)$/m.exec(message ?? "");
  if (m?.[1]) return `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)}.`.replace(/\.\.$/, ".");
  if (/Sign in first/.test(message ?? "")) return "Sign in again to do that.";
  if (/row-level security|permission denied/.test(message ?? "")) return "You can look at these books but not change them.";
  return FALLBACK;
}
