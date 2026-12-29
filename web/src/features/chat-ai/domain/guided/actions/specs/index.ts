// The actions chat can fill, easiest first. A key must match its file in config/agent-actions.
import type { Spec } from "../spec.ts";
import { addCalendarItem } from "./add-calendar-item.ts";
import { addExpense } from "./add-expense.ts";
import { addGoal } from "./add-goal.ts";
import { addHorse } from "./add-horse.ts";
import { addMilestone } from "./add-milestone.ts";
import { addReminder } from "./add-reminder.ts";
import { addStock } from "./add-stock.ts";
import { addTrainingPlan } from "./add-training-plan.ts";
import { enterShow } from "./enter-show.ts";
import { followHorse } from "./follow-horse.ts";
import { logCare } from "./log-care.ts";
import { logRide } from "./log-ride.ts";
import { logStockUse } from "./log-stock-use.ts";
import { logVitals } from "./log-vitals.ts";
import { markGoalMet } from "./mark-goal-met.ts";
import { markItemDone } from "./mark-item-done.ts";
import { moveCalendarItem } from "./move-calendar-item.ts";
import { postListing } from "./post-listing.ts";
import { reportHorseMissing } from "./report-horse-missing.ts";
import { saveMarketSearch } from "./save-market-search.ts";
import { setAdStatus } from "./set-ad-status.ts";
import { shareHorseCard } from "./share-horse-card.ts";
import { updateHorse } from "./update-horse.ts";
import { writeHorseStory } from "./write-horse-story.ts";

export const SPECS: Spec[] = [
  logCare, logVitals, logRide, addExpense, addReminder, markItemDone, moveCalendarItem, addGoal, markGoalMet, addHorse,
  updateHorse, addStock, logStockUse, setAdStatus, saveMarketSearch, addCalendarItem, followHorse, reportHorseMissing,
  shareHorseCard, addMilestone, enterShow, postListing, addTrainingPlan, writeHorseStory,
];
