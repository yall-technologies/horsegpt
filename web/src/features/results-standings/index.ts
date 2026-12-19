// Results and standings (StatBook): public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (screens, published results reads, member results, review queue) are in server.ts.
export { usd, count, day, historyHref, eventHref, param, SRC_LABEL, isRepeat, timeOrScore } from "./components/format";
export { LiveSearch } from "./components/live-search";
export { MoneyCell } from "./components/money-cell";
export { ProgenyList } from "./components/progeny-list";
export { ResultsTabs } from "./components/results-tabs";
export { SportResultSummary } from "./components/sport-result-summary";
export { isSrc, isKind, prcaGapLabel, PRCA_EVENT, boardLabel, placeLabel } from "./domain/labels";
export type {
  Src, Kind, Loaded, FindHit, ResultLine, EventHit, EventHead, Placing, Board, Standing, WpraSeason, PrcaSeason, PrcaSum, Discipline, Program,
  ProgramItem, Sale, Progeny, Payout, EventExtra,
} from "./domain/published-types";
export { eventStatus, groupByHorse, runTime, type EventCard, type EventStatus, type HorseResults } from "./domain/results-core";
export type { SportResult, SportLog } from "./domain/sport-types";
export { uploadSports, isUploadSport, sportLabel, STATUS_WORDS, isHttpUrl, type UploadSport, type UploadSportId, type SportResultStatus } from "./domain/sport-results-core";
export {
  TIMING_MAX_ROWS, fieldFor, readTime, parseTiming, placeRows, secondsText,
  type TimingField, type TimingFormat, type NoTimeCode, type TimingRow, type TimingParse,
} from "./domain/timing-parse";
export { nameKey, matchRow, type EntryForMatch, type RowMatch } from "./domain/timing-match";
export { manifest } from "./manifest";
export { chanceOfPlacing, chanceWords, type Chance } from "./domain/chances";
export { oneLinePerRun } from "./domain/one-line-per-run";
export { movement, moveWords, type Moved } from "./domain/movement";
