import "server-only";
import type { Action } from "./chat-types";


// Features the chat can open. Keep in step with the app's navigation.
export const FEATURES: Record<string, Action> = {
  horse_search: { label: "Look up a horse", href: "/horses" },
  profiles: { label: "Browse farms, riders and events", href: "/profiles" },
  new_profile: { label: "Make a page", href: "/profiles/new" },
  invite: { label: "Invite someone", href: "/invite" },
  account: { label: "Your profile", href: "/account" },
  your_data: { label: "Your data: download or delete", href: "/support/data" },
  reports_and_blocks: { label: "Reports and blocks", href: "/safety" },
  plans: { label: "Plans and billing", href: "/plans" },
  contact_support: { label: "Contact support", href: "/support/new" },
  help: { label: "Open Help", href: "/help" },
  rulebooks: { label: "Open the official rulebooks", href: "/rules" },
  medication_rules: { label: "Medication rules by association", href: "/rules/medication" },
  show_patterns: { label: "Show patterns and practice", href: "/rules/patterns" },
  // Riding and training
  ride_track: { label: "Track a ride", href: "/ride/track" },
  ride_log: { label: "Ride log", href: "/ride/log" },
  ride_progress: { label: "Ride progress", href: "/ride/progress" },
  ride_goals: { label: "Riding goals", href: "/ride/goals" },
  ride_plans: { label: "Training plans", href: "/ride/plans" },
  ride_safety: { label: "Ride safety check-in", href: "/ride/safety" },
  // Tools
  tools: { label: "Tools and calculators", href: "/tools" },
  run_timer: { label: "Run timer", href: "/tools/timer" },
  run_log: { label: "Run log and analysis", href: "/tools/runs" },
  strides: { label: "Course walk and strides", href: "/tools/strides" },
  arena_designer: { label: "Arena and course designer", href: "/arena" },
  qr_codes: { label: "QR codes", href: "/tools/qr" },
  emergency_contacts: { label: "Emergency contacts", href: "/tools/emergency" },
  stall_card: { label: "Stall card", href: "/tools/stall-card" },
  dressage_tests: { label: "Dressage practice tests", href: "/tools/dressage" },
  // Travel
  travel: { label: "Travel with your horse", href: "/travel" },
  haul_planner: { label: "Haul planner", href: "/travel/haul" },
  roadside_help: { label: "Roadside help", href: "/travel/roadside" },
  overnight_stops: { label: "Overnight horse stops", href: "/travel/stops" },
  // Connect
  import_timing: { label: "Import run times", href: "/connect/import" },
  cameras: { label: "Connect cameras", href: "/connect/cameras" },
  // Video and photo feedback
  video_ride: { label: "Ride or run video feedback", href: "/video/new/ride" },
  video_gait: { label: "Gait video check", href: "/video/new/gait" },
  video_hoof: { label: "Hoof photo check", href: "/video/new/hoof" },
  video_saddle: { label: "Saddle fit photos", href: "/video/new/saddle" },
  video_body_condition: { label: "Body condition photos", href: "/video/new/body_condition" },
  video_identify: { label: "Identify a horse from a photo", href: "/video/identify" },
};


export const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
