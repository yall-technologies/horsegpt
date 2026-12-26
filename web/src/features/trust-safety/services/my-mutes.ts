import "server-only";
import { cache } from "react";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { MuteKind } from "../config/mute-kinds";
import { mutePlacesOn } from "./mute-places-on";

type Row = { target_kind: MuteKind; target_id: string };
export type IsMuted = (kind: MuteKind, id: string | null | undefined) => boolean;

/** What I muted, as one question: is this muted? Read once per screen. When it can't be read, nothing is folded away. */
export const myMutes = cache(async (): Promise<IsMuted> => {
  const sb = await supabaseServer();
  const [people, places, placesOn] = await Promise.all([
    loadRows<Row>(sb.from("mutes").select("target_kind,target_id")),
    loadRows<Row>(sb.from("muted_places").select("target_kind,target_id")),
    mutePlacesOn(),
  ]);
  const on = new Set([...people.rows, ...(placesOn ? places.rows : [])].map((r) => `${r.target_kind}:${r.target_id}`));
  return (kind, id) => Boolean(id) && on.has(`${kind}:${id}`);
});
