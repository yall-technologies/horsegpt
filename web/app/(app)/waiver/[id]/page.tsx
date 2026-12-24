import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import { getTz } from "@core/config/tz";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui/page-header";
import { getForm, mySignatures } from "@/lib/data/waivers";
import { SignForm } from "../../barn/waivers/forms";

// Read and sign a barn's waiver or agreement. Signing keeps a frozen copy of this exact text with the typed name and time.
const readForm = cache(getForm);
export const generateMetadata = pageTitle<{ id: string }>("Sign a form", async ({ id }) => (await readForm(id))?.title);
const when = (s: string, tz: string) => new Date(s).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

export default async function SignWaiver({ params }: { params: Promise<{ id: string }> }) {
  const tz = await getTz();
  const { id } = await params;
  const form = await readForm(id);
  if (!form) notFound();
  const mine = await mySignatures(form.id);
  return (
    <div className="mx-auto grid max-w-[720px] gap-4">
      <PageHeader title={form.title} sub="Read it all, then sign at the bottom." />
      <article className="long-text whitespace-pre-wrap rounded-[14px] border border-line bg-card p-4 text-[16px] leading-relaxed">{form.body}</article>
      {form.active ? <SignForm form={form.id} /> : <p className="text-muted">This form isn&apos;t taking signatures any more.</p>}
      {mine.rows.length > 0 && (
        <section className="grid gap-1">
          <h2 className="text-[17px]">You signed this</h2>
          <ul className="grid gap-1">{mine.rows.map((s) => <li key={s.id} className="text-[15px]">{s.typed_name}{s.for_minor_name ? ` for ${s.for_minor_name}` : ""} · {when(s.signed_at, tz)}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
