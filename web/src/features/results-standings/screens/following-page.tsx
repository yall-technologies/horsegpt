import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { alertLeads, myFollows } from "../data/statbook-read";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day } from "../components/format";

export const followingMetadata: Metadata = { title: "Following" };
const BACK = "/results/following";
// A pin goes to the end of the member's order; the database squeezes the order back to 1..n.
const PIN_LAST = 999;

// R19 (W30, W31): horses, riders, events and boards a member follows, which alerts each one sends (kinds are an
// Admin list), and the alerts already sent. Follows are Public by default like the rest of a member's page.
export async function FollowingPage() {
  const rules = await resultsRules();
  const kinds = rules.list("alert_kinds");
  const pinnable = (f: { target_kind: string }) => rules.on("results_pins") && (f.target_kind === "board" || f.target_kind === "association");
  const leads = await alertLeads();
  const { follows, alerts } = await myFollows(rules.setting("results_history_shown") ?? 0);
  return (
    <Frame title="Following" tab="following" off={!rules.on("results_follows")} sub="Get word the minute results post for the horses, riders and events you follow.">
      {rules.on("results_brief") ? <p><a href="/results/brief" className="inline-flex min-h-12 items-center font-semibold underline">Today&apos;s brief</a></p> : null}
      <Block title="You follow" n={follows.rows.length}>
        {!follows.rows.length ? <EmptyState icon="bell" title="Nothing followed yet" body="Tap Follow on any horse, rider, event or standings board." /> : (
          <ul className="divide-y divide-line">{follows.rows.map((f) => (
            <Line key={f.id}>
              <div className="min-w-0 flex-1"><p className="font-semibold">{f.target_label ?? f.target_ref}</p>
                <p className="text-[14.5px] text-muted">{f.target_kind} · {f.alert_kinds.map((k) => kinds.find((x) => x.item_key === k)?.label ?? k).join(", ") || "no alerts"}</p></div>
              {f.alert_kinds.includes("class_approaching") && leads.length ? (
                <Act act="lead_set" back={BACK} values={{ kind: f.target_kind, ref: f.target_ref }} submit="Save">
                  <label className="field">Class coming up<select name="minutes" defaultValue={String(f.lead_minutes ?? leads[0])} className="input">
                    {leads.map((m) => <option key={m} value={m}>{m} minutes before</option>)}</select></label>
                </Act>
              ) : null}
              {pinnable(f) ? <Act act="pin_set" back={BACK} values={{ kind: f.target_kind, ref: f.target_ref, order: f.pin_order ? "" : String(PIN_LAST) }} submit={f.pin_order ? "Unpin" : "Pin to Results home"} /> : null}
              <Act act="unfollow" back={BACK} values={{ kind: f.target_kind, ref: f.target_ref }} submit="Unfollow" />
            </Line>
          ))}</ul>
        )}
      </Block>
      <Block title="Follow something new">
        <Act act="follow" back={BACK} submit="Follow" variant="primary">
          <div className="grid gap-2 md:grid-cols-3">
            <label className="field">What<select name="kind" className="input">{["horse", "rider", "event", "board", "association"].map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="field">Name<input name="label" required className="input" /></label>
            <label className="field">Link or id<input name="ref" required className="input" /></label>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" name="hold" />Hold results until I&apos;ve watched (no spoilers)</label>
          <fieldset className="flex flex-wrap gap-3"><legend className="label">Alerts</legend>
            {kinds.map((k) => <label key={k.item_key} className="flex items-center gap-2"><input type="checkbox" name="alerts" value={k.item_key} defaultChecked />{k.label}</label>)}
          </fieldset>
        </Act>
      </Block>
      <Block title="Alerts sent" n={alerts.rows.length}>
        <ul className="divide-y divide-line">{alerts.rows.map((a) => <Line key={a.id}><span className="flex-1">{a.kind}: {a.target_ref}</span><span className="text-muted">{day(a.sent_at)}{a.opened_at ? " · opened" : ""}</span></Line>)}</ul>
      </Block>
    </Frame>
  );
}
