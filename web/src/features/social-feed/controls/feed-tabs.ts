// The feed tabs, in the member's pinned order first (W33). Shared by the feed page and the feed settings page.
export const FEED_TABS = [
  { key: "following", label: "Following", href: "/feed" },
  { key: "for_you", label: "For you", href: "/feed?show=for_you" },
  { key: "nearby", label: "Nearby", href: "/feed?show=nearby" },
  { key: "friends", label: "Friends", href: "/feed?show=friends" },
  { key: "favorites", label: "Favorites", href: "/feed?show=favorites" },
  { key: "tags", label: "Tags", href: "/feed?show=tags" },
  { key: "everyone", label: "Everyone", href: "/feed?show=everyone" },
];
export function orderedTabs(pinned: string[]) {
  const rank = (k: string) => { const i = pinned.indexOf(k); return i < 0 ? pinned.length + FEED_TABS.findIndex((t) => t.key === k) : i; };
  return [...FEED_TABS].sort((a, b) => rank(a.key) - rank(b.key));
}
