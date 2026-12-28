/** A count in words with a line that shows its share. The words carry it; the line only helps the eye. */
export const Bar = ({ label, count, of }: { label: string; count: number; of: number }) => (
  <div className="grid gap-1">
    <p className="flex justify-between gap-3"><span>{label}</span><span className="num font-semibold">{count.toLocaleString("en-US")}</span></p>
    <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-soft"><div className="h-full bg-teal" style={{ width: `${of ? (count / of) * 100 : 0}%` }} /></div>
  </div>
);
