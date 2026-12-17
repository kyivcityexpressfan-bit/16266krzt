export type AlertLevel = 'clear' | 'target_movement' | 'yellow' | 'red';

export interface MonitoringChannel {
  id: string;
  handle: string;
  title: string;
  priority: number;
  enabled: boolean;
}

export interface BotConfig {
  pollIntervalSec: number;
  primarySource: 'alerts.in.ua' | 'ukrainealarm.com';
  backupSource: 'ukrainealarm.com' | 'alerts.in.ua';
  sourceTimeoutAlertSec: number;
  scheduleStart: string; // HH:MM Europe/Kyiv
  scheduleEnd: string;   // HH:MM Europe/Kyiv
  activeDays: number[];  // 1=Mon ... 7=Sun
  minConfirmSources: number;
  confirmWindowSec: number;
  targetCooldownMin: number;
  yellowDistanceKm: number;
  redDistanceKm: number;
  channelMode: 'test' | 'production';
  testChannelId: string;
  prodChannelId: string;
  adminTelegramId: string;
  abkMonitorUrl: string;
  monitoringChannels: MonitoringChannel[];
}

export interface BotMessages {
  targetMovement: string;
  yellowAlert: string;
  redAlert: string;
  allClear: string;
}

export interface TelegramPost {
  id: number;
  channelMode: 'test' | 'production';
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
  authorized: boolean;
}

export interface LatencySample {
  id: string;
  event: string;
  detectToSendMs: number;
  timestampIso: string;
}

export interface SourceHealth {
  name: string;
  role: 'primary' | 'backup' | 'telethon';
  status: 'online' | 'degraded' | 'offline';
  lastSuccessIso: string;
  downSinceIso: string | null;
  downSeconds: number;
  adminAlerted: boolean;
}

export interface OblastStatus {
  id: string;
  nameUk: string;
  nameEn: string;
  alert: boolean;
  alertType?: 'air' | 'artillery' | 'threat';
  updatedAt: string;
}

export interface TargetVector {
  id: string;
  label: string;
  originOblast: string;
  distanceKm: number;
  bearingDeg: number;
  confirmedBy: string[];
  createdAtIso: string;
  status: 'pending_confirmation' | 'confirmed' | 'suppressed_cooldown' | 'blocked_opsec';
}

export interface BotRuntimeState {
  currentLevel: AlertLevel;
  officialApiAlertActive: boolean;
  lastAlertMessageId: number | null;
  carryoverPendingAllClear: boolean;
  morningStatusSentForCurrentAlert: boolean;
  paused: boolean;
  manualOverrideActive: boolean;
  simulatedKyivTime: string | null; // null = live Europe/Kyiv clock, or "HH:MM" + weekday
  simulatedKyivWeekday: number; // 1-7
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
  sources: {
    primary: SourceHealth;
    backup: SourceHealth;
    telethon: SourceHealth;
  };
  oblasts: OblastStatus[];
  activeVectors: TargetVector[];
  channelPosts: TelegramPost[];
  adminMessages: AdminMessage[];
  latencyHistory: LatencySample[];
  auditLogs: {
    id: string;
    timestampIso: string;
    kyivTimeStr: string;
    category: 'logic' | 'schedule' | 'opsec' | 'health' | 'abk' | 'telegram';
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
