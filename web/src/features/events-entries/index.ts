// ShowDay: public door, safe to import anywhere (also from screens that run on the phone).
export { manifest } from "./manifest";
export { SHOWDAY_LIMITS, SHOWDAY_SETTING_KEYS } from "./config/showday-limits";
export { cogginsReady, entryReady, type CertEdge } from "./domain/coggins-ready";
export { attachPapers, cartReplay, packetQr, multiHorseCart, type CartHorse, type CartPaper } from "./domain/entry-cart";
export { queueOffline, offlinePill, markSynced, type OutboxRow } from "./domain/offline-outbox";
export { isMineInDraw, myDraws } from "./domain/riders-ahead";
export { ageWords } from "./domain/entry-lines";
export type { CardFee, Owes } from "./domain/event-payment";
export { readClassRules, readEventRules } from "./domain/entry-rules";
export { ClassRuleFields, EventRuleFields } from "./components/entry-rule-fields";
