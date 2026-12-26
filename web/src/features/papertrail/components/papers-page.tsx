import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { ButtonLink, PageHeader } from "@core/ui";
import { readForms, readKinds, readOverview, readStuck } from "../server/read-papers";
import { PaperForms } from "./paper-forms";
import { PapersNumbers } from "./papers-numbers";
import { StuckPapers } from "./stuck-papers";

export const papersMetadata: Metadata = { title: "Papers" };

export async function PapersPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [overview, stuck, forms, kinds] = await Promise.all([readOverview(), readStuck(), readForms(), readKinds()]);
  return (
    <>
      <PageHeader title="Papers" sub="How papers are being read, the ones that got stuck, and the lines each kind of paper has."
        action={<ButtonLink href="/admin/settings" size="sm">Reader settings and switches</ButtonLink>} />
      <PapersNumbers overview={overview.rows[0]} />
      <StuckPapers papers={stuck.rows} kinds={kinds.rows} failed={stuck.state === "error"} />
      <PaperForms forms={forms.rows} kinds={kinds.rows} failed={forms.state === "error" || kinds.state === "error"} />
    </>
  );
}
