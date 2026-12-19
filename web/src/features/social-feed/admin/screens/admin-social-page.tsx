import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { audienceDefaults, exportLog, liveItems, officialPages, socialFlags, telemetry } from "../admin-data";
import { audienceAction, flagAction, itemOffAction, officialAction } from "../admin-actions";
import { ReasonForm } from "../admin-forms";
import { Block, Rows } from "./admin-bits";
import { AlertForm } from "../../local/local-forms";

export const adminSocialMetadata: Metadata = { title: "Social (admin)" };
const LEVELS = [["public", "Public"], ["members", "Members"], ["followers", "Followers"], ["team", "Team"], ["owner", "Only them"]] as const;
const day = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// Spec 9.5: every Corral control in one place. Numbers live on Settings (range-checked); this page has the rest.
export async function AdminSocialScreen() {
  if (!(await getMe())?.isAdmin) notFound();
  const n = (await socialLimits()).social_feed_page_size;
  const [tel, flags, defs, off, items, exps] = await Promise.all([telemetry(), socialFlags(), audienceDefaults(), officialPages(), liveItems(n), exportLog(n)]);
  return (
    <div className="grid gap-6">
      <PageHeader title="Social" sub="Switches, who-sees defaults, the official page, live and communities, exports and health. Every change is logged with your reason." />
      <p className="text-[14.5px]">Limits and numbers (post length, feed size, ranking weights, alert lines) are on <Link href="/admin/settings" className="font-semibold">Settings</Link>, category Social.</p>

      <Block title="Health" list={tel} what="telemetry">
        <Rows rows={tel.rows} row={(t) => (
          <li key={t.measure} className={t.alert ? "font-semibold text-error" : ""}>{t.note}: {t.value}{t.alert ? " (over the alert line)" : ""}</li>
        )} />
        <p className="text-[14.5px] text-muted">Feed speed, post time and upload failures need the app timing log; they show here once core telemetry lands.</p>
      </Block>

      <Block title="Switches" list={flags} what="switches">
        <Rows rows={flags.rows} row={(f) => (
          <li key={f.key} className="grid gap-1 border-b border-line pb-3">
            <p><span className="font-semibold">{f.key.replace(/^social_/, "").replace(/_/g, " ")}</span>: {f.enabled ? "On" : "Off"}<span className="block text-[14.5px] text-muted">{f.description}</span></p>
            <ReasonForm action={flagAction} hidden={{ key: f.key, on: f.enabled ? "0" : "1" }} label={f.enabled ? "Turn off" : "Turn on"} danger={f.enabled} />
          </li>
        )} />
      </Block>

      <Block title="Who sees things to start with" list={defs} what="visibility defaults">
        <Rows rows={defs.rows} row={(d) => (
          <li key={d.key} className="grid gap-1 border-b border-line pb-3">
            <p className="font-semibold">{d.label}</p>
            <ReasonForm action={audienceAction} hidden={{ key: d.key }} label="Save">
              <label className="grid gap-1 text-[14.5px]"><span className="font-semibold">Starts at</span>
                <select name="audience" defaultValue={d.default_audience} className="input">{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
            </ReasonForm>
          </li>
        )} />
      </Block>

      <Block title="Official page (every new member follows it)" list={off} what="official pages">
        <Rows rows={off.rows} empty="No official page yet." row={(o) => (
          <li key={o.profile_id} className="grid gap-1 border-b border-line pb-3">
            <p className="font-semibold">{o.profiles?.name ?? "Page"} <span className="font-normal text-muted">since {day(o.added_at)}</span></p>
            <ReasonForm action={officialAction} hidden={{ page: o.profile_id, on: "0" }} label="Remove" danger />
          </li>
        )} />
        <ReasonForm action={officialAction} hidden={{ on: "1" }} label="Add">
          <label className="grid min-w-[180px] flex-1 gap-1 text-[14.5px]"><span className="font-semibold">Page address</span>
            <input name="page" required className="input" placeholder="/profiles/sample-farm" /></label>
        </ReasonForm>
      </Block>

      <Block title="Live and communities" list={items} what="streams and communities">
        <Rows rows={items.rows} empty="None yet." row={(i) => (
          <li key={i.id} className="grid gap-1 border-b border-line pb-3">
            <p><span className="font-semibold">{i.title}</span> <span className="text-muted">· {i.kind === "stream" ? "Stream" : "Community"} · {day(i.at)}{i.off ? ` · Off: ${i.reason ?? ""}` : ""}</span></p>
            <ReasonForm action={itemOffAction} hidden={{ id: i.id, kind: i.kind, off: i.off ? "0" : "1" }} label={i.off ? "Turn back on" : "Turn off"} danger={!i.off} />
          </li>
        )} />
      </Block>

      <Block title="Follower exports" list={exps} what="the export log">
        <Rows rows={exps.rows} empty="No exports yet." row={(e) => (
          <li key={e.id}>{day(e.at)}: page {e.target_id?.split("-")[0]}, {e.after?.rows ?? 0} rows</li>
        )} />
      </Block>
      <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label="Area alerts">
        <h2 className="text-[19px] font-bold">Post an area alert</h2>
        <p className="text-muted">Members in that state, or inside the circle, see it at the top of their feed until it ends.</p>
        <AlertForm />
      </section>
    </div>
  );
}
