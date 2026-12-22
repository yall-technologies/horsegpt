/** G4: dated owner-of-record history never overwrites current_owner. */
export type OwnerSnap = { currentOwner: string | null; history: { name: string; startedOn: string; endedOn: string | null }[] };

export function recordOwnerOfRecord(snap: OwnerSnap, name: string, startedOn: string): OwnerSnap {
  const closed = snap.history.map((row) => (row.endedOn ? row : { ...row, endedOn: startedOn }));
  return {
    currentOwner: snap.currentOwner,
    history: [...closed, { name, startedOn, endedOn: null }],
  };
}

export function setCurrentOwner(snap: OwnerSnap, name: string): OwnerSnap {
  return { ...snap, currentOwner: name };
}
