/** Shown to the farm he stands at in place of a form only his owner or manager can save. */
export function DeskNotYours({ what }: { what: string }) {
  return <p className="rounded-[16px] border border-line bg-card p-4 md:p-5">Only his owner or manager can change {what}. Ask them to update it.</p>;
}
