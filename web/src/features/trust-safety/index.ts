// Trust, Privacy and Legal: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (the pages) are in server.ts.
export { LEGAL_GROUPS, LEGAL_PAGES, LEGAL_UPDATED, legalPage, type LegalPage } from "./config/legal-pages";
export { REASON_LABEL, REPORT_REASONS, type ReportKind, type ReportReason } from "./config/report-reasons";
export {
  AGE_GROUPS, CORRECTION_TYPES, PRIVACY_TYPES, RELATIONS, checkRequest, isAgeGroup, mailtoFallback,
  type AgeGroup, type PrivacyType, type RequestKind,
} from "./domain/legal-requests";
export { MUTE_KIND_LABEL, isMuteKind, type MuteKind } from "./config/mute-kinds";
export { safeBack } from "./domain/safe-back";
export type { ReportState } from "./domain/report-state";
export { reportItem } from "./actions/report-item";
export { blockMember } from "./actions/block-member";
export { unblockMember } from "./actions/unblock-member";
export { sendLegalRequest } from "./actions/send-legal-request";
export { BlockButton } from "./components/block-button";
export { LegalRequestForm } from "./components/legal-request-form";
export { LegalText } from "./components/legal-text";
export { MutedFold } from "./components/muted-fold";
export { ScamWarning } from "./components/scam-warning";
export { ReportForm } from "./components/report-form";
export { manifest } from "./manifest";
