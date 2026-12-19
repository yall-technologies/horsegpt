import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { myVideos, runMedia } from "../data/media-read";
import { runAudienceDefault } from "../data/statbook-read";
import { splitGaps } from "../domain/splits";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day, param } from "../components/format";

export const runMediaMetadata: Metadata = { title: "Video and splits" };
const KINDS = ["app_run", "result", "published"];
const WHO = [["public", "Public"], ["members", "Members"], ["team", "My team"], ["owner", "Only me"]] as const;
const Who = ({ v }: { v: string }) => (
  <label className="field">Who sees it<select name="audience" defaultValue={v} className="input">{WHO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
);

// W42 (RS-43): video on a run (the member's own upload, played here for whoever the poster lets see it), the
// producer's replay link, and split times typed or pasted from the timer. The link carries "<kind>:<ref>".
export async function RunMediaPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = param((await params).id);
  const cut = raw.indexOf(":");
  const kind = raw.slice(0, cut), ref = raw.slice(cut + 1);
  const bad = cut < 1 || !KINDS.includes(kind) || !ref;
  const [rules, me] = await Promise.all([resultsRules(), getMe()]);
  const off = !rules.on("results_run_media");
  const [m, vids, who] = off || bad ? [null, [], "public"] : await Promise.all([runMedia(kind, ref), me ? myVideos() : [], me ? runAudienceDefault() : "public"]);
  const back = `/results/run/${encodeURIComponent(raw)}/media`;
  const hidden = { run_kind: kind, run_ref: ref };
  const rows = m?.rows ?? [];
  const mine = (memberId: string) => me?.userId === memberId;
  const remove = (id: string, memberId: string) => (mine(memberId) ? <Act act="media_remove" back={back} values={{ id }} submit="Take it off" /> : null);
  return (
    <Frame title="Video and splits" tab="find" off={off} sub="Watch the run, open the producer's replay, and see each split.">
      {bad ? <ErrorState title="This run link isn't right" body="Open the run from its results again." /> : null}
      {m && !m.ok ? <ErrorState title="Video and splits didn't load" body="Try again in a moment." /> : null}
      <p><Link className="underline" href={`/results/run/${encodeURIComponent(raw)}/scorecard`}>Scorecard</Link></p>
      {!bad && !rows.length ? <EmptyState icon="video" title="Nothing on this run yet" body="Add your video, link the producer's replay, or paste the splits." /> : null}
      {rows.filter((r) => r.kind === "video").map((r) => (
        <Block key={r.id} title={`Video, ${day(r.created_at.slice(0, "yyyy-mm-dd".length))}`}>
          {r.watch ? <video controls playsInline preload="metadata" src={r.watch} className="w-full rounded-[12px] bg-ink" aria-label="Run video" /> : <p className="text-muted">This video can&apos;t be played right now.</p>}
          {remove(r.id, r.member_id)}
        </Block>
      ))}
      {rows.some((r) => r.kind === "replay_link") ? (
        <Block title="Replays">
          <ul className="divide-y divide-line">{rows.filter((r) => r.kind === "replay_link").map((r) => (
            <Line key={r.id}><a className="flex-1 underline" href={r.url ?? "#"} target="_blank" rel="noopener noreferrer">Watch the replay</a>{remove(r.id, r.member_id)}</Line>
          ))}</ul>
        </Block>
      ) : null}
      {rows.filter((r) => r.kind === "splits" && r.splits).map((r) => (
        <Block key={r.id} title="Splits">
          <table className="w-full text-[15px]"><thead><tr><th className="text-left">Split</th><th className="text-right">Time</th><th className="text-right">Since last</th></tr></thead>
            <tbody>{splitGaps(r.splits ?? []).map((s) => <tr key={s.label + s.sec} className="border-t border-line"><th scope="row" className="py-2 text-left font-semibold">{s.label}</th><td className="text-right num">{s.sec}</td><td className="text-right num">{s.gap}</td></tr>)}</tbody></table>
          {remove(r.id, r.member_id)}
        </Block>
      ))}
      {me && !off && !bad ? (
        <Block title="Add to this run">
          <Act act="media_video" back={back} values={hidden} submit="Add my video">
            {vids.length ? <label className="field">My video<select name="upload" className="input">{vids.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
              : <p className="text-muted">Upload the video first in <Link className="underline" href="/uploads">Uploads</Link>, then come back.</p>}
            <Who v={who} />
          </Act>
          <Act act="media_link" back={back} values={hidden} submit="Link replay">
            <label className="field">Replay link<input name="url" type="url" inputMode="url" placeholder="https://" required className="input" /></label><Who v={who} />
          </Act>
          <Act act="media_splits" back={back} values={hidden} submit="Save splits">
            <label className="field">Splits<textarea name="splits" rows={3} required placeholder="1st barrel 4.10, 2nd barrel 8.32, 3rd barrel 12.05, finish 15.21" className="input" /></label><Who v={who} />
          </Act>
        </Block>
      ) : null}
    </Frame>
  );
}
