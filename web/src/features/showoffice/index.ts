// ShowOffice: public door.
export { manifest } from "./manifest";
export { OFFICE_LIMITS } from "./config/office-limits";
export { parseFlyerText, type FlyerDraft } from "./domain/flyer-import";
export { spacedDraw, drawHonorsGap, type DrawRider, type DrawSlot } from "./domain/spaced-draw";
export { officialWinner, markConflicts, type TimingHook } from "./domain/timing-winner";
export { splitPayouts, payoutSum, necStatus, divisionCuts, placeInDivision, type RunTime, type DivisionPay } from "./domain/payouts";
export { gateQrReady } from "./domain/gate-ready";
