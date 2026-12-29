// Uploads and documents: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (pages, routes, the reader, stored files) are in server.ts.
export { SOURCE, dollars, type ResultRow, type ExistingResult, type SourceTag } from "./domain/extract-core";
export { fileKindLabel, HORSE_FILE_KINDS } from "./domain/horse-files";
export { draftFromFlyer, type DraftFromFlyer } from "./domain/flyer";
export { TrustChip, TrustLegendLink, RecordStatusTag } from "./components/records/trust-chip";
export { parseLinks, type LinkRef } from "./domain/links";
export { LinkEditor, LinkChips, LinkPicker } from "./components/links/link-picker";
export { EventCardView, ResultHistory } from "./components/records";
export { cogginsAnswer, whyNotReady, COGGINS_WHY, type CogginsAnswer } from "./domain/coggins-answer";
export { CALL_VET, NO_DATE, WONT_OPEN } from "./domain/paper-filing";
export { gateCoggins, checkCoggins, COGGINS_TASK, CogginsReading, formFromReading, type CogginsForm } from "./domain/coggins-scan";
export { heicToJpeg } from "./domain/heic-client";
export { UploadSession, type SessionReady } from "./components/uploads/upload-session";
export { type ReviewState } from "./components/uploads/upload-review";
export { AddsBar, AddsPanel } from "./components/uploads/adds-panel";
export { ReviewProgress } from "./components/uploads/progress";
export { cropPhoto, rotatePhoto, CROP_LABEL, type CropShape } from "./domain/photo-tools";
export { manifest } from "./manifest";
