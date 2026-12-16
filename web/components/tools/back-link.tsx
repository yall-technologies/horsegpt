import Link from "next/link";
import { Icon } from "@/components/ui/icons";

// "Back to Tools" at the top of every tool page.
export function BackLink({ href = "/tools", label = "All tools" }: { href?: string; label?: string }) {
  return (
    <Link href={href} data-noprint className="-ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-[15px] font-semibold text-muted no-underline hover:text-ink">
      <Icon name="send" size={18} className="-rotate-90" />{label}
    </Link>
  );
}
