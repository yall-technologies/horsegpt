// The reasons horsegpt.listing_reports takes, in words a member picks from.
export const REPORT_REASONS = [
  ["scam", "It looks like a scam"],
  ["not_theirs", "The seller does not own it"],
  ["wrong_facts", "The facts in the ad are wrong"],
  ["already_sold", "It has already sold"],
  ["welfare", "I am worried about an animal's care"],
  ["not_allowed", "It should not be for sale here"],
  ["other", "Something else"],
] as const;
export const isReportReason = (v: string) => REPORT_REASONS.some(([k]) => k === v);
