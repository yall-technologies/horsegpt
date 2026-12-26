import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { listPatterns, getRun, listRuns } from "../data/runs";
import { videoRules, videoSwitches } from "../data/rules";
import { signedUrls } from "../data/signed-urls";
import { LegTable } from "./compare/leg-table";
import { RunPicker } from "./compare/picker";
import { ComparePlayer } from "./compare/player";
import { SwitchedOff } from "./switched-off";

export const compareMetadata: Metadata = { title: "Compare two runs" };

// Two filmed runs played together, lined up at the same moment.
export async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string | string[]; b?: string | string[] }> }) {
  const on = await videoSwitches();
  if (!on.compare) return <SwitchedOff title="Compare two runs" what="Comparing runs is" />;
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const [a, b] = await Promise.all([getRun(one(q.a)), getRun(one(q.b))]);
  const urls = await signedUrls([a?.video_path ?? "", b?.video_path ?? ""]);
  const aUrl = a?.video_path ? urls[a.video_path] : undefined;
  const bUrl = b?.video_path ? urls[b.video_path] : undefined;
  const ready = a && b && aUrl && bUrl;
  const best = a?.best_log && a.best_log !== a.log_id && a.best_log !== b?.log_id ? a.best_log : null;
  const bestButton = a && best ? <div><ButtonLink href={`/video/compare?a=${a.log_id}&b=${best}`} variant="primary">Compare to my best</ButtonLink></div> : null;
  const [mine, patterns, rules] = await Promise.all([ready ? null : listRuns("mine"), ready ? listPatterns() : [], ready ? videoRules() : null]);
  const pattern = ready ? patterns.find((p) => p.key === a.pattern) ?? null : null;
  const unplayable = (one(q.a) && !aUrl) || (one(q.b) && !bUrl);
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Compare two runs" sub="Play two runs together, lined up at the same moment." />
      <div className="grid max-w-[1000px] gap-5">
        {ready && rules ? (
          <>
            {bestButton}
            <ComparePlayer key={`${a.log_id}:${b.log_id}`} a={a} b={b} aUrl={aUrl} bUrl={bUrl} speeds={rules.speeds} turnWord={pattern?.turn_word ?? "Turn"} />
            <LegTable a={a} b={b} pattern={pattern} />
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/video/compare?a=${b.log_id}&b=${a.log_id}`}>Swap first and second</ButtonLink>
              <ButtonLink href="/video/compare" variant="ghost">Pick other runs</ButtonLink>
            </div>
          </>
        ) : (
          <>
            {unplayable && <ErrorState title="One of those videos can't be played." body="It may have been removed or not be shared with you. Pick another run below." />}
            {bestButton}
            {mine?.failed
              ? <ErrorState title="Your runs didn't load." body="Check your signal and reload the page." />
              : <RunPicker runs={mine?.rows ?? []} a={aUrl ? a : null} b={bUrl ? b : null} />}
          </>
        )}
      </div>
    </>
  );
}
