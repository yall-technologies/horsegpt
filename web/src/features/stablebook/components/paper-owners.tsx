import { getMe, supabaseServer } from "@core/supabase/server";
import { fmtDay } from "@/lib/care-dates";
import { LIST } from "../config/limits";
import { OwnerHistoryForm } from "./owner-history-form";

type Row = { id: string; owner_name: string; started_on: string; ended_on: string | null };

/** The owners named on a horse's papers, newest first. Only the member who keeps the list sees it. It never changes who owns the horse in the app. */
export async function PaperOwners({ animalId }: { animalId: string }) {
  const [me, sb] = await Promise.all([getMe(), supabaseServer()]);
  if (!me) return null;
  const { data, error } = await sb.from("stablebook_owner_history").select("id,owner_name,started_on,ended_on")
    .eq("owner_id", me.userId).eq("animal_id", animalId).order("started_on", { ascending: false }).limit(LIST.rows);
  const rows = (data ?? []) as Row[];
  return (
    <section aria-labelledby="paper-owners" className="grid gap-3" data-testid="paper-owners">
      <h2 id="paper-owners">Owners on the papers</h2>
      <p className="text-muted">Keep the owners named on the registration papers here. Only you see this list, and it doesn&rsquo;t change who owns the horse on HorseGPT.</p>
      {error ? <p role="alert" className="error-box">This list didn&rsquo;t load. Reload the page to try again.</p> : rows.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-3"><span className="font-semibold long-text">{r.owner_name}</span>
              <span className="block text-[15px] text-muted">{r.ended_on ? `${fmtDay(r.started_on)} to ${fmtDay(r.ended_on)}` : `Since ${fmtDay(r.started_on)}`}</span></li>
          ))}
        </ul>
      )}
      <OwnerHistoryForm animalId={animalId} />
    </section>
  );
}
