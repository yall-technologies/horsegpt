import "server-only";
import { supabaseServer } from "@core/supabase/server";

export function shareError(m: string): string {
  if (m.includes("HG_NO_MEMBER") || m.includes("coach not found")) return "We couldn't find that person. Search for them by name again.";
  if (m.includes("HG_SELF")) return "That's you. Pick your coach instead.";
  if (m.includes("youth_rule")) return "Riders under 18 can share only with people they follow or ride with on a team. Follow your coach first.";
  if (m.includes("HG_COACH_NOT_ALLOWED")) return "You can't share with this member.";
  if (m.includes("HG_SHARE_LIMIT")) return "You've shared a lot today. Try again tomorrow.";
  if (m.includes("HG_NO_VIDEO")) return "Add a video to this ride first.";
  return "It didn't share. Try again.";
}

// The coach is picked by name; the form sends their public handle.
export async function shareTo(sb: Awaited<ReturnType<typeof supabaseServer>>, log: string, form: FormData, note: string) {
  const handle = String(form.get("coach_handle") ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  return sb.rpc("coaching_share_handle", { p_log: log, p_handle: handle, p_note: note || null });
}

export function hasCoach(form: FormData) {
  return Boolean(String(form.get("coach_handle") ?? "").trim());
}
