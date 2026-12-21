// Named Lane 5 limits. Live values also sit in horsegpt.ai_runtime_settings for Admin Studio.
export const HOT_PATH_BUDGET_MS = 500;
export const SPECIALIST_PARALLEL_MAX = 3;
export const TOOL_LOADER_APP_MAX = 2;
export const VOICE_QUEUE_MAX = 20;
export const WAVEFORM_BARS = 12;
export const SPECIALIST_COUNT = 7;
export const HOT_PATH_COUNT = 8;
export const APP_TOOL_COUNT = 47;
export const BACKUP_PILL = "Answered by backup model";
export const HORSE_HREF_PREFIX = "/horses/";
export const TIER_READ = "read";
export const TIER_NAVIGATE = "navigate";
export const TIER_SAFE_WRITE = "safe_write";
export const TIER_HIGH_RISK = "high_risk_write";
export const STOP_AI_NOTE = "HorseGPT's AI is paused right now. Your chats and records are still here.";
export const BL12_BLOCKED = ["messages", "lockbox", "vetvault"] as const;
