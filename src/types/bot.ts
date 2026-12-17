export type AlertLevel = 'clear' | 'target_movement' | 'yellow' | 'red';

export interface BotConfig {
  pollIntervalSec: number;
  sourceTimeoutAlertSec: number;
  scheduleStart: string; // HH:MM Europe/Kyiv
  scheduleEnd: string;   // HH:MM Europe/Kyiv
  activeDays: number[];  // 1=Mon ... 7=Sun
  channelId: string;
}

export interface BotMessages {
  targetMovement: string;
  yellowAlert: string;
  redAlert: string;
  allClear: string;
}

export interface TelegramPost {
  id: number;
  channelId: string;
  level: AlertLevel;
  text: string;
  replyToMessageId: number | null;
  timestampIso: string;
  kyivTimeStr: string;
  latencyMs: number;
  reason: string;
}

export interface AdminMessage {
  id: string;
  direction: 'bot_to_admin' | 'admin_to_bot';
  text: string;
  timestampIso: string;
  kyivTimeStr: string;
  hasInlineMenu?: boolean;
}

export interface LatencySample {
  id: string;
  event: string;
  detectToSendMs: number;
  timestampIso: string;
}

export interface SourceHealth {
  name: string;
  status: 'online' | 'offline';
  lastSuccessIso: string;
  downSeconds: number;
  adminAlerted: boolean;
}

export interface BotRuntimeState {
  currentLevel: AlertLevel;
  officialApiAlertActive: boolean;
  lastAlertMessageId: number | null;
  carryoverPendingAllClear: boolean;
  morningStatusSentForCurrentAlert: boolean;
  paused: boolean;
  manualOverrideActive: boolean;
  autonomousMode: 'live_env' | 'simulation';
  simulatedKyivTime: string | null;
  simulatedKyivWeekday: number;
  effectiveKyivTime: string;
  effectiveKyivWeekday: number;
  withinSchedule: boolean;
  canPublishToChannel: boolean;
  lastMessageAtIso: string | null;
  lastEventLatencyMs: number | null;
  avgLatencyMs: number;
  totalPublished: number;
  totalSuppressed: number;
  opsecBlockedCount: number;
  rateLimitWaitUntilIso: string | null;
  rateLimitRetryAfterSec: number;
  source: SourceHealth;
  channelPosts: TelegramPost[];
  adminMessages: AdminMessage[];
  latencyHistory: LatencySample[];
  auditLogs: {
    id: string;
    timestampIso: string;
    kyivTimeStr: string;
    category: 'logic' | 'schedule' | 'opsec' | 'health' | 'telegram';
    message: string;
  }[];
  config: BotConfig;
  messages: BotMessages;
}

export interface PythonProjectFile {
  path: string;
  language: string;
  description: string;
  content: string;
}
