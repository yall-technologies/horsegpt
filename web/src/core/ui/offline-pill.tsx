export function OfflinePill({ pending }: { pending: boolean }) {
  if (!pending) return null;
  return <p className="rounded-[12px] bg-soft px-3 py-2 text-[14px] text-ink">Saved on phone — will sync</p>;
}
