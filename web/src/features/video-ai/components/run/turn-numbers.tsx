import type { TurnNumbers } from "../../domain/run-types";

const words = (t: TurnNumbers) => [
  t.pocket_ft !== undefined && `pocket about ${t.pocket_ft} feet`,
  t.strides !== undefined && `${t.strides} strides`,
  t.lead && `${t.lead} lead`,
  t.entry_deg !== undefined && `entry angle about ${t.entry_deg} degrees`,
  t.lean_deg !== undefined && `lean about ${t.lean_deg} degrees`,
].filter(Boolean).join(", ");

/** Numbers a person measured on the paused picture. */
export function TurnNumbersList({ turns, turnWord }: { turns: TurnNumbers[]; turnWord: string }) {
  const shown = turns.map((t) => ({ turn: t.turn, text: words(t) })).filter((t) => t.text).sort((a, b) => a.turn - b.turn);
  if (!shown.length) return null;
  return (
    <div>
      <h3 className="text-[17px]">Turn estimates, measured by hand</h3>
      <ul className="grid gap-1">{shown.map((t) => <li key={t.turn}><span className="font-semibold">{turnWord} {t.turn}:</span> {t.text}</li>)}</ul>
      <p className="text-[14px] text-muted">These are estimates taken from the picture.</p>
    </div>
  );
}
