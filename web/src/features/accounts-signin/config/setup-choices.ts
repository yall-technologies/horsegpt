// Chip lists for the chat-style profile setup (from design-reset/directions/setup-questions.json).
import type { RoleKey, SectionKey } from "../domain/setup-types";

export const ROLE_INFO: { key: RoleKey; label: string; sub: string }[] = [
  { key: "rider", label: "Rider", sub: "I compete or ride" },
  { key: "trainer", label: "Trainer", sub: "I train horses or riders" },
  { key: "owner", label: "Horse owner", sub: "I own horses" },
  { key: "breeder", label: "Breeder", sub: "I breed or stand horses" },
  { key: "producer", label: "Event producer", sub: "I run events" },
  { key: "farm", label: "Farm or ranch", sub: "I have a place" },
  { key: "business", label: "Business", sub: "I serve horse people" },
  { key: "fan", label: "Fan", sub: "I follow the sport" },
];

export const EVENTS = [
  "Barrels", "Poles", "Breakaway", "Tie-down", "Team roping", "Goat tying", "Steer wrestling", "Bronc / bull riding",
  "Cutting", "Reining", "Reined cow horse", "Team penning / Ranch sorting", "Ranch riding / versatility", "English",
  "Trail / pleasure", "Other (type it)",
];

export const ASSOCIATIONS_BY_EVENT: Record<string, string[]> = {
  Barrels: ["NBHA", "WPRA", "AQHA", "APHA", "Local jackpots"],
  Poles: ["NBHA", "AQHA", "APHA", "Local jackpots"],
  Breakaway: ["WPRA", "Local jackpots"],
  "Tie-down": ["PRCA", "Local jackpots"],
  "Team roping": ["USTRC", "PRCA", "Local jackpots"],
  "Steer wrestling": ["PRCA"],
  "Bronc / bull riding": ["PRCA"],
  Cutting: ["NCHA", "AQHA"],
  Reining: ["NRHA", "AQHA", "APHA"],
  "Reined cow horse": ["NRCHA"],
  "Team penning / Ranch sorting": ["USTPA"],
  "Ranch riding / versatility": ["AQHA", "APHA"],
};
export const YOUTH_ASSOCIATIONS = ["NHSRA", "NLBRA"];
export const ALWAYS_ASSOCIATIONS = ["Other (type it)", "None yet"];

export const LEVELS: Record<string, { ask: string; chips: string[]; label: string }> = {
  NBHA: { ask: "Which NBHA division do you usually place in?", chips: ["1D", "2D", "3D", "4D", "Not sure yet"], label: "NBHA division" },
  WPRA: { ask: "WPRA: permit or card?", chips: ["Permit", "Pro card", "Not yet"], label: "WPRA permit or card" },
  AQHA: { ask: "Which AQHA division do you show in?", chips: ["Open", "Amateur", "Select", "Youth", "Not sure"], label: "AQHA division" },
  NRHA: { ask: "Which NRHA status?", chips: ["Professional", "Non Pro", "Youth", "Not sure"], label: "NRHA status" },
  NCHA: { ask: "Which NCHA status?", chips: ["Open", "Non-Pro", "Amateur", "Youth", "Not sure"], label: "NCHA status" },
  USTPA: { ask: "What's your USTPA rider rating?", chips: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Not rated yet"], label: "USTPA rating" },
  USTRC: { ask: "Do you head or heel? You can type your number too.", chips: ["Header", "Heeler", "Both"], label: "USTRC position" },
  PRCA: { ask: "PRCA: permit or card?", chips: ["Permit", "Card", "Not yet"], label: "PRCA permit or card" },
};

export const REGISTRIES = ["AQHA", "APHA", "ApHC", "Jockey Club", "Not registered", "Not sure", "Other (type it)"];
export const BUSINESS_TYPES = ["Vet", "Farrier", "Feed & hay", "Tack & western wear", "Hauling", "Photo / video", "Boarding", "Training facility", "Fencing", "Real estate", "Other (type it)"];

export const SECTION_LABEL: Record<SectionKey, string> = {
  you: "About you", riding: "Riding", farm: "Farm or ranch", horses: "Horses", breeding: "Breeding", training: "Training",
  events: "Events you run", business: "Business", fan: "Following",
};

export const SECTION_ICON: Record<SectionKey, "user" | "horse" | "farm" | "file" | "ribbon" | "calendar" | "heart"> = {
  you: "user", riding: "horse", farm: "farm", horses: "horse", breeding: "file", training: "ribbon", events: "calendar", business: "farm", fan: "heart",
};
