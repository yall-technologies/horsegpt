

export const clip = (v: FormDataEntryValue | null, n: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, n) : null;
};

export const SEXES = ["mare", "stallion", "gelding", "filly", "colt", "unknown"];


// ---------- Owner tools on a horse page: edit details, photo, files ----------
// All writes go through the member's own session, so the database rules decide who may change what:
// animals_update lets the owner and anyone the owners gave "Can edit"; uploads rows belong to whoever added them.

export const UUID = /^[0-9a-f-]{36}$/i;
