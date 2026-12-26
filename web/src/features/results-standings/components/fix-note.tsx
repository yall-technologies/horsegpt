import { liveText } from "@core/policy/live";
import { fixNote } from "../domain/fix-note";

/** How the association behind this result takes corrections, when Admin wrote it down. */
export async function FixNote({ sourceUrl }: { sourceUrl: string | null }) {
  const all = await liveText("results_fix_notes").catch((err: unknown) => { console.error("fix notes", err instanceof Error ? err.message : err); return ""; });
  const words = fixNote(all, sourceUrl);
  if (!words) return null;
  return <p className="rounded-[16px] border border-line bg-side p-4 text-[15.5px]" data-testid="fix-note"><strong>Getting it fixed at the source:</strong> <span>{words}</span></p>;
}
