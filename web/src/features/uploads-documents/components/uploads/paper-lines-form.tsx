"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { savePaperLinesAction } from "../../actions/save-paper-lines-action";
import { answersFor, inOrder, savedCount, type PaperFile } from "../../domain/paper-lines";
import { PaperLineRow } from "./paper-line-row";
import { HorseOptions } from "@/components/horses/horse-options";

// Every line the app read from the papers, to fix or leave out, then one button that saves the rest to the horse.
export function PaperLinesForm({ files, horses, horseId }: { files: PaperFile[]; horses: { id: string; name: string }[]; horseId: string | null }) {
  const t = useT();
  const router = useRouter();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [horse, setHorse] = useState(horseId ?? "");
  const [done, setDone] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const left = files.filter((f) => !done.includes(f.uploadId));
  const count = savedCount(left.flatMap((f) => f.lines), typed, skipped);
  const save = () => start(async () => {
    setFailed(false);
    for (const f of left) {
      const r = await savePaperLinesAction(f.uploadId, horse, answersFor(f.lines, typed, skipped)).catch(() => ({ ok: false }));
      if (!r.ok) return setFailed(true);
      setDone((d) => [...d, f.uploadId]);
    }
    router.push(`/horses/a-${horse}?tab=files#from-papers`);
  });
  return (
    <div className="grid gap-5">
      {!horseId && (
        <div className="field">
          <label htmlFor="lines-horse">{t("lines.whichHorse")}</label>
          <select id="lines-horse" className="input" value={horse} onChange={(e) => setHorse(e.target.value)}>
            <option value="">{t("lines.pickHorse")}</option>
            <HorseOptions horses={horses} />
          </select>
        </div>
      )}
      {left.map((f) => (
        <section key={f.uploadId} aria-label={f.name} className="grid gap-2">
          <h2 className="truncate text-[17px]">{f.name}</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {inOrder(f.lines).map((l) => (
              <PaperLineRow key={l.id} line={l} typed={typed[l.id]} skipped={Boolean(skipped[l.id])}
                onType={(v) => setTyped((s) => ({ ...s, [l.id]: v }))} onSkip={() => setSkipped((s) => ({ ...s, [l.id]: !s[l.id] }))} />
            ))}
          </ul>
        </section>
      ))}
      {failed && <p role="alert" className="error-box">{t("lines.failed")}</p>}
      <Button variant="primary" onClick={save} disabled={busy || !horse} aria-busy={busy} className="w-full md:w-auto md:justify-self-start">
        {busy ? t("lines.saving") : t("lines.save", { n: count })}
      </Button>
      <p className="text-[15px] text-muted">{t("lines.keeps")}</p>
    </div>
  );
}
