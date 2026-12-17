import { cx } from "@/components/ui";
import { initials } from "@/lib/people";

// Initials mark for a line on a People list: round for a person, a rounded square in the gold tone for a business,
// so the two read differently without relying on color (the shape changes too).
export function PartyMark({ name, kind, size = 40 }: { name: string; kind: "person" | "business"; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }}
      className={cx("grid shrink-0 place-items-center border text-[14px] font-bold",
        kind === "business" ? "rounded-[10px] border-gold-line bg-gold-soft text-gold-ink" : "rounded-full border-line bg-soft text-teal-dark")}>
      {initials(name)}
    </span>
  );
}
