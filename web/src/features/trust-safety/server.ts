// Trust, Privacy and Legal: server-only door (route pages).
import "server-only";

export { StatusPage, statusMetadata } from "./components/status-page";
export { StatusNoticeCard } from "./components/status-notice-card";
export { getStatusBoard } from "./services/get-status-board";
export { TrustPage } from "./components/record-labels-page";
export { InstallPage } from "./components/install-page";
export { HelpPage } from "./components/help-page";
export { LegalPageView, legalSlugs, legalMetadata } from "./components/legal-page-view";
export { CopyrightNotice } from "./components/copyright-notice-page";
export { Corrections } from "./components/corrections-page";
export { LegalIndex } from "./components/legal-index-page";
export { ParentAccounts } from "./components/parent-accounts-page";
export { PrivacyRequests } from "./components/privacy-requests-page";
export { Safety } from "./components/safety-page";
export { WhoHasMePage } from "./components/who-has-me-page";
