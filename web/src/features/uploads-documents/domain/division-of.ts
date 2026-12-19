

// "BROP4D" -> "4D"; restricts "FT1D" -> futurity 1D.
export function divisionOf(p: { code: string | null; restricts: string | null }): string | null {
  const r = p.restricts ?? "";
  const d = /(\d)D\b/.exec(r)?.[1] ?? /(\d)D$/.exec(p.code ?? "")?.[1];
  const tags = [/FT/.test(r) ? "Futurity" : null, /S9/.test(r) ? "Slot" : null, /02/.test(r) ? "Sire incentive" : null].filter(Boolean);
  const div = d ? `${d}D` : null;
  return [div, ...tags].filter(Boolean).join(" · ") || null;
}
