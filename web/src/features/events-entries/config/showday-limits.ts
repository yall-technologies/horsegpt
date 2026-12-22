// Named ShowDay limits. Live copies live in horsegpt.lane2_rules and system_settings.
export const SHOWDAY_LIMITS = {
  drawGapRuns: 5,
  confirmHours: 72,
  autoLinkMin: 95,
  packetQrPrefix: "showday:",
  savedOnPhone: "Saved on phone — will sync",
  idempotencyHeader: "Idempotency-Key",
} as const;

export const SHOWDAY_SETTING_KEYS = [
  "match_auto_link_min",
  "member_confirm_window_hours",
  "graph_claim_invite_hours",
] as const;
