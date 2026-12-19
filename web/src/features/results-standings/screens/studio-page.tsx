import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { studio, studioPanels } from "../data/studio-read";
import { BoardsPanel, ChecksPanel, GamesPanel } from "../components/studio-panels";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day } from "../components/format";
import { HealthCard } from "../components/health-card";
import { FreshBadge } from "../components/fresh-badge";
import { healthCard } from "../data/telemetry";

export const studioMetadata: Metadata = { title: "Results studio" };
const BACK = "/results/studio";
const WHO = ["public", "members", "team", "owner"];
const Reason = () => <label className="field">Reason (logged)<input name="reason" required minLength={5} className="input" /></label>;

// Admin Studio for StatBook (W23, W24, W51): every number, switch, list, source and visibility default lives here,
// edited with a reason and logged. Queues: flagged runs, record claims, corrections.
export async function StudioPage() {
  const me = await getMe();
  if (!me?.isAdmin) return <ErrorState title="Admins only" body="Results studio is for HorseGPT admins." />;
  const rules = await resultsRules();
  const shown = rules.setting("results_history_shown") ?? 0;
  const [s, health, panels] = await Promise.all([studio(shown), healthCard(), studioPanels(shown)]);
  return (
    <Frame title="Results studio" tab="studio" sub="Every results rule, switch and list. Each change needs a reason and is logged.">
      <div id="health"><Block title="Health">
        <HealthCard ok={health.ok} rows={health.rows} days={rules.setting("results_health_days") ?? 0} />
      </Block></div>
      <Block title="Flagged runs" n={s.runs.rows.length}>
        <ul className="divide-y divide-line">{s.runs.rows.map((r) => (
          <Line key={r.id}><span className="flex-1">{day(r.run_on)} · {r.rider_name} · {r.event_name} · {r.time_text}</span>
            <Act act="run_decide" back={BACK} values={{ run: r.id }} submit="Decide">
              <label className="field">Decision<select name="decision" className="input"><option value="verified">Approve</option><option value="rejected">Reject</option></select></label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <Block title="Record claims" n={s.claims.rows.length}>
        <ul className="divide-y divide-line">{s.claims.rows.map((c) => (
          <Line key={c.id}><span className="flex-1">{c.rider_name} · {c.source} {c.ref}</span>
            <Act act="claim_decide" back={BACK} values={{ claim: c.id }} submit="Decide">
              <label className="field">Decision<select name="status" className="input"><option value="approved">Approve</option><option value="rejected">Reject</option></select></label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <Block title="Corrections" n={s.fixes.rows.length}>
        <ul className="divide-y divide-line">{s.fixes.rows.map((c) => (
          <Line key={c.id}><span className="flex-1">{c.association}: {c.what}</span>
            <Act act="correction_set" back={BACK} values={{ id: c.id }} submit="Update">
              <label className="field">Status<select name="status" className="input">{["sent", "fixed", "declined"].map((x) => <option key={x}>{x}</option>)}</select></label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <Block title="Who sees what, by default" n={s.defaults.rows.length}>
        <ul className="divide-y divide-line">{s.defaults.rows.map((d) => (
          <Line key={d.key}><span className="flex-1">{d.label}: <strong>{d.default_audience}</strong></span>
            <Act act="default_set" back={BACK} values={{ key: d.key }} submit="Save">
              <label className="field">Default<select name="audience" defaultValue={d.default_audience} className="input">{WHO.map((w) => <option key={w}>{w}</option>)}</select></label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <Block title="Sources" n={s.sources.rows.length}>
        <ul className="divide-y divide-line">{s.sources.rows.map((x) => (
          <Line key={x.results_key}><div className="min-w-0 flex-1"><p>{x.name}{x.killed ? " (off)" : ""}</p><FreshBadge source={x} /></div>
            <Act act="source_set" back={BACK} values={{ key: x.results_key }} submit="Save">
              <label className="flex items-center gap-2"><input type="checkbox" name="released" defaultChecked={x.released} />Shown</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="killed" defaultChecked={x.killed} />Switched off</label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <Block title="Switches" n={s.switches.rows.length}>
        <ul className="divide-y divide-line">{s.switches.rows.map((w) => (
          <Line key={w.key}><span className="flex-1">{w.description ?? w.key}: <strong>{w.enabled ? "on" : "off"}</strong></span>
            <Act act="switch_set" back={BACK} values={{ key: w.key, enabled: String(!w.enabled) }} submit={w.enabled ? "Turn off" : "Turn on"}><Reason /></Act></Line>
        ))}</ul>
      </Block>
      <Block title="Numbers" n={s.settings.rows.length}>
        <ul className="divide-y divide-line">{s.settings.rows.map((x) => (
          <Line key={x.key}><span className="flex-1">{x.label ?? x.key}: <strong className="num">{String(x.value ?? "none")}</strong> {x.unit ?? ""}</span>
            <Act act="setting_set" back={BACK} values={{ key: x.key }} submit="Save">
              <label className="field">Value ({x.min_value ?? "?"} to {x.max_value ?? "?"})<input name="value" inputMode="decimal" className="input" /></label><Reason />
            </Act></Line>
        ))}</ul>
      </Block>
      <BoardsPanel boards={panels.boards.rows} groups={rules.list("board_groups")} />
      <ChecksPanel checks={panels.checks.rows} />
      <GamesPanel picks={panels.picks.rows} />
      <Block title="Lists" n={s.lists.rows.length}>
        <ul className="divide-y divide-line">{s.lists.rows.map((l) => (
          <Line key={`${l.list_key}:${l.item_key}`}><span className="flex-1">{l.list_key} · {l.label}{l.enabled ? "" : " (hidden)"}</span>
            <Act act="list_item_set" back={BACK} values={{ list: l.list_key, item: l.item_key, label: l.label, sort: String(l.sort), enabled: String(!l.enabled) }} submit={l.enabled ? "Hide" : "Show"}><Reason /></Act></Line>
        ))}</ul>
      </Block>
    </Frame>
  );
}
