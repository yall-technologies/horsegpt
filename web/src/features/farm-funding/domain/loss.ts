export type Loss = {
  id: string; barnId: string | null; ownerId: string; programId: string | null; kind: string; cause: string; day: string; until: string | null; what: string; horseId: string | null; howMany: number | null; weightLb: number | null;
  worthCents: number | null; place: string | null; witness: string | null; toldOn: string | null; notes: string | null;
};
export type LossPhoto = { id: string; name: string; url: string | null };
export const worthOf = (list: readonly Pick<Loss, "worthCents">[]) => list.reduce((sum, l) => sum + (l.worthCents ?? 0), 0);
