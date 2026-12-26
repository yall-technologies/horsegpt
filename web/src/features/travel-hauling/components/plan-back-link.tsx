import Link from "next/link";
import { Icon } from "@core/ui";

export function PlanBackLink({ href, label }: { href: string; label: string }) {
  return <div><Link href={href} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />{label}</Link></div>;
}
