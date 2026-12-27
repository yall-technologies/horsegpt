import "server-only";
import { addHorseAction } from "./add-horse";
import { logCareAction } from "./log-care";
import { logVitalsAction } from "./log-vitals";
import { addReminderAction } from "./add-reminder";
import { addExpenseAction } from "./add-expense";
import { logRideAction } from "./log-ride";
import { addGoalAction } from "./add-goal";
import { enterShowAction } from "./enter-show";
import { postListingAction } from "./post-listing";
import { addCalendarItemAction } from "./add-calendar-item";
import { moveCalendarItemAction } from "./move-calendar-item";
import { markItemDoneAction } from "./mark-item-done";
import { updateHorseAction } from "./update-horse";
import { markGoalMetAction } from "./mark-goal-met";
import { saveMarketSearchAction } from "./save-market-search";
import { setAdStatusAction } from "./set-ad-status";
import { addTrainingPlanAction } from "./add-training-plan";
import { addStockAction } from "./add-stock";
import { logStockUseAction } from "./log-stock-use";
import { addMilestoneAction } from "./add-milestone";
import { writeHorseStoryAction } from "./write-horse-story";
import { shareHorseCardAction } from "./share-horse-card";
import { reportHorseMissingAction } from "./report-horse-missing";
import { followHorseAction } from "./follow-horse";
import { startClaimClockAction } from "./start-claim-clock";

// Everything the member's AI can do in HorseGPT, one file per action in this folder. Each one calls the same
// data functions the app's own screens use, with the member's own sign-in, so row security decides what they may touch.
// To add an action: add a file here (spec + input + run + undo) and list it below. Inventory: agent-inventory.psv.
import type { AnyAgentAction } from "./types";
export type { Ctx, Done, AgentAction, AnyAgentAction } from "./types";
export { ALREADY_GONE } from "./kit";

export const AGENT_ACTIONS = {
  add_horse: addHorseAction,
  log_care: logCareAction,
  log_vitals: logVitalsAction,
  add_reminder: addReminderAction,
  add_expense: addExpenseAction,
  log_ride: logRideAction,
  add_goal: addGoalAction,
  enter_show: enterShowAction,
  post_listing: postListingAction,
  add_calendar_item: addCalendarItemAction,
  move_calendar_item: moveCalendarItemAction,
  mark_item_done: markItemDoneAction,
  update_horse: updateHorseAction,
  mark_goal_met: markGoalMetAction,
  save_market_search: saveMarketSearchAction,
  set_ad_status: setAdStatusAction,
  add_training_plan: addTrainingPlanAction,
  add_stock: addStockAction,
  log_stock_use: logStockUseAction,
  add_milestone: addMilestoneAction,
  write_horse_story: writeHorseStoryAction,
  share_horse_card: shareHorseCardAction,
  report_horse_missing: reportHorseMissingAction,
  follow_horse: followHorseAction,
  start_claim_clock: startClaimClockAction,
} satisfies Record<string, AnyAgentAction>;

export type AgentKey = keyof typeof AGENT_ACTIONS;
/** What the AI hears of only once Admin has switched it on: actions that say so, and the insurance lookup. */
export const STARTS_OFF: string[] = [...Object.values<AnyAgentAction>(AGENT_ACTIONS).filter((a) => a.startsOff).map((a) => a.key), "my_insurance"];
export const isAgentKey = (k: string): k is AgentKey => k in AGENT_ACTIONS;
