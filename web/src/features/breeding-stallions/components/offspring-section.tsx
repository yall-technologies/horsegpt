import { todayIn } from "@/lib/care-dates";
import { photoLinks } from "@/lib/data/horse-photos";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { pageTime } from "../domain/page-time";
import { appSettings } from "@/lib/breeding/settings";
import { keepsOffspring } from "../services/keeps-offspring";
import { loadOffspring } from "../services/load-offspring";
import { loadOffspringDeadlines } from "../services/load-offspring-deadlines";
import { loadOffspringEvents } from "../services/load-offspring-events";
import { loadWall } from "../services/load-wall";
import { OffspringDeadlines } from "./offspring-deadlines";
import { OffspringEvents } from "./offspring-events";
import { OffspringGrid } from "./offspring-grid";
import { OffspringWall } from "./offspring-wall";
import { parentWords } from "./offspring-words";

const WALL_FIRST = 6;
const SOON_DAYS = 30;
// The most the wall lookup gives at once.
const HELD_MOST = 50;

/** A stallion's or mare's offspring and the posts that tag them. `keep` is the page's own address values the post links must hold on to. */
export async function OffspringSection({ parentId, parentName, sex, before, keep = {} }: { parentId: string; parentName: string; sex: string | null; before?: string; keep?: Record<string, string> }) {
  const sb = await supabaseServer();
  const [keeper, settings, tz, who] = await Promise.all([keepsOffspring(parentId), appSettings(), getTz(), sb.auth.getUser()]);
  const limit = settings.number("offspring_wall_first", WALL_FIRST);
  const at = pageTime(before);
  const me = who.data.user?.id;
  const [kids, wall, held, events, deadlines, own] = await Promise.all([
    loadOffspring(parentId),
    loadWall(parentId, { before: at, limit }),
    keeper ? loadWall(parentId, { held: true, limit: HELD_MOST }) : null,
    keeper ? loadOffspringEvents(parentId) : null,
    // The lookup only covers stallions, so a mare has no deadline list.
    keeper && parentWords(sex).side === "sire" ? loadOffspringDeadlines(parentId) : null,
    me ? sb.from("animals").select("id").eq("id", parentId).eq("owner_id", me).limit(1) : null,
  ]);
  const photos = await photoLinks(kids.rows.map((o) => o.photo));
  const words = parentWords(sex);
  const today = todayIn(tz);
  return (
    <section id="offspring" aria-labelledby="offspring-h" className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4">
      <h2 id="offspring-h">{words.He} offspring</h2>
      <OffspringGrid parentId={parentId} rows={kids.rows} failed={kids.state === "error"} keeper={keeper} photos={photos} words={words} />
      <OffspringWall parentId={parentId} parentName={parentName} wall={wall} held={held} limit={limit} before={at} keep={keep} mayTag={Boolean(own?.data?.length)} words={words} />
      {events && <OffspringEvents events={events} today={today} words={words} />}
      {deadlines && <OffspringDeadlines deadlines={deadlines} today={today} soonDays={settings.number("incentive_soon_days", SOON_DAYS)} words={words} />}
    </section>
  );
}
