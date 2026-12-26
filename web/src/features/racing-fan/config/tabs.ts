export const TABS = [
  { key: "races", label: "Races", href: "/race-picks" },
  { key: "shows", label: "Shows", href: "/race-picks/shows" },
  { key: "leaders", label: "Leaders", href: "/race-picks/leaders" },
  { key: "leagues", label: "Leagues", href: "/race-picks/leagues" },
  { key: "me", label: "My game", href: "/race-picks/me" },
] as const;
export type TabKey = (typeof TABS)[number]["key"];
