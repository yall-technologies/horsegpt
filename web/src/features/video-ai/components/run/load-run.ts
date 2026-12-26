import { callName, listHorses } from "@/lib/data/care";
import { listComments } from "../../data/comments";
import { listRunNotes } from "../../data/run-notes";
import { videoRules, videoSwitches } from "../../data/rules";
import { getRun, listPatterns, mayShare, officialMatches } from "../../data/runs";
import { signedUrls } from "../../data/signed-urls";
import type { RunDetail } from "../../domain/run-types";
import { voicePaths } from "./player-bits";

const NONE = { rows: [], failed: false };

/** Everything the run page shows about one run. Only asks for what this viewer may use. */
export async function loadRun(run: RunDetail) {
  const [patterns, rules, switches, best, comments, shareOk] = await Promise.all([
    listPatterns(), videoRules(), videoSwitches(), run.best_log ? getRun(run.best_log) : null, listComments(run.log_id), mayShare(),
  ]);
  const [matches, notes, horses, urls] = await Promise.all([
    run.mine && switches.match ? officialMatches(run.run_id) : NONE,
    switches.aiNotes && (run.mine || run.coach) ? listRunNotes(run.run_id) : NONE,
    run.mine ? listHorses().then((h) => h.rows.map((r) => ({ id: r.id, name: callName(r) }))) : [],
    signedUrls([run.video_path ?? "", run.poster_path ?? "", ...voicePaths(comments.rows)]),
  ]);
  return { patterns, rules, switches, best, comments, shareOk, matches, notes, horses, urls };
}
export type RunData = Awaited<ReturnType<typeof loadRun>>;
