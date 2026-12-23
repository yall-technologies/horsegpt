import { ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { CogginsForm } from "./coggins-form";
import { LIST } from "../config/limits";
import type { HorseOption } from "../services/load-home";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export async function VaultTools({ defaultAnimalId = "", horses = [] }: Props) {
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const { data: toggles, error } = await sb.from("vetvault_paid_toggles").select("paid_access, status").eq("owner_id", me.userId).limit(LIST.rows);
  if (error) return <ErrorState title="Could not load VetVault" body="Check your signal and try again." />;
  const sells = ((toggles ?? []) as { paid_access: boolean }[]).some((row) => row.paid_access);
  return (
    <div className="grid gap-5">
      <CogginsForm defaultAnimalId={defaultAnimalId} horses={horses} />
      {sells ? <p className="text-[14px] text-muted">People can pay to see the records you chose to share.</p> : null}
    </div>
  );
}
