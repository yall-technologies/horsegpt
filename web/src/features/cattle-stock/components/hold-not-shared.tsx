/** Said wherever a hold would show, when the member may not see some animals' medicine. */
export function HoldNotShared({ count }: { count: number }) {
  if (!count) return null;
  return <p className="text-muted">{count === 1 ? "The medicine records of 1 animal aren't shared with you, so a hold wouldn't show here. Ask the owner before it is sold." : `The medicine records of ${count.toLocaleString("en-US")} animals aren't shared with you, so a hold wouldn't show here. Ask the owner before they are sold.`}</p>;
}
