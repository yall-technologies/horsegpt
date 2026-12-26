/** A cost that belongs to a record goes out only when that record came back and isn't kept to its owner. One the reader can't see counts as kept. */
export const keptCost = (recordId: string | null, record: { only_me: boolean } | null | undefined) => Boolean(recordId) && record?.only_me !== false;
