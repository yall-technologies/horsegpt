import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { CogginsForm } from "./coggins-form";
import { LIST } from "../config/limits";
import type { HorseOption } from "../services/load-home";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export async function VaultTools({ defaultAnimalId = "", horses = [] }: Props) {
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const [recordsRes, togglesRes] = await Promise.all([
    sb.from("vetvault_records").select("title, kind, paid_access").eq("owner_id", me.userId).limit(LIST.rows),
    sb.from("vetvault_paid_toggles").select("paid_access, status").eq("owner_id", me.userId).limit(LIST.rows),
  ]);
  const readError = recordsRes.error || togglesRes.error;
  if (readError) {
    return <ErrorState title="Could not load VetVault" body={readError.message} />;
  }
  const records = recordsRes.data;
  const toggles = togglesRes.data;
  return (
    <div className="grid gap-3">
      <Card>
        Paid access: {((toggles ?? []) as { paid_access: boolean }[]).some((row) => row.paid_access) ? "on" : "off"}
      </Card>
      <Card>
        <CogginsForm defaultAnimalId={defaultAnimalId} horses={horses} />
      </Card>
      <Card>{((records ?? []) as { title: string }[]).length} vault records</Card>
    </div>
  );
}
