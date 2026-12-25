// How an invite's status reads on screen. Pure.
type Tone = "neutral" | "ok" | "warn" | "danger";
const STATUS: Record<string, { label: string; tone: Tone }> = {
  ok: { label: "Waiting", tone: "warn" }, used: { label: "Joined", tone: "ok" }, expired: { label: "Expired", tone: "neutral" },
  revoked: { label: "Turned off", tone: "neutral" }, replaced: { label: "Newer link made", tone: "neutral" },
};
const UNKNOWN = { label: "UNKNOWN", tone: "neutral" as Tone };

export const inviteStatus = (status: string): { label: string; tone: Tone } => STATUS[status] ?? UNKNOWN;

export const shortDate = (s: string | null): string | null =>
  s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
