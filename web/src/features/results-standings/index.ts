// StatBook: public door.
export { manifest } from "./manifest";
export { STATBOOK_LIMITS } from "./config/statbook-limits";
export { moneyFingerprint, countMoneyOnce, type MoneyRow } from "./domain/money-once";
export { rememberName, lookupBarnName, oneMatchScore, undoName, type NameAlias } from "./domain/name-memory";
export { biologicalVeto, bear1989Bug, publicBadge, memberFirstOpen, type HorseRecord } from "./domain/match-veto";
export { dedupeCrossOrg, moneyCountInvariant, type OrgRun } from "./domain/run-dedupe";
export { coverageFor, townlessHold, holdBucket, type CoverageRow, type HoldRow } from "./domain/coverage-hold";
export { confirmResult, flagOrAppeal, nonRegisteredMatch } from "./domain/verify-layer";
export { simulateSidepotEarnings } from "./domain/earn-sim";
export { equistatCascade, type CascadeInput, type CascadeProof } from "./domain/equistat-cascade";
export { closePriorEdge, activeEdge, type TemporalEdge } from "./domain/temporal-edge";
export { openResultsPath } from "./domain/open-pages";
