import { supabaseServer } from "@core/supabase/server";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";

/** "Papers current", shown only while the horse's Coggins is good and its owner lets people see that. It never says the opposite. */
export async function PapersBadge({ animalId }: { animalId: string }) {
  const { data } = await (await supabaseServer()).rpc("health_papers_badge", { p_animal: animalId });
  return data === true ? <Badge tone="ok"><Icon name="check" size={14} />Papers current</Badge> : null;
}
