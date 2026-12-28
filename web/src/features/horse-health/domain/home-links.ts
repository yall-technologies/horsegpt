import type { IconName } from "@core/ui/icons";

/** The parts of Horse Health, on its home page. */
export const HOME_LINKS: { href: string; title: string; open: string; body: string; icon: IconName }[] = [
  { href: "/health/medicine", title: "Medicine", open: "medicine", body: "Every plan, the next doses, refills, and days until clear to compete.", icon: "clock" },
  { href: "/health/shots", title: "Vaccines, deworming and Coggins", open: "vaccines", body: "What each horse has had, what's next, and egg counts.", icon: "check" },
  { href: "/health/papers", title: "Papers for the road", open: "papers", body: "Coggins and health certificates, checked against the state you're going to.", icon: "file" },
  { href: "/health/alerts", title: "Disease outbreak alerts", open: "disease outbreak alerts", body: "Reports near you, with the source and the day we last checked.", icon: "bell" },
  { href: "/health/first-aid", title: "First aid and when to call the vet", open: "first aid", body: "Short guides, a first-aid kit checklist and a printable emergency card, with links to the experts.", icon: "alert" },
  { href: "/health/laminitis", title: "Laminitis and metabolic risk", open: "laminitis", body: "A checklist, the Obel lameness grade, a daily foot log, a grazing risk helper, and a guide to EMS and Cushing's testing.", icon: "gauge" },
  { href: "/health/diseases", title: "Horse diseases to know", open: "horse diseases", body: "Signs, spread, vaccine and quarantine for nine diseases.", icon: "shield" },
  { href: "/health/asks", title: "Asks to see records", open: "asks", body: "Who asked to see your horses' records, and what you asked for.", icon: "invite" },
  { href: "/money", title: "Expenses and reports", open: "expenses", body: "What each horse costs, bills split between horses, and exports.", icon: "database" },
];
