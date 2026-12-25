// One person answers once for an owner change, so their line can hold several shares: their own and through their businesses.
type Share = { party_profile_id: string | null; share_pct: number | string | null; joint_no_split: boolean };
export type ShareLine = Share & {
  party_user_id: string;
  other_shares: { profile_id: string | null; share_pct: number | null; joint_no_split: boolean }[] | null;
};

// The line, once for each share in it.
export function sharesIn<T extends ShareLine>(line: T): T[] {
  return [line, ...(line.other_shares ?? []).map((o) => ({ ...line, party_profile_id: o.profile_id, share_pct: o.share_pct, joint_no_split: o.joint_no_split }))];
}

// What the person would hold in all. Null when the owners are joint with no split.
export function totalShare(line: ShareLine): number | null {
  const known = sharesIn(line).flatMap((s) => (s.share_pct == null ? [] : [Number(s.share_pct)]));
  return known.length ? known.reduce((sum, pct) => sum + pct, 0) : null;
}
