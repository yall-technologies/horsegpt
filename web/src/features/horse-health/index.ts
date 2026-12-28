// Horse health: public door, safe to import anywhere (also from screens that run on the phone).
export { manifest } from "./manifest";
export { NotesBox, OnlyMeBox, RecordBoxes } from "./components/record-boxes";
export { NO_FILTER, findRecords, isFiltering, toFilter, type RecordFilter } from "./domain/find-records";
export type { BodySpot, HealthLists } from "./domain/lists";
export { boxesOf, filledBoxes, readBoxes } from "./domain/read-boxes";
