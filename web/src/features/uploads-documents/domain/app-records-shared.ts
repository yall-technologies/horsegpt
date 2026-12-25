import "server-only";
import type { supabaseServer } from "@core/supabase/server";

// HorseGPT's own records (horses on member pages, farms and businesses with their horse lists). The chat reads these
// first and cites them as the app page. Row security decides what the member may see.
export type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export type Cite = (label: string, href: string) => number;


export type AppHorse = {
  id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null;
  foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null; farm_id: string | null;
};

export const PAGE_COLS = "id,slug,kind,name,city,state,about,disciplines";
export type AppPage = { id: string; slug: string; kind: string; name: string; city: string | null; state: string | null; about: string | null; disciplines?: string[] | null };


export const COLS = "id,name,barn_name,breed,sex,color,foal_year,sire,dam,registry_ref,farm_id";

export const like = (s: string) => `%${s.replace(/[%_,()]/g, " ").trim()}%`;


export const line = (a: AppHorse, n: number, farm?: string | null) =>
  `- ${a.barn_name ? `${a.barn_name} (registered name ${a.name})` : a.name}${a.breed ? `, ${a.breed}` : ""}${a.sex ? `, ${a.sex}` : ""}${a.color ? `, ${a.color}` : ""}${a.foal_year ? `, foaled ${a.foal_year}` : ""}${a.sire ? `, sire ${a.sire}` : ""}${a.dam ? `, dam ${a.dam}` : ""}${farm ? `, at ${farm}` : ""} [${n}]`;
