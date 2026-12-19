import type { Metadata } from "next";
import { supabaseServer } from "@core/supabase/server";
import { Card, EmptyState } from "@core/ui";
import { dnaAction } from "../../actions/dna-action";
import { DNA_STEPS, labWord, stepWord } from "../../domain/dna-words";
import { ISO_DATE_CHARS } from "../../domain/text-limits";
import { liveNumbers } from "@core/policy/live";
import { MyHorsesAdminShell } from "./admin-shell";

export const dnaAdminMetadata: Metadata = { title: "DNA orders (admin)" };
const ALL = [...DNA_STEPS.map(([k]) => k), "not_matched", "cancelled"];
type Row = { id: string; lab: string; status: string; created_at: string; animals: { name: string } | null };

// /admin/my-horses/dna: open DNA parentage orders, oldest first; staff move each a step with the lab's answer.
export async function DnaAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const note = await searchParams;
  const sb = await supabaseServer();
  const { my_horses_admin_rows: rows } = await liveNumbers(["my_horses_admin_rows"] as const);
  const { data } = await sb.from("dna_orders").select("id,lab,status,created_at,animals(name)").not("status", "in", "(papers_issued,cancelled)").order("created_at").limit(rows);
  const list = (data ?? []) as unknown as Row[];
  return (
    <MyHorsesAdminShell here="/admin/my-horses/dna" title="DNA orders" sub="Parentage kits on their way, oldest first. Every step goes in the audit log." note={note}>
      {list.length === 0 ? <EmptyState icon="dna" title="No open DNA orders" body="Orders members place show here." /> : (
        <ul className="grid gap-3">
          {list.map((o) => (
            <li key={o.id}><Card className="grid gap-2">
              <h2 className="text-[17px]">{o.animals?.name ?? "A horse"}: {stepWord(o.status)}</h2>
              <p className="text-[15px] text-muted">{labWord(o.lab)} · ordered {o.created_at.slice(0, ISO_DATE_CHARS)}</p>
              <form action={dnaAction} className="grid gap-2 sm:grid-cols-2">
                <input type="hidden" name="tool" value="step" /><input type="hidden" name="order" value={o.id} />
                <div className="grid gap-1"><label htmlFor={`ds-${o.id}`} className="font-semibold">Move to</label>
                  <select id={`ds-${o.id}`} name="status" defaultValue={o.status} className="input min-h-12">{ALL.map((s) => <option key={s} value={s}>{stepWord(s)}</option>)}</select></div>
                <div className="grid gap-1"><label htmlFor={`dn-${o.id}`}>Note (shows to the owner)</label><input id={`dn-${o.id}`} name="note" maxLength={300} className="input min-h-12" /></div>
                {(["sire_ok", "dam_ok"] as const).map((k) => (
                  <div key={k} className="grid gap-1"><label htmlFor={`${k}-${o.id}`}>{k === "sire_ok" ? "Sire on file" : "Dam on file"}</label>
                    <select id={`${k}-${o.id}`} name={k} defaultValue="" className="input min-h-12"><option value="">No answer yet</option><option value="yes">Qualifies</option><option value="no">Excluded</option></select></div>
                ))}
                <div className="grid gap-1 sm:col-span-2"><label htmlFor={`dp-${o.id}`}>Papers file (records path, when issued)</label><input id={`dp-${o.id}`} name="papers_path" maxLength={300} className="input min-h-12" /></div>
                <button type="submit" className="btn btn-primary min-h-11 justify-self-start">Save step</button>
              </form>
            </Card></li>
          ))}
        </ul>
      )}
    </MyHorsesAdminShell>
  );
}
