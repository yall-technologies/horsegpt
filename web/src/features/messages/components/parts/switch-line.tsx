/** One on/off line with its reason underneath. */
export function SwitchLine({ name, label, why, on }: { name: string; label: string; why?: string; on: boolean }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line bg-card px-4 py-3">
      <input type="checkbox" name={name} defaultChecked={on} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-teal)]" />
      <span className="grid gap-0.5"><span className="font-semibold">{label}</span>{why ? <span className="text-[15px] text-muted">{why}</span> : null}</span>
    </label>
  );
}
