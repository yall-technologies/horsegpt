export const VIEWER_ROLES = { accountant: "Accountant", lender: "Lender", partner: "Partner" } as const;
export type ViewerRole = keyof typeof VIEWER_ROLES;
