// Cattle and stock: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (pages, reads, routes) are in server.ts.
export { StockForm } from "./components/stock-form";
export { StockPicker, type PickAnimal } from "./components/stock-picker";
export { WordSelect } from "./components/word-select";
export { id, ids, say, text, whole, isUuid, type FormResult } from "./domain/form";
export { splitPairs, splitWords, animalName, byTag, isHere } from "./domain/words";
export { animalLine } from "./domain/pick";
export type { Animal, StockBarn } from "./domain/types";
export { manifest } from "./manifest";
