import { ActionForm } from "@/components/breeding/action-form";
import { Card } from "@core/ui/card";
import { tieFoal } from "../actions/tie-foal";
import { FoalPick, type FoalOption } from "./foal-pick";

/** Shown until a foaled breeding has its foal, so the foal's page, papers and offspring list all connect. */
export function FoalTie({ breedingId, foals }: { breedingId: string; foals: FoalOption[] }) {
  return (
    <Card className="grid gap-3">
      <h3>Give the foal its own page</h3>
      <ActionForm action={tieFoal} submit="Save the foal" hidden={{ breeding: breedingId }}>
        <div className="grid gap-4 md:grid-cols-2"><FoalPick uid="tie" foals={foals} /></div>
      </ActionForm>
    </Card>
  );
}
