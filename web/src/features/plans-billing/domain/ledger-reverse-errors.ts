// What an admin reads when a sale can't be undone. The database decides; this only words its answer.
const REASONS: Readonly<Record<string, { status: number; message: string }>> = {
  HG_NOT_FOUND: { status: 404, message: "No ledger entry has that ID." },
  "invalid input syntax for type uuid": { status: 400, message: "That isn't a ledger entry ID." },
  HG_ALREADY_REVERSED: { status: 409, message: "This sale was already reversed." },
  HG_IS_REVERSAL: { status: 409, message: "This entry is itself a reversal, so it can't be reversed." },
};
const UNKNOWN = { status: 500, message: "The reversal didn't go through. Nothing was changed." };

export function ledgerReverseError(raw: string) {
  const code = Object.keys(REASONS).find((key) => raw.startsWith(key));
  return code ? REASONS[code]! : UNKNOWN;
}
