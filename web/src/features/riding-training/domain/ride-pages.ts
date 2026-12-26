import type { RideSwitches } from "./ride-rules";

export type RidePage = { href: string; label: string; about: string; need?: keyof RideSwitches; tab?: boolean };

/** Every riding page, in menu order. tab: in the row across the top; the rest are on More. need: the switch that hides it. */
export const RIDE_PAGES: readonly RidePage[] = [
  { href: "/ride", label: "Ride", about: "Your week, your last rides and what is planned today.", tab: true },
  { href: "/ride/track", label: "Track", about: "Track a ride with your phone's GPS.", need: "tracking", tab: true },
  { href: "/ride/log", label: "Log", about: "Write down a ride, lesson, workout or rest day.", tab: true },
  { href: "/ride/goals", label: "Goals", about: "What you and your horses are working toward.", tab: true },
  { href: "/ride/plans", label: "Plans", about: "Weekly training plans for a horse or for you.", tab: true },
  { href: "/ride/progress", label: "Progress", about: "Miles, records, badges, streaks and charts.", tab: true },
  { href: "/ride/summary", label: "Summary", about: "Your week and your year in the saddle.", need: "summaries" },
  { href: "/ride/day", label: "My day", about: "Track the whole day once, then sort it into rides.", need: "allDay" },
  { href: "/ride/arena", label: "Arena", about: "Mark your barrels or poles and see the path of each run.", need: "markers" },
  { href: "/ride/drills", label: "Drills", about: "Drills found in your rides, and ones riders have named.", need: "markers" },
  { href: "/ride/exercises", label: "Exercises", about: "Groundwork, flat work and speed work with steps. Add your own." },
  { href: "/ride/sessions", label: "Timed sessions", about: "Walk, trot and lope sets, called out while you ride.", need: "sessions" },
  { href: "/ride/routes", label: "Routes", about: "Save, draw and follow routes." },
  { href: "/ride/trails", label: "Trail reports", about: "Mud, high water, downed trees: what riders found.", need: "trailReports" },
  { href: "/ride/feed", label: "Others' rides", about: "Rides members shared. Say well done.", need: "social" },
  { href: "/ride/challenges", label: "Challenges", about: "Ride with others toward the same number.", need: "challenges" },
  { href: "/ride/fitness", label: "Fitness", about: "Your horse's workload and your own workouts." },
  { href: "/coaching", label: "Coaching", about: "Share a video and talk it through with a coach." },
  { href: "/ride/safety", label: "Safety", about: "Check in before riding alone, and share where you are." },
  { href: "/ride/devices", label: "Straps and tags", about: "Heart-rate straps, and tags that show which horse is which.", need: "sensors" },
  { href: "/lesson-horses", label: "Lesson horses", about: "How much each lesson horse has worked." },
  { href: "/ride/billing", label: "Billing", about: "Rides you do for other people, added up." },
  { href: "/ride/settings", label: "Settings", about: "Who sees your rides, rest days, spoken updates, a hidden zone." },
];

export const ridePagesOn = (on: RideSwitches) => RIDE_PAGES.filter((p) => !p.need || on[p.need]);
/** The page a path belongs to: the longest address that starts it. */
export const ridePageOf = (path: string) => RIDE_PAGES.filter((p) => p.href !== "/ride" && (path === p.href || path.startsWith(`${p.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "/ride";
