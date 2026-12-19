import "server-only";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";

export type Preset = { key: string; label: string; level: string; health_all: boolean; health_areas: string[]; money: boolean; days: number | null; sees: string };
export type AccessRow = { id: string; name: string | null; role: string; level: string; preset: string | null; end_date: string | null };
export type LentCard = { id: string; token: string; to_label: string | null; to_user: string | null; shows: string[]; ends_at: string; ended_at: string | null; open: boolean; opens: { at: string; by: string | null }[] };

const SWITCH = "my_horses_lent_cards_on";

// Share and lend screen (S12): the helper presets, who has access now, lent cards with their opens, and the lent
// card limits from Admin Studio.
export async function accessReads(animalId: string) {
  const sb = await supabaseServer();
  const [presets, access, cards, sw, settings] = await Promise.all([
    sb.from("helper_presets").select("key,label,level,health_all,health_areas,money,days,sees").eq("active", true).order("sort"),
    sb.rpc("access_list", { p_animal: animalId }),
    sb.rpc("lent_cards_for", { p_animal: animalId }),
    sb.from("feature_switches").select("enabled").eq("key", SWITCH).maybeSingle(),
    liveNumbers(["my_horses_lent_card_days", "my_horses_lent_card_most_days"] as const),
  ]);
  return {
    presets: (presets.data ?? []) as Preset[],
    access: (access.data ?? []) as AccessRow[],
    cards: (cards.data ?? []) as LentCard[],
    lentOn: Boolean(sw.data?.enabled),
    defaultDays: settings.my_horses_lent_card_days,
    mostDays: settings.my_horses_lent_card_most_days,
  };
}
