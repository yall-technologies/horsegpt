import { ActionForm } from "@/components/breeding/action-form";
import { removeWatcher } from "../actions/remove-watcher";
import type { Watch } from "../domain/watches-types";
import { WatchAdd } from "./watch-add";

/** Who gets called when she foals. Whoever runs her watch adds and removes people. */
export function WatchTeam({ watch, find }: { watch: Watch; find: Parameters<typeof WatchAdd>[0]["find"] }) {
  const runs = watch.level === 2;
  return (
    <section aria-labelledby="team-h" className="grid gap-3 rounded-[16px] border border-line bg-card px-4 py-4 md:px-5">
      <h2 id="team-h">Watch team</h2>
      {watch.team.length === 0 ? (
        <p className="text-muted">{runs ? "Nobody else is on her watch yet. Add the people who should be called when she foals." : "No helpers are listed on her watch."}</p>
      ) : (
        <ul className="grid gap-2">
          {watch.team.map((p) => (
            <li key={p.id} className="grid gap-2 border-b border-line pb-2">
              <p className="text-[19px] font-semibold long-text">{p.name ?? "Member"}</p>
              {runs && <ActionForm action={removeWatcher} submit={`Take ${p.name ?? "them"} off`} icon="close" hidden={{ breeding: watch.breeding_id, person: p.id }} variant="secondary" />}
            </li>
          ))}
        </ul>
      )}
      {runs && <WatchAdd key={watch.team.length} breedingId={watch.breeding_id} find={find} />}
    </section>
  );
}
