import type { IconName } from "@core/ui/icons";

// The things people start most, one tap away: the + menu on laptops and the top row of the Apps sheet on phones.
export const QUICK_ACTIONS: ReadonlyArray<{ href: string; label: string; icon: IconName }> = [
  { href: "/feed/new", label: "New post", icon: "pencil" },
  { href: "/uploads", label: "Scan papers", icon: "doc" },
  { href: "/care", label: "Log care", icon: "shield" },
  { href: "/events/import", label: "Add event", icon: "flag" },
];
