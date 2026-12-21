import type { CertEdge } from "../domain/coggins-ready";

export const DEMO_HORSE = "11111111-1111-4111-8111-111111111111";
export const DEMO_CERT = "22222222-2222-4222-8222-222222222222";
export const DEMO_EVENT = "33333333-3333-4333-8333-333333333333";
export const DEMO_ORG = "44444444-4444-4444-8444-444444444444";
export const DEMO_CLAIM = "lane2showdayclaimtoken";

export const DEMO_EDGES: CertEdge[] = [
  {
    fromType: "health_compliance_cert",
    relationType: "certifies",
    toUuid: DEMO_HORSE,
    isActive: true,
    validTo: null,
  },
];

export const DEMO_SHOWS = [
  { id: DEMO_EVENT, title: "Red River Saturday", town: "Durant", startsOn: "2026-06-13", claimed: false, claimToken: DEMO_CLAIM },
  { id: "55555555-5555-4555-8555-555555555555", title: "Sooner Sunday", town: "Ardmore", startsOn: "2026-06-14", claimed: true, claimToken: null },
];
