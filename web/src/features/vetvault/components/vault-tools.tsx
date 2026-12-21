import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { saveCogginsAction } from "../actions/save-coggins";
import { LIST } from "../config/limits";

type Props = { defaultAnimalId?: string };

export async function VaultTools({ defaultAnimalId = "" }: Props) {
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
        <form action={saveCogginsAction} className="grid gap-2">
          <label className="grid gap-1">Horse UUID<input className="input min-h-12" name="animal" defaultValue={defaultAnimalId} required /></label>
          <label className="grid gap-1">Coggins title<input className="input min-h-12" name="title" required /></label>
          <label className="grid gap-1">Photo path<input className="input min-h-12" name="photo" /></label>
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save Coggins and photo</button>
        </form>
      </Card>
      <Card>{((records ?? []) as { title: string }[]).length} vault records</Card>
    </div>
  );
}
