// Riding and training: server-only door (pages, layout, loaders).
import "server-only";

export { RideLayout } from "./pages/ride-layout";
export { RideHomePage, rideHomeMetadata } from "./pages/ride-home-page";
export { SessionPage, sessionMetadata } from "./pages/session-page";
export { BillingPage, billingMetadata } from "./pages/billing-page";
export { FitnessPage, fitnessMetadata } from "./pages/fitness-page";
export { GoalsPage, goalsMetadata } from "./pages/goals-page";
export { LogPage, logMetadata } from "./pages/log-page";
export { MorePage, moreMetadata } from "./pages/more-page";
export { PlansPage, plansMetadata } from "./pages/plans-page";
export { PlanPage, planMetadata } from "./pages/plan-page";
export { NewPlanPage, newPlanMetadata } from "./pages/new-plan-page";
export { ProgressPage, progressMetadata } from "./pages/progress-page";
export { RoutesPage, routesMetadata } from "./pages/routes-page";
export { SafetyPage, safetyMetadata } from "./pages/safety-page";
export { TrackPage, trackMetadata } from "./pages/track-page";
export { CoachingPage, coachingMetadata } from "./pages/coaching-page";
export { CoachingLogPage, coachingLogMetadata } from "./pages/coaching-log-page";

export { addLog, deleteLog } from "./data/ride-write";
export { addGoal, deleteGoal, listGoals, setGoalDone } from "./data/rider-goals";
export { addPlan, deletePlan } from "./data/plans";
