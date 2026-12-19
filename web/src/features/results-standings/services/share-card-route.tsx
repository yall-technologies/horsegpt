import "server-only";
import { ImageResponse } from "next/og";
import { supabaseServer } from "@core/supabase/server";
import { resultsRules } from "../data/rules";
import { cardWords } from "../domain/share-card";
import { track } from "../data/telemetry";

// W48 share card picture (1200 x 630) for one posted placing the viewer may read (row security decides). Quiet Barn
// colours, the HorseGPT mark, and the Draft or Official label. When the switch is off or the row can't be read,
// it answers 404 and the share button falls back to sharing the link.
const W = 1200, H = 630;
const INK = "#14201F", TEAL = "#0B6E66", GOLD = "#F2C14E", PAPER = "#F8F4EA";
const UUID = /^[0-9a-f-]{36}$/i;

export async function shareCardGet(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const rules = await resultsRules();
  if (!UUID.test(id) || !rules.on("results_share_cards")) return new Response("Not found", { status: 404 });
  const sb = await supabaseServer();
  const { data } = await sb.from("results").select("place,time_text,score,status,horse_name,rider_name,events(name,starts_on),classes(name)").eq("id", id).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  track("share_cards", "made");
  const r = data as unknown as { place: number | null; time_text: string | null; score: number | null; status: string; horse_name: string | null;
    rider_name: string | null; events: { name: string | null; starts_on: string | null } | null; classes: { name: string | null } | null };
  const w = cardWords({ horse: r.horse_name, rider: r.rider_name, event: r.events?.name ?? null, className: r.classes?.name ?? null,
    date: r.events?.starts_on ?? null, place: r.place, timeText: r.time_text, score: r.score == null ? null : Number(r.score), status: r.status });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: PAPER, color: INK, padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
          <span style={{ color: TEAL, fontWeight: 700 }}>HorseGPT</span>
          <span style={{ border: `3px solid ${w.label === "Official" ? TEAL : GOLD}`, borderRadius: 12, padding: "4px 16px" }}>{w.label}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ fontSize: 64, fontWeight: 700 }}>{w.title}</span>
          <span style={{ fontSize: 34 }}>{w.sub}</span>
        </div>
        <div style={{ display: "flex", gap: 48, fontSize: 72, fontWeight: 700, color: TEAL }}>
          {w.place ? <span>{w.place}</span> : null}
          {w.figure ? <span>{w.figure}</span> : null}
        </div>
      </div>
    ),
    { width: W, height: H },
  );
}
