import { ErrorState } from "@core/ui";
import { REASON_LABEL } from "../config/report-reasons";
import { myHiddenItems, type HiddenItem } from "../services/my-hidden-items";
import { AppealForm } from "@/components/social/appeal-form";

const KIND: Record<string, string> = { profile: "Your page", listing: "Your ad", animal: "Your horse", member: "Your pages, horses and posts", post: "Your post", comment: "Your comment", message: "Your message",
  group: "Your group", group_post: "Your group post", group_message: "Your group message", meet_profile: "Your Meet card", barn_announcement: "Your barn announcement" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const STATUS: Record<HiddenItem["status"], (r: HiddenItem) => string> = {
  hidden: () => "Hidden from other members",
  asked: (r) => `You asked for a second look. We answer by ${day(r.due_at!)}`,
  restored: (r) => r.target_kind === "listing" ? "Cleared. You can put the ad up again" : "Back up. Members can see it again",
  kept: () => "Checked again and kept hidden",
};

/** What staff hid of yours, why, and one chance to ask for a second look. Shows nothing when nothing was hidden. */
export async function HiddenItems() {
  const items = await myHiddenItems();
  if (items.state === "missing" || (items.state === "ok" && items.rows.length === 0)) return null;
  return (
    <section aria-labelledby="hidden" className="mb-8 grid gap-3">
      <h2 id="hidden">Things we hid</h2>
      {items.state === "error" ? <ErrorState title="This list didn't load" body="Reload the page to try again." /> : (
        <ul className="grid gap-2">
          {items.rows.map((r) => (
            <li key={r.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold">{KIND[r.target_kind] ?? "Something of yours"}</p>
              <p className="text-[15px] text-muted">{r.reason && <>Why: {REASON_LABEL[r.reason] ?? r.reason} · </>}Hidden <span className="tabular-nums">{day(r.hidden_at)}</span></p>
              <p role="status">{STATUS[r.status](r)}.</p>
              {r.ask_note && <p className="whitespace-pre-wrap text-[15px] long-text">You wrote: {r.ask_note}</p>}
              {r.status === "hidden" && <AppealForm kind={r.target_kind} id={r.target_id} reason={r.reason ?? "other"} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
