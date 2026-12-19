// My Horses (StableBook): server-only door (pages and the claims route). The horse, registry and entity reads that
// many apps share (lib/data/horses, lib/registry, lib/data/entities and their parts) stay at their old paths until the
// Phase 3 join-up gives them a home every app can reach without an import loop.
import "server-only";

export { MyHorsesGate } from "./components/my-horses-gate";

export { ClaimPage, claimMetadata } from "./components/claim-page";
export { ClaimsPage, claimsMetadata } from "./components/claims-page";
export { PublicHorsePage, publicHorseMetadata } from "./components/public-horse-page";
export { HorseIndexPage, horseIndexMetadata } from "./components/horse-index-page";
export { EditHorsePage, editHorseMetadata } from "./components/edit-horse-page";
export { HorsePage, horseMetadata } from "./components/horse-page";
export { PersonLinePage, personLineMetadata } from "./components/person-line-page";
export { PeopleHistoryPage, peopleHistoryMetadata } from "./components/people-history-page";
export { AddPersonPage, addPersonMetadata } from "./components/add-person-page";
export { PeoplePage, peopleMetadata } from "./components/people-page";
export { SellPage, sellMetadata } from "./components/sell-page";
export { SharesPage, sharesMetadata } from "./components/shares-page";
export { RacingPartnershipPage, racingPartnershipMetadata } from "./components/racing-partnership-page";
export { ShareHorsePage, shareHorseMetadata } from "./components/share-horse-page";
export { HorsesPage, horsesMetadata } from "./components/horses-page";
export { RegistryPage, registryMetadata } from "./components/registry-page";
export { claimsPost } from "./services/claims-route";
export { LentCardPage, lentCardMetadata } from "./components/lent-card-page";
export { PublicCardPage, publicCardMetadata } from "./components/public-card-page";
export { PublicSearchPage, publicSearchMetadata } from "./components/public-search-page";
export { ChipPage, chipMetadata } from "./components/chip-page";
export { syncRoute } from "./services/sync-route";
export { MyHorsesAdminPage, myHorsesAdminMetadata } from "./components/admin/overview-page";
export { PresetsAdminPage, presetsAdminMetadata } from "./components/admin/lists-page";
export { WordsAdminPage, wordsAdminMetadata } from "./components/admin/words-page";
export { FixesAdminPage, fixesAdminMetadata } from "./components/admin/fixes-page";
export { ChipsAdminPage, chipsAdminMetadata } from "./components/admin/chips-page";
export { ViewAsAdminPage, viewAsAdminMetadata } from "./components/admin/view-as-page";
export { HealthAdminPage, healthAdminMetadata } from "./components/admin/health-page";
export { telemetryJobsRoute } from "./services/telemetry-jobs-route";
export { pickerRows } from "./services/picker-rows";
export { ComparePage, compareMetadata } from "./components/compare-page";
export { DnaPage, dnaMetadata } from "./components/dna-page";
export { DnaAdminPage, dnaAdminMetadata } from "./components/admin/dna-admin-page";
