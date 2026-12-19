import { cx } from "@/components/ui";

export function Progress({ total, position }: { total: number; position: number }) {
  return (
    <span aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={cx("h-1.5 w-6 rounded-full", i + 1 < position ? "bg-teal" : i + 1 === position ? "bg-gold" : "bg-line")} />
      ))}
    </span>
  );
}
