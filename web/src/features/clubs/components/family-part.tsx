import { DoorRow, Part, Rows } from "@core/desk/bits";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { marks, type Meeting } from "../data/meetings";
import { roster } from "../data/roster";
import { money } from "../domain/format";

/** What each of my own riders owes and still has to do. */
export async function FamilyPart({ group, coming }: { group: string; coming: Meeting[] }) {
  const mine = (await roster(group)).rows.filter((r) => r.mine);
  if (mine.length === 0) return null;
  const { sb } = await db();
  const [answered, books] = await Promise.all([
    marks(coming.map((m) => m.id)),
    loadRows<{ rider_id: string }>(sb.from("club_projects").select("rider_id").in("rider_id", mine.map((r) => r.id)).eq("status", "open")),
  ]);
  return (
    <Part id="mine" title="Your riders">
      <Rows label="Your riders">
        {mine.map((r) => {
          const open = books.rows.filter((b) => b.rider_id === r.id).length;
          const unanswered = coming.filter((m) => !answered.rows.some((a) => a.meeting_id === m.id && a.rider_id === r.id && a.going)).length;
          const todo = [
            r.status === "asked" && "Waiting for a leader to say yes",
            r.owes_cents > 0 && `Owes ${money(Number(r.owes_cents))}`,
            r.child && !r.has_health && "Fill in the health form",
            open > 0 && (open === 1 ? "1 record book to hand in" : `${open} record books to hand in`),
            r.status === "in" && unanswered > 0 && (unanswered === 1 ? "Say if they're going to 1 meeting" : `Say if they're going to ${unanswered} meetings`),
          ].filter(Boolean);
          return <DoorRow key={r.id} href={`/clubs/${group}/rider/${r.id}`} icon="profiles" title={r.name} words={todo.join(". ") || "All caught up"} />;
        })}
      </Rows>
    </Part>
  );
}
