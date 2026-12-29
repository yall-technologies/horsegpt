// The words a member sees while an answer is being made. Every step and every lookup has its own name, so the screen
// always says what is happening (tests/unit/lookup-names.test.mjs fails when a new lookup has none).
export const SENT = "Reading your question";
/** Steps the server names before and between AI calls. */
export const STAGES: Record<string, string> = {
  records: "Checking your horses and HorseGPT's records",
  thinking: "Working out your answer",
  reading: "Reading what I found",
  checking: "Checking the answer against the facts",
};

const LOOKUPS: Record<string, string> = {
  saved_facts: "Checking HorseGPT's saved research",
  web_search: "Searching the web",
  search_horses: "Looking up the horse registry",
  horse_pedigree: "Reading the pedigree",
  explain_pedigree: "Reading the pedigree",
  horse_foals: "Finding foals",
  horse_timeline: "Reading the horse's story",
  search_app_horses: "Looking up horse pages",
  search_member_pages: "Searching member pages",
  search_marketplace: "Looking through the ads",
  search_rules_and_results: "Checking rulebooks and results",
  search_published_results: "Looking up show results",
  standings: "Looking up the standings",
  find_past_events: "Looking up past events",
  event_placings: "Reading the placings",
  sire_progeny: "Looking up a sire's offspring",
  sales_and_payouts: "Looking up sale prices and payouts",
  find_events: "Finding events",
  find_show: "Finding shows you can enter",
  find_pattern: "Finding the pattern",
  my_horses: "Looking at your horses",
  my_draw: "Looking up your draw",
  open_shifts: "Finding open shifts",
  my_season: "Looking up your season",
  my_race_picks: "Looking at your race picks",
  race_list: "Looking up races",
  race_look: "Reading the race card",
  chance_of_check: "Working out the chances",
  horse_calculator: "Doing the math",
  practice_test: "Getting the practice test",
  lesson_steps: "Finding the lesson",
  open_feature: "Finding the right screen",
  horse_screen: "Finding the right screen",
  prepare_entry: "Filling in the entry",
  prepare_nomination: "Filling in the nomination",
  result_form: "Filling in the result",
  quick_log: "Filling in your note",
};
/** Everything else the AI can call is an action for the member, such as adding a reminder. */
export const ACTION = "Getting that ready for you";

export const stageName = (name: string): string => STAGES[name] ?? STAGES.thinking!;
export const lookupName = (tool: string): string => LOOKUPS[tool] ?? ACTION;
