"use client";
import { useEffect, useEffectEvent } from "react";
import type { Lot } from "@/lib/data/auctions";
import { supabaseBrowser } from "@core/supabase/client";

export type LotChange = Pick<Lot, "lot_id" | "current_cents" | "bid_count" | "ends_at" | "status">;

// Listens on the sale's private channel and hands on each lot change as the database sends it. The database decides who may listen.
export function useAuctionLive(auctionId: string, on: boolean, onChange: (c: LotChange) => void) {
  const changed = useEffectEvent(onChange);
  useEffect(() => {
    if (!on) return;
    const sb = supabaseBrowser();
    const channel = sb.channel(`auction:${auctionId}`, { config: { private: true } }).on("broadcast", { event: "lot" }, ({ payload }) => changed(payload as LotChange));
    void sb.realtime.setAuth().then(() => channel.subscribe());
    return () => { void sb.removeChannel(channel); };
  }, [auctionId, on]);
}
