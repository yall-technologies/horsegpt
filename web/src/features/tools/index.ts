// Tools (calculators, run timer, arena designer, print pages): public door, safe to import anywhere, also on the phone.
// Server-only parts (pages, loaders) are in server.ts.
export { manifest } from "./manifest";
export { TOOLS_DEFAULTS, type ToolsRules } from "./config/tools-defaults";
export { weightTapeLb, weightTapeFromCm } from "./domain/weight";
export { feedPerDay, waterGallons, dewormerDose } from "./domain/feed";
export { heightAll } from "./domain/height";
export { foalingDates, isYmdDate } from "./domain/foaling";
export { footingUS, tonsPerYd3 } from "./domain/footing";
export { strideCount } from "./domain/strides";
export { barrelPayout, usd, ord } from "./domain/payout";
export { PATTERNS, formatMs, parseTime, patternOf, segmentsFromMarks, splitLabel, type PatternKey } from "./domain/runs";
export { PRACTICE_TESTS, testBySlug } from "./domain/dressage";
export { UnitsSwitch } from "./components/units-switch";
export { useToolAction } from "./components/use-tool-action";
export { saveRunAction } from "./actions/save-run";
export { DownloadQr, QrSvg } from "./components/qr";
export { PrintStyles } from "./components/print-styles";
