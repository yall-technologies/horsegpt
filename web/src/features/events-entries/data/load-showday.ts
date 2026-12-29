import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { todayIn } from "@/lib/care-dates";
import { latestPapers } from "@/lib/data/travel";
import { cogginsExpiry } from "@/lib/vaccines";
import { getTz } from "@core/config/tz";
import { whyNotReady } from "@features/uploads-documents";
import { attachPapers, cartReplay, multiHorseCart, packetQr, type CartHorse } from "../domain/entry-cart";
import { entryReady } from "../domain/coggins-ready";
import { SHOWDAY_SETTING_KEYS } from "../config/showday-limits";

export type ShowRow = {
  id: string; event_uuid: string; title: string; town: string | null; starts_on: string;
  claim_status: string; owner_id: string | null;
};
export type EntryRow = {
  id: string; show_id: string; horse_uuid: string; class_label: string;
  sidepot: string | null; stall_label: string | null; rv_spot: string | null; status: string;
};
export type PaperRow = { entry_id: string; paper_kind: string; cert_uuid: string | null; status: string };
export type PacketRow = { id: string; show_id: string; qr_payload: string; sync_status: string };

const SHOW_COLS = "id,event_uuid,title,town,starts_on,claim_status,owner_id";

export async function loadShowDay() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const [shows, entries, papers, invitesUsed] = await Promise.all([
    loadRows<ShowRow>(sb.from("lane2_shows").select(SHOW_COLS).neq("status", "hidden").order("starts_on")),
    loadRows<EntryRow>(sb.from("lane2_entries").select("id,show_id,horse_uuid,class_label,sidepot,stall_label,rv_spot,status")),
    loadRows<PaperRow>(sb.from("lane2_cart_papers").select("entry_id,paper_kind,cert_uuid,status")),
    loadRows<{ id: string }>(sb.from("lane2_claim_invites").select("id")),
  ]);
  const invites = await Promise.all(shows.rows.filter((s) => s.claim_status === "unclaimed").slice(0, 1).map(async (s) => {
    const { data } = await sb.rpc("lane2_claim_invite", { p_kind: "show", p_id: s.id });
    return [s.id, typeof data === "string" ? data : null] as const;
  }));
  const ready = horse ? Boolean((await sb.rpc("lane2_coggins_ready", { p_horse: horse.id })).data) : false;
  const paper = horse && !ready ? (await latestPapers([horse.id])).byHorse.get(horse.id)?.coggins : undefined;
  const cogginsWhy = ready ? null : whyNotReady(paper ? { answer: paper.answer ?? "none", goodUntil: paper.expiresOn ?? cogginsExpiry(paper.date) } : null, todayIn(await getTz()));
  const cart: CartHorse[] = entries.rows.map((row) => ({
    horseUuid: row.horse_uuid, classLabel: row.class_label, sidepot: row.sidepot, stallLabel: row.stall_label, rvSpot: row.rv_spot,
  }));
  const first = entries.rows[0];
  const papersFor = first ? papers.rows.filter((p) => p.entry_id === first.id) : [];
  const attached = attachPapers(
    ready && horse ? papersFor.find((p) => p.paper_kind === "coggins")?.cert_uuid ?? horse.id : null,
    papersFor.find((p) => p.paper_kind === "waiver")?.cert_uuid ?? null,
  );
  const replay = cartReplay(new Set(entries.rows.map((row) => row.id)), entries.rows[0]?.id ?? "");
  const readyState = entryReady({
    horseUuid: horse?.id ?? "",
    edges: ready && horse ? [{ fromType: "health_compliance_cert", relationType: "certifies", toUuid: horse.id, isActive: true, validTo: null }] : [],
    waiverAttached: attached.some((p) => p.kind === "waiver" && p.status === "attached"),
    nowIso: new Date().toISOString(),
  });
  return {
    me, horse, horseName: horse ? callName(horse) : "Horse",
    shows: shows.rows, entries: entries.rows, invites: new Map(invites),
    cart: multiHorseCart(cart), papers: attached, cogginsReady: ready, cogginsWhy, entryReady: readyState.ready,
    replay, settingKeys: SHOWDAY_SETTING_KEYS, inviteCount: invitesUsed.rows.length,
    failed: shows.state === "error" || entries.state === "error" || papers.state === "error" || invitesUsed.state === "error",
  };
}

export async function loadPacket() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const [packets, shows] = await Promise.all([
    loadRows<PacketRow>(sb.from("lane2_packets").select("id,show_id,qr_payload,sync_status").order("id", { ascending: false }).limit(1)),
    loadRows<ShowRow>(sb.from("lane2_shows").select(SHOW_COLS).neq("status", "hidden").limit(1)),
  ]);
  const packet = packets.rows[0] ?? null;
  const qr = packet?.qr_payload ?? (horse ? packetQr(horse.id) : "");
  return {
    me, horse, horseName: horse ? callName(horse) : "Horse", packet, show: shows.rows[0] ?? null, qr,
    failed: packets.state === "error" || shows.state === "error",
  };
}
