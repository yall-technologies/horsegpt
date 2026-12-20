// Only same-site paths are allowed after a sign-in or email link (blocks "//evil.com" and "/\\evil.com" tricks).
const BARE_10 = 10;
export function safeNext(v: unknown, fallback = "/chat"): string {
  const s = typeof v === "string" ? v : "";
  if (!s.startsWith("/") || s.includes("\\") || /[\u0000-\u001f]/.test(s)) return fallback;
  try {
    const u = new URL(s, "http://horsegpt.local");
    return u.origin === "http://horsegpt.local" ? u.pathname + u.search + u.hash : fallback;
  } catch {
    return fallback;
  }
}

// A new password must be 10+ characters and not only spaces.
export function passwordProblem(pw: string, again: string): string | null {
  if (pw.trim().length < BARE_10) return "Use at least 10 characters.";
  if (pw.length > 200) return "Use 200 characters or fewer.";
  if (pw !== again) return "The two passwords don't match.";
  return null;
}
