import { dueTone } from "@/lib/care-dates";
import { Icon, type IconName } from "@core/ui/icons";

const SAY: Record<ReturnType<typeof dueTone>, { word: string; icon: IconName; className: string }> = {
  overdue: { word: "Overdue", icon: "alert", className: "text-error" }, soon: { word: "Due soon", icon: "clock", className: "text-gold-ink" }, ok: { word: "OK", icon: "check", className: "text-ok" },
};

/** Overdue, due soon or OK, by the number of days Admin set for this kind of care. */
export function DueWord({ on, today, soonDays }: { on: string | null; today: string; soonDays: number }) {
  if (!on) return <span className="text-muted">Not scheduled</span>;
  const { word, icon, className } = SAY[dueTone(on, today, soonDays)];
  return <span className={`inline-flex items-center gap-1.5 font-semibold ${className}`}><Icon name={icon} size={18} />{word}</span>;
}
