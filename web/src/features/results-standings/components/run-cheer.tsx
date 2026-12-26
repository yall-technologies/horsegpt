import { ActionForm } from "@/components/community/action-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { cheer } from "../actions/cheer";
import { cheersFor } from "../data/cheers";

/** Cheer a run. Others see how many did, never who. */
export async function RunCheer({ token, runKey }: { token: string; runKey: string }) {
  const got = (await readLiveFlag("results_cheers")) ? await cheersFor(runKey) : null;
  if (!got) return null;
  return (
    <section aria-label="Cheers" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <ActionForm key={String(got.mine)} action={cheer} hidden={{ run: token, off: got.mine ? "1" : "0" }} submit={got.mine ? "Take my cheer back" : "Cheer this run"} variant={got.mine ? "secondary" : "primary"} />
      <p className="text-[15.5px]"><span>Members who cheered:</span> <strong className="num" data-testid="cheer-count">{got.cheers}</strong></p>
    </section>
  );
}
