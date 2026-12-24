import { readProblem } from "@core/data/said-error";
import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { shareRoster } from "../domain/roster";
import { LIST } from "../config/limits";

export async function RosterShare() {
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("haulroute_roster")
    .select("animal_id, feed_notes, pickup_notes, hauler_label, companion_label")
    .eq("owner_id", me.userId)
    .limit(LIST.rows);
  if (error) {
    return <ErrorState title="Could not load haul roster" body={readProblem(error) ?? ""} />;
  }
  const rows = ((data ?? []) as {
    animal_id: string; feed_notes: string | null; pickup_notes: string | null;
    hauler_label: string | null; companion_label: string | null;
  }[]).map((row) => ({
    animalId: row.animal_id,
    feedNotes: row.feed_notes ?? "",
    pickupNotes: row.pickup_notes ?? "",
    hauler: row.hauler_label ?? "",
    companion: row.companion_label ?? "",
  }));
  const person = rows[0]?.hauler || rows[0]?.companion || "";
  const shared = person ? shareRoster(rows, person) : rows;
  return (
    <Card>
      <p>Feed and pickup shared with the assigned hauler or companion</p>
      {shared.length === 0 ? (
        <p className="mt-2 text-muted">No haul roster entries shared yet.</p>
      ) : (
        <ul>
          {shared.map((row) => (
            <li key={row.animalId}>{row.feedNotes || "Feed on file"} · {row.pickupNotes || "Pickup on file"}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
