import { Icon } from "@core/ui/icons";
import { liveText } from "@core/policy/live";
import { earned, readBadges } from "../domain/badges";
import { ratesOf } from "../domain/form";
import type { RecordLine } from "../domain/lines";

async function rules() {
  try { return readBadges(await liveText("results_badges")); } catch (err) { console.error("badges", err instanceof Error ? err.message : err); return []; }
}

/** Badges earned on the results we hold. */
export async function BadgesRow({ lines }: { lines: RecordLine[] }) {
  const got = earned(await rules(), ratesOf(lines));
  if (!got.length) return null;
  return (
    <ul aria-label="Badges" className="flex flex-wrap gap-2" data-testid="badges">
      {got.map((b) => <li key={b.name} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold bg-card px-3 text-[15px] font-semibold"><Icon name="trophy" size={18} className="text-gold-ink" />{b.name}</li>)}
    </ul>
  );
}
