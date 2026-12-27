export type Loss = {
  id: string; barnId: string | null; ownerId: string; programId: string | null; kind: string; cause: string; day: string; until: string | null; what: string; horseId: string | null; howMany: number | null; weightLb: number | null;
  worthCents: number | null; place: string | null; witness: string | null; toldOn: string | null; notes: string | null;
};
export type LossPhoto = { id: string; name: string; url: string | null };
/** The list with a loss's own saved pick kept in it, so changing the loss doesn't clear a horse that was sold or a program that was switched off. */
export const keepPick = (list: { id: string; name: string }[], id: string | null, name: string) => (id && !list.some((x) => x.id === id) ? [...list, { id, name }] : list);
export const worthOf = (list: readonly Pick<Loss, "worthCents">[]) => list.reduce((sum, l) => sum + (l.worthCents ?? 0), 0);
