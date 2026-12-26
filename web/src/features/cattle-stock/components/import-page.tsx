import type { Metadata } from "next";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { stockBarns } from "../data/barns";
import { stockNumbers } from "../data/rules";
import { allHerds } from "../data/stock";
import { ImportBox } from "./import-box";

export const importMetadata: Metadata = { title: "Import your list" };

// Add many animals at once from a file, pasted lines or a photo.
export async function ImportPage() {
  const [barns, herds, n, photo, { userId }] = await Promise.all([stockBarns(), allHerds(), stockNumbers(), readLiveFlag("stock_sheet_reader"), db()]);
  return (
    <>
      <PageHeader title="Import your list" sub={`Add up to ${n.stock_import_max.toLocaleString("en-US")} animals at once.`}>
        <p className="mt-1"><ButtonLink href="/stock" variant="ghost" size="sm" icon="chevronLeft">Your stock</ButtonLink></p>
      </PageHeader>
      {herds.failed ? <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <ImportBox max={n.stock_import_max} photo={photo} barns={barns.filter((b) => b.edit).map(({ id, name, mine }) => ({ id, name, mine }))}
          herds={herds.rows.filter((h) => !h.archived_at).map((h) => ({ id: h.id, name: h.name, barn: h.barn_id, mine: h.owner_id === userId }))} />
      )}
    </>
  );
}
