import type { Metadata } from "next";
import { workPick } from "@/lib/data/work-barn";
import { BarnChoice } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";
import Link from "next/link";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { myBarns } from "@/lib/data/barn-team";
import { pageForms, pageSignatures } from "@/lib/data/waivers";
import { FormEditor } from "./forms";

// Waivers and contracts for a barn: write the form, send its sign link, see who signed what and when.
export const metadata: Metadata = { title: "Waivers and contracts" };
const when = (s: string, tz: string) => new Date(s).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: tz });

export default async function BarnWaivers() {
  const tz = await getTz();
  const mine = await myBarns();
  const barns = mine.rows.filter((b) => b.my_role === "owner" || b.my_role === "admin");
  const barn = await workPick(barns);
  const [forms, sigs] = barn ? await Promise.all([pageForms(barn.barn_id), pageSignatures(barn.barn_id)]) : [null, null];
  return (
    <>
      <PageHeader title="Waivers and contracts" sub="Write a waiver or agreement once, send the link, and riders or owners sign it on their phone. Each signature keeps the exact text signed." />
      <BarnTabs current="waivers" />
      <BarnChoice barns={barns} current={barn} />
      {!barn && <EmptyState title="No barn you run" body="Waivers are made by a barn's owner or its admins." action={{ label: "Barn care", href: "/barn" }} />}
      {barn && (
        <div className="grid gap-6">
          <section className="grid gap-3 rounded-[14px] border border-line bg-card p-4">
            <h2 className="text-[18px]">New form for {barn.name}</h2>
            <FormEditor profile={barn.barn_id} />
          </section>
          <section className="grid gap-3">
            <h2 className="text-[18px]">Forms</h2>
            {!forms?.rows.length && <p className="text-muted">No forms yet.</p>}
            {forms?.rows.map((f) => {
              const n = (sigs?.rows ?? []).filter((s) => s.form_id === f.id).length;
              return (
                <details key={f.id} className="rounded-[14px] border border-line bg-card p-4">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold">{f.title} {!f.active && <Badge>Closed</Badge>}<span className="text-[14px] font-normal text-muted">{n} signed</span></summary>
                  <p className="mt-2 text-[15px]">Sign link: <Link href={`/waiver/${f.id}`}>/waiver/{f.id.slice(0, 8)}…</Link> (members open it, read, and sign)</p>
                  <div className="mt-3"><FormEditor profile={barn.barn_id} form={f} /></div>
                </details>
              );
            })}
          </section>
          <section className="grid gap-2">
            <h2 className="text-[18px]">Signed</h2>
            {!sigs?.rows.length && <p className="text-muted">Nobody has signed yet.</p>}
            {!!sigs?.rows.length && (
              <ul className="divide-y divide-line rounded-[14px] border border-line bg-card">
                {sigs.rows.map((s) => (
                  <li key={s.id} className="grid gap-0.5 px-4 py-3">
                    <span className="font-semibold">{s.typed_name}{s.for_minor_name ? ` for ${s.for_minor_name}` : ""}</span>
                    <span className="text-[14.5px] text-muted">{s.title_signed} · {when(s.signed_at, tz)}{s.horse_name ? ` · ${s.horse_name}` : ""} · text check {s.body_sha256.slice(0, 12)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
