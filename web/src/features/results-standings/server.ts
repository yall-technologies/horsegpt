// Results and standings (StatBook): server-only door (screens, published results reads, member results, sport results review).
import "server-only";

export { AddResultsPage, addResultsMetadata } from "./screens/add-results-page";
export { DisciplinesPage, disciplinesMetadata } from "./screens/disciplines-page";
export { EventResultsPage, eventResultsMetadata } from "./screens/event-page";
export { FindResultsPage, findResultsMetadata } from "./screens/find-page";
export { HorseResultsPage, horseResultsMetadata } from "./screens/horse-page";
export { ResultsPage, resultsMetadata } from "./screens/results-home-page";
export { RiderResultsPage, riderResultsMetadata } from "./screens/rider-page";
export { SportResultsPage, sportResultsMetadata } from "./screens/sports-page";
export { StandingsPage, standingsMetadata } from "./screens/standings-page";
export { ResultHistoryPage, totalsOf } from "./components/history";
export { NominationList, DeadlineList } from "./components/nominations";
export {
  findResults, resultsFor, findEvents, getEvent, eventExtra, eventPlacings, standingsBoards, standings, wpraRiderSeasons, prcaRiderSeasons,
  prcaBoardSums, disciplines, findPrograms, programItems, findSales, sireProgeny, incentivePayouts,
} from "./data/published-read";
export { findExistingResults, myResultsByHorse, resultsForRecord, addResults, confirmResults, listEvents } from "./data/member-results";
export {
  submitSportResult, mySportResults, reviewedSportResults, sportResultCounts, sportResultQueue, decideSportResult, disputeSportResult, appealSportResult,
  type Loaded as SportLoaded, type Done as SportDone, type SubmitInput as SportSubmitInput,
} from "./data/sport-results";
// StatBook Phase 3 screens (W14-W51).
export { ReviewPage, reviewMetadata } from "./screens/review-page";
export { CoveragePage, coverageMetadata } from "./screens/coverage-page";
export { MySeasonPage, mySeasonMetadata } from "./screens/my-season-page";
export { FollowingPage, followingMetadata } from "./screens/following-page";
export { GamesPage, gamesMetadata } from "./screens/games-page";
export { ChallengesPage, challengesMetadata } from "./screens/challenges-page";
export { ArenasPage, arenasMetadata } from "./screens/arenas-page";
export { StudioPage, studioMetadata } from "./screens/studio-page";
export { PublicEventPage, publicEventMetadata } from "./screens/public-event-page";
export { resultsRules, type Rules } from "./data/rules";
export { aiResults } from "./data/ai-reads";
export { LeadersPage, leadersMetadata } from "./screens/leaders-page";
export { ComparePage, compareMetadata } from "./screens/compare-page";
export { LiveBoardPage, liveBoardMetadata } from "./screens/live-board-page";
export { EventDayPage, eventDayMetadata } from "./screens/event-day-page";
export { ArenaStatusPage, arenaStatusMetadata } from "./screens/arena-status-page";
export { ScorecardPage, scorecardMetadata } from "./screens/scorecard-page";
export { RunMediaPage, runMediaMetadata } from "./screens/run-media-page";
export { JudgePage, judgeMetadata } from "./screens/judge-page";
export { resultsCronGet } from "./services/results-cron-route";
export { shareCardGet } from "./services/share-card-route";
export { BriefPage, briefMetadata } from "./screens/brief-page";
export { PointsPage, pointsMetadata } from "./screens/points-page";
export { PlanPage, planMetadata } from "./screens/plan-page";
