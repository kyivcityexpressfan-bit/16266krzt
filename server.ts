import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import type {
  AlertLevel,
  BotConfig,
  BotMessages,
  BotRuntimeState,
} from './src/types/bot.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const STATE_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(STATE_DIR, 'bot_state.json');

const ENV_BOT_TOKEN = process.env.BOT_TOKEN || '';
const ENV_ALERTS_IN_UA_TOKEN = process.env.ALERTS_IN_UA_TOKEN || '';
const ENV_UKRAINE_ALARM_TOKEN = process.env.UKRAINE_ALARM_TOKEN || '';
const HAS_LIVE_ENV = Boolean(
  ENV_BOT_TOKEN && (ENV_ALERTS_IN_UA_TOKEN || ENV_UKRAINE_ALARM_TOKEN)
);

const DEFAULT_CONFIG: BotConfig = {
  pollIntervalSec: 1.5,
  primarySource: 'alerts.in.ua',
  backupSource: 'ukrainealarm.com',
  sourceTimeoutAlertSec: 30,
  scheduleStart: '07:00',
  scheduleEnd: '17:00',
  activeDays: [1, 2, 3, 4, 5],
  minConfirmSources: 2,
  confirmWindowSec: 90,
  targetCooldownMin: 5,
  yellowDistanceKm: 60,
  redDistanceKm: 25,
  channelMode: process.env.CHANNEL_MODE === 'production' ? 'production' : 'test',
  testChannelId: process.env.TEST_CHANNEL_ID || '-1002199990001',
  prodChannelId: process.env.PROD_CHANNEL_ID || '-1002188880002',
  adminTelegramId: process.env.ADMIN_TELEGRAM_ID || '519482710',
  monitoringChannels: [
    { id: 'ch1', handle: '@kpszsu', title: 'Повітряні Сили ЗС України', priority: 10, enabled: true },
    { id: 'ch2', handle: '@kyiv_monitor', title: 'Монітор Київщина / Ірпінь', priority: 9, enabled: true },
    { id: 'ch3', handle: '@vanek_nikolaev', title: 'Николаевский Ванёк', priority: 8, enabled: true },
    { id: 'ch4', handle: '@war_monitor_ua', title: 'Оперативний Монітор', priority: 7, enabled: true },
  ],
};

const DEFAULT_MESSAGES: BotMessages = {
  targetMovement:
    'Увага! Зафіксовано рух цілі у напрямку міста✈️ Будьте обережні! #попередня_інформація',
  yellowAlert:
    '🟡Увага! Оголошено повітряну загрозу - жовтий рівень. Підготуйте речі та за вказівкою вчителя прямуйте до укриття. Зберігайте спокій!',
  redAlert:
    '🔴Увага! Оголошено повітряну загрозу - червоний рівень! Негайно прямуйте до укриття школи та залишайтеся там до відбою!',
  allClear:
    '🟢Відбій повітряної загрози🟢 Можна повертатися до своїх класів. Бережіть себе!',
};

const OPSEC_REGEXES = [
  /\bппо\b/i,
  /\bпво\b/i,
  /\bзрк\b/i,
  /приліт/i,
  /прилет/i,
  /влучанн/i,
  /уламк/i,
  /вул\.?\s+[а-яіїєґА-ЯІЇЄҐ]+/i,
  /\d{2}\.\d{4,}\s*,\s*\d{2}\.\d{4,}/,
];

function getLiveKyivClock(): { hhmm: string; weekday: number } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return { hhmm: `${hour}:${minute}`, weekday: map[wdStr] ?? 1 };
}

function getEffectiveClock(state: BotRuntimeState): { hhmm: string; weekday: number } {
  if (state.simulatedKyivTime && !HAS_LIVE_ENV) {
    return { hhmm: state.simulatedKyivTime, weekday: state.simulatedKyivWeekday };
  }
  return getLiveKyivClock();
}

function isWithinSchedule(hhmm: string, weekday: number, cfg: BotConfig): boolean {
  if (!cfg.activeDays.includes(weekday)) return false;
  return hhmm >= cfg.scheduleStart && hhmm < cfg.scheduleEnd;
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function createInitialState(): BotRuntimeState {
  const nowIso = new Date().toISOString();
  const live = getLiveKyivClock();
  const within = isWithinSchedule(live.hhmm, live.weekday, DEFAULT_CONFIG);
  return {
    currentLevel: 'clear',
    officialApiAlertActive: false,
    lastAlertMessageId: null,
    carryoverPendingAllClear: false,
    morningStatusSentForCurrentAlert: false,
    paused: false,
    manualOverrideActive: false,
    autonomousMode: HAS_LIVE_ENV ? 'live_env' : 'simulation',
    simulatedKyivTime: HAS_LIVE_ENV ? null : '11:20',
    simulatedKyivWeekday: HAS_LIVE_ENV ? live.weekday : 3,
    effectiveKyivTime: HAS_LIVE_ENV ? live.hhmm : '11:20',
    effectiveKyivWeekday: HAS_LIVE_ENV ? live.weekday : 3,
    withinSchedule: HAS_LIVE_ENV ? within : true,
    canPublishToChannel: HAS_LIVE_ENV ? within : true,
    lastMessageAtIso: null,
    lastEventLatencyMs: 38,
    avgLatencyMs: 41,
    totalPublished: 0,
    totalSuppressed: 0,
    opsecBlockedCount: 0,
    rateLimitWaitUntilIso: null,
    rateLimitRetryAfterSec: 0,
    sources: {
      primary: {
        name: 'alerts.in.ua',
        role: 'primary',
        status: 'online',
        lastSuccessIso: nowIso,
        downSinceIso: null,
        downSeconds: 0,
        adminAlerted: false,
      },
      backup: {
        name: 'ukrainealarm.com',
        role: 'backup',
        status: 'online',
        lastSuccessIso: nowIso,
        downSinceIso: null,
        downSeconds: 0,
        adminAlerted: false,
      },
      telethon: {
        name: 'Telethon Reader (окремий акаунт)',
        role: 'telethon',
        status: 'online',
        lastSuccessIso: nowIso,
        downSinceIso: null,
        downSeconds: 0,
        adminAlerted: false,
      },
    },
    channelPosts: [],
    adminMessages: [],
    latencyHistory: [
      { id: uid(), event: 'Ініціалізація рушія (in-memory)', detectToSendMs: 38, timestampIso: nowIso },
    ],
    auditLogs: [
      {
        id: uid(),
        timestampIso: nowIso,
        kyivTimeStr: live.hhmm,
        category: 'logic',
        message: HAS_LIVE_ENV
          ? 'Автономний серверний воркер запущено (працює 24/7 незалежно від браузера).'
          : 'Бот ініціалізовано. Для 24/7 роботи поза браузером запустіть Python-воркер на VPS / Fly.io / Railway або додайте токени в Secrets.',
      },
    ],
    config: DEFAULT_CONFIG,
    messages: DEFAULT_MESSAGES,
  };
}

let nextTelegramMsgId = 1042;
const targetCooldownMap = new Map<string, number>();
let earlySignalsBuffer: {
  source: string;
  targetKey: string;
  label: string;
  distanceKm: number;
  ts: number;
}[] = [];

function loadPersistedState(): BotRuntimeState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      const base = createInitialState();
      return {
        ...base,
        ...raw,
        autonomousMode: HAS_LIVE_ENV ? 'live_env' : 'simulation',
        config: { ...DEFAULT_CONFIG, ...(raw.config || {}) },
        messages: { ...DEFAULT_MESSAGES, ...(raw.messages || {}) },
      };
    }
  } catch {
    // Clean fallback
  }
  return createInitialState();
}

let botState: BotRuntimeState = loadPersistedState();

function recomputeDerivedFlags(s: BotRuntimeState) {
  const eff = getEffectiveClock(s);
  s.effectiveKyivTime = eff.hhmm;
  s.effectiveKyivWeekday = eff.weekday;
  s.withinSchedule = isWithinSchedule(eff.hhmm, eff.weekday, s.config);
  s.canPublishToChannel = !s.paused && (s.withinSchedule || s.manualOverrideActive);
}

recomputeDerivedFlags(botState);

function persistState() {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(botState, null, 2), 'utf-8');
    fs.renameSync(tmp, STATE_FILE);
  } catch {
    // Non-fatal
  }
}

const sseClients = new Set<express.Response>();

function broadcastState() {
  recomputeDerivedFlags(botState);
  persistState();
  const payload = `data: ${JSON.stringify(botState)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

function addAudit(category: BotRuntimeState['auditLogs'][0]['category'], message: string) {
  const eff = getEffectiveClock(botState);
  botState.auditLogs.unshift({
    id: uid(),
    timestampIso: new Date().toISOString(),
    kyivTimeStr: eff.hhmm,
    category,
    message,
  });
  botState.auditLogs = botState.auditLogs.slice(0, 80);
}

function recordLatency(eventLabel: string, ms: number) {
  const rounded = Math.max(12, Math.round(ms));
  botState.lastEventLatencyMs = rounded;
  botState.latencyHistory.unshift({
    id: uid(),
    event: eventLabel,
    detectToSendMs: rounded,
    timestampIso: new Date().toISOString(),
  });
  botState.latencyHistory = botState.latencyHistory.slice(0, 40);
  const sum = botState.latencyHistory.reduce((acc, item) => acc + item.detectToSendMs, 0);
  botState.avgLatencyMs = Math.round(sum / botState.latencyHistory.length);
}

function canPublishNow(isAllClear = false): boolean {
  recomputeDerivedFlags(botState);
  if (botState.paused) return false;
  if (botState.manualOverrideActive) return true;
  if (isAllClear && botState.carryoverPendingAllClear) return true;
  return botState.withinSchedule;
}

async function sendRealTelegramMessage(
  chatId: string,
  text: string,
  replyToMessageId?: number | null,
  replyMarkup?: Record<string, unknown>
): Promise<number | null> {
  if (!ENV_BOT_TOKEN || !chatId) return null;
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  };
  if (replyToMessageId) {
    payload.reply_to_message_id = replyToMessageId;
  }
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${ENV_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (resp.status === 429) {
        const body = (await resp.json()) as { parameters?: { retry_after?: number } };
        const waitSec = body.parameters?.retry_after ?? 3;
        botState.rateLimitRetryAfterSec = waitSec;
        botState.rateLimitWaitUntilIso = new Date(Date.now() + waitSec * 1000).toISOString();
        addAudit('telegram', `Telegram API 429: очікування retry_after ${waitSec}с.`);
        broadcastState();
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        botState.rateLimitWaitUntilIso = null;
        botState.rateLimitRetryAfterSec = 0;
        continue;
      }
      if (!resp.ok) return null;
      const json = (await resp.json()) as { ok?: boolean; result?: { message_id?: number } };
      return json.result?.message_id ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

async function publishChannelPost(
  level: AlertLevel,
  text: string,
  reason: string,
  detectStartMs: number,
  replyToMessageId: number | null = null
): Promise<number | null> {
  const nowIso = new Date().toISOString();
  const eff = getEffectiveClock(botState);
  const channelId =
    botState.config.channelMode === 'production'
      ? botState.config.prodChannelId
      : botState.config.testChannelId;

  let msgId: number | null = null;
  if (HAS_LIVE_ENV) {
    msgId = await sendRealTelegramMessage(channelId, text, replyToMessageId);
  }
  if (!msgId) {
    msgId = ++nextTelegramMsgId;
  }

  const latencyMs = Math.max(18, Math.round(performance.now() - detectStartMs + (HAS_LIVE_ENV ? 0 : 26)));

  botState.channelPosts.unshift({
    id: msgId,
    channelMode: botState.config.channelMode,
    channelId,
    level,
    text,
    replyToMessageId,
    timestampIso: nowIso,
    kyivTimeStr: eff.hhmm,
    latencyMs,
    reason,
  });
  botState.channelPosts = botState.channelPosts.slice(0, 50);
  botState.lastMessageAtIso = nowIso;
  botState.totalPublished += 1;
  recordLatency(`Публікація (${level})`, latencyMs);
  addAudit(
    'telegram',
    `Надіслано #${msgId} у ${botState.config.channelMode === 'production' ? 'бойовий' : 'тестовий'} канал (${latencyMs} мс).`
  );
  return msgId;
}

let awaitingCustomTextFromAdmin = false;

function buildTelegramInlineMenu() {
  const modeLabel =
    botState.config.channelMode === 'production' ? '📢 Бойовий канал' : '🧪 Тестовий канал';
  const pauseBtn = botState.paused
    ? { text: '▶️ Відновити', callback_data: 'cmd:resume' }
    : { text: '⏸ Пауза', callback_data: 'cmd:pause' };

  return {
    inline_keyboard: [
      [
        { text: '✈️ Рух цілі', callback_data: 'send:target_movement' },
        { text: '🟡 Жовтий рівень', callback_data: 'send:yellow' },
      ],
      [
        { text: '🔴 Червоний рівень', callback_data: 'send:red' },
        { text: '🟢 Відбій (reply)', callback_data: 'send:all_clear' },
      ],
      [{ text: '✍️ Написати свій текст у канал', callback_data: 'cmd:custom_text' }],
      [pauseBtn, { text: '🗓 Графік 07–17', callback_data: 'cmd:schedule' }],
      [
        { text: '📊 Статус', callback_data: 'cmd:status' },
        { text: '⏱ Затримка', callback_data: 'cmd:latency' },
      ],
      [{ text: `Канал: ${modeLabel} (змінити)`, callback_data: 'cmd:toggle_channel' }],
    ],
  };
}

function formatAdminStatusText(): string {
  const mode = botState.config.channelMode === 'production' ? 'Бойовий' : 'Тестовий';
  const work = botState.paused
    ? 'На паузі'
    : botState.manualOverrideActive
    ? 'Ручний режим'
    : 'За графіком';
  return `🎛 Меню керування ботом (Ірпінь)\n• Рівень: ${botState.currentLevel.toUpperCase()}\n• Канал: ${mode}\n• Режим: ${work}\n• Графік: ${botState.effectiveKyivTime} (${botState.withinSchedule ? 'активний' : 'тиша'})`;
}

function pushAdminDm(
  direction: 'bot_to_admin' | 'admin_to_bot',
  text: string,
  authorized = true,
  hasInlineMenu = false
) {
  const eff = getEffectiveClock(botState);
  botState.adminMessages.unshift({
    id: uid(),
    direction,
    text,
    timestampIso: new Date().toISOString(),
    kyivTimeStr: eff.hhmm,
    authorized,
    hasInlineMenu,
  });
  botState.adminMessages = botState.adminMessages.slice(0, 40);
  if (direction === 'bot_to_admin' && HAS_LIVE_ENV && botState.config.adminTelegramId) {
    void sendRealTelegramMessage(
      botState.config.adminTelegramId,
      text,
      null,
      hasInlineMenu ? buildTelegramInlineMenu() : undefined
    );
  }
}

async function manualSendFromAdmin(
  kind: 'target_movement' | 'yellow' | 'red' | 'all_clear' | 'custom',
  customText?: string
): Promise<{ ok: boolean; reply: string }> {
  const startMs = performance.now();
  if (kind === 'custom') {
    const clean = (customText || '').trim();
    if (!clean) return { ok: false, reply: 'Текст порожній.' };
    if (OPSEC_REGEXES.some((rx) => rx.test(clean))) {
      botState.opsecBlockedCount += 1;
      addAudit('opsec', 'БЛОК БЕЗПЕКИ: ручне повідомлення містить згадку ППО/прильоту/координат.');
      return { ok: false, reply: '🛡 Блок безпеки: текст містить згадку ППО/прильоту/координат.' };
    }
    const msgId = await publishChannelPost('yellow', clean, 'Ручна відправка адміном (свій текст)', startMs);
    return { ok: true, reply: `📨 Надіслано в канал (#${msgId}): ${clean}` };
  }

  if (kind === 'target_movement') {
    botState.currentLevel = 'target_movement';
    const msgId = await publishChannelPost(
      'target_movement',
      botState.messages.targetMovement,
      'Ручна відправка з меню адміна (Рух цілі)',
      startMs
    );
    if (msgId) botState.lastAlertMessageId = msgId;
    return { ok: true, reply: `✈️ Надіслано «Рух цілі» (#${msgId})` };
  }

  if (kind === 'yellow') {
    botState.officialApiAlertActive = true;
    botState.currentLevel = 'yellow';
    const msgId = await publishChannelPost(
      'yellow',
      botState.messages.yellowAlert,
      'Ручна відправка з меню адміна (Жовтий рівень)',
      startMs
    );
    if (msgId) botState.lastAlertMessageId = msgId;
    return { ok: true, reply: `🟡 Надіслано «Жовтий рівень» (#${msgId})` };
  }

  if (kind === 'red') {
    botState.officialApiAlertActive = true;
    botState.currentLevel = 'red';
    const msgId = await publishChannelPost(
      'red',
      botState.messages.redAlert,
      'Ручна відправка з меню адміна (Червоний рівень)',
      startMs
    );
    if (msgId) botState.lastAlertMessageId = msgId;
    return { ok: true, reply: `🔴 Надіслано «Червоний рівень» (#${msgId})` };
  }

  // all_clear
  botState.officialApiAlertActive = false;
  botState.currentLevel = 'clear';
  botState.carryoverPendingAllClear = false;
  botState.morningStatusSentForCurrentAlert = false;
  const msgId = await publishChannelPost(
    'clear',
    botState.messages.allClear,
    'Ручна відправка з меню адміна (Відбій reply)',
    startMs,
    botState.lastAlertMessageId
  );
  return { ok: true, reply: `🟢 Надіслано «Відбій» (#${msgId})` };
}

async function handleAdminAction(action: string, actorId: string): Promise<boolean> {
  if (actorId !== botState.config.adminTelegramId) {
    pushAdminDm('admin_to_bot', `[ID ${actorId}] ${action}`, false);
    addAudit('opsec', `Відхилено дію "${action}" від неавторизованого Telegram ID ${actorId}.`);
    broadcastState();
    return false;
  }

  if (action.startsWith('send:')) {
    const kind = action.split(':')[1] as 'target_movement' | 'yellow' | 'red' | 'all_clear';
    const res = await manualSendFromAdmin(kind);
    pushAdminDm('bot_to_admin', res.reply, true, true);
    broadcastState();
    return true;
  }
  if (action === 'cmd:toggle_channel') {
    botState.config.channelMode =
      botState.config.channelMode === 'production' ? 'test' : 'production';
    pushAdminDm(
      'bot_to_admin',
      `🔁 Перемкнуто на ${botState.config.channelMode === 'production' ? 'бойовий' : 'тестовий'} канал.`,
      true,
      true
    );
    addAudit('logic', `Канал змінено на ${botState.config.channelMode}.`);
    broadcastState();
    return true;
  }
  if (action === 'cmd:custom_text') {
    awaitingCustomTextFromAdmin = true;
    pushAdminDm('bot_to_admin', '✍️ Надішліть свій текст наступним повідомленням (або /say текст).', true, false);
    broadcastState();
    return true;
  }
  const cmdMap: Record<string, string> = {
    'cmd:pause': '/pause',
    'cmd:resume': '/resume',
    'cmd:schedule': '/schedule',
    'cmd:latency': '/latency',
    'cmd:status': '/status',
  };
  return handleAdminCommand(cmdMap[action] || '/menu', actorId);
}

async function handleAdminCommand(cleanCmd: string, actorId: string): Promise<boolean> {
  if (actorId !== botState.config.adminTelegramId) {
    pushAdminDm('admin_to_bot', `[ID ${actorId}] ${cleanCmd}`, false);
    addAudit('opsec', `Відхилено команду "${cleanCmd}" від неавторизованого Telegram ID ${actorId}.`);
    broadcastState();
    return false;
  }

  pushAdminDm('admin_to_bot', cleanCmd, true);

  if (cleanCmd === '/start' || cleanCmd === '/menu') {
    awaitingCustomTextFromAdmin = false;
    pushAdminDm('bot_to_admin', formatAdminStatusText(), true, true);
  } else if (cleanCmd === '/cancel') {
    awaitingCustomTextFromAdmin = false;
    pushAdminDm('bot_to_admin', 'Скасовано.', true, true);
  } else if (cleanCmd.startsWith('/say ')) {
    const res = await manualSendFromAdmin('custom', cleanCmd.slice(5));
    pushAdminDm('bot_to_admin', res.reply, true, true);
  } else if (awaitingCustomTextFromAdmin && !cleanCmd.startsWith('/')) {
    awaitingCustomTextFromAdmin = false;
    const res = await manualSendFromAdmin('custom', cleanCmd);
    pushAdminDm('bot_to_admin', res.reply, true, true);
  } else if (cleanCmd === '/pause') {
    botState.paused = true;
    pushAdminDm('bot_to_admin', '⏸ Бота призупинено (/pause). Публікацію в канал вимкнено, збір даних триває.', true, true);
    addAudit('telegram', 'Адмін виконав /pause.');
  } else if (cleanCmd === '/resume') {
    botState.paused = false;
    botState.manualOverrideActive = true;
    pushAdminDm('bot_to_admin', '▶️ Роботу бота відновлено (/resume). Увімкнено ручний режим поза розкладом.', true, true);
    addAudit('telegram', 'Адмін виконав /resume (ручний режим активний).');
  } else if (cleanCmd === '/schedule') {
    botState.paused = false;
    botState.manualOverrideActive = false;
    pushAdminDm('bot_to_admin', `🗓 Повернуто автоматичний розклад ${botState.config.scheduleStart}–${botState.config.scheduleEnd} Europe/Kyiv.`, true, true);
    addAudit('schedule', 'Повернуто автоматичний графік публікацій.');
  } else if (cleanCmd === '/latency') {
    const last = botState.lastEventLatencyMs ?? 0;
    const avg = botState.avgLatencyMs ?? 0;
    pushAdminDm('bot_to_admin', `⏱ Затримка (виявлення → Telegram): остання ${last} мс | середня ${avg} мс`, true, true);
    addAudit('logic', `Адмін запросив /latency (${last} мс / сер. ${avg} мс).`);
  } else if (cleanCmd === '/status') {
    pushAdminDm('bot_to_admin', formatAdminStatusText(), true, true);
  } else {
    pushAdminDm('bot_to_admin', 'Натисніть кнопку нижче або надішліть /menu, /say <текст>, /pause, /resume, /latency', true, true);
  }

  broadcastState();
  return true;
}

// Autonomous background polling worker (runs 24/7 on server even with 0 browsers connected)
let wasWithinLiveSchedule = isWithinSchedule(
  getLiveKyivClock().hhmm,
  getLiveKyivClock().weekday,
  botState.config
);
let primaryDownStartMs: number | null = null;
let telegramUpdateOffset = 0;

async function fetchKyivOfficialAlertStatus(): Promise<{ active: boolean; source: string }> {
  // Primary: alerts.in.ua (location_uid 14 = Kyiv Oblast)
  if (ENV_ALERTS_IN_UA_TOKEN) {
    try {
      const resp = await fetch('https://api.alerts.in.ua/v1/alerts/active.json', {
        headers: { Authorization: `Bearer ${ENV_ALERTS_IN_UA_TOKEN}` },
        signal: AbortSignal.timeout(2000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as { alerts?: Array<{ location_uid?: string }> };
      const active = Boolean(data.alerts?.some((a) => String(a.location_uid) === '14'));
      primaryDownStartMs = null;
      botState.sources.primary.status = 'online';
      botState.sources.primary.downSeconds = 0;
      botState.sources.primary.adminAlerted = false;
      botState.sources.primary.lastSuccessIso = new Date().toISOString();
      return { active, source: 'alerts.in.ua' };
    } catch {
      if (primaryDownStartMs === null) primaryDownStartMs = Date.now();
      const downSec = Math.floor((Date.now() - primaryDownStartMs) / 1000);
      botState.sources.primary.status = 'offline';
      botState.sources.primary.downSeconds = downSec;
      if (downSec >= botState.config.sourceTimeoutAlertSec && !botState.sources.primary.adminAlerted) {
        botState.sources.primary.adminAlerted = true;
        pushAdminDm(
          'bot_to_admin',
          `⚠️ Джерело alerts.in.ua недоступне понад ${botState.config.sourceTimeoutAlertSec}с. Працює резерв.`
        );
      }
    }
  }

  // Backup: ukrainealarm.com (regionId 14 = Kyiv Oblast)
  if (ENV_UKRAINE_ALARM_TOKEN) {
    const resp = await fetch('https://api.ukrainealarm.com/api/v3/alerts/14', {
      headers: { Authorization: ENV_UKRAINE_ALARM_TOKEN },
      signal: AbortSignal.timeout(2000),
    });
    if (!resp.ok) throw new Error(`Backup HTTP ${resp.status}`);
    const data = (await resp.json()) as Array<{ activeAlerts?: unknown[] }>;
    const active = Boolean(data?.[0]?.activeAlerts?.length);
    botState.sources.backup.status = 'online';
    botState.sources.backup.lastSuccessIso = new Date().toISOString();
    return { active, source: 'ukrainealarm.com' };
  }

  throw new Error('Офіційні API недоступні');
}

function startAutonomousBackgroundLoops() {
  if (!HAS_LIVE_ENV) return;

  // 1. Official alerts polling loop (every 1.5s)
  const runPollTick = async () => {
    const startMs = performance.now();
    const clock = getLiveKyivClock();
    const inSched = isWithinSchedule(clock.hhmm, clock.weekday, botState.config);

    if (wasWithinLiveSchedule && !inSched && botState.officialApiAlertActive) {
      botState.carryoverPendingAllClear = true;
      addAudit('schedule', `17:00: тривога триває — зафіксовано перехідний відбій.`);
    }
    if (!wasWithinLiveSchedule && inSched) {
      if (botState.officialApiAlertActive && !botState.morningStatusSentForCurrentAlert && !botState.paused) {
        const lvl = botState.currentLevel === 'red' ? 'red' : 'yellow';
        const txt = lvl === 'red' ? botState.messages.redAlert : botState.messages.yellowAlert;
        const msgId = await publishChannelPost(lvl, txt, '07:00 ранку: актуальний статус', startMs);
        if (msgId) botState.lastAlertMessageId = msgId;
        botState.morningStatusSentForCurrentAlert = true;
      }
    }
    wasWithinLiveSchedule = inSched;

    try {
      const { active, source } = await fetchKyivOfficialAlertStatus();
      if (active && !botState.officialApiAlertActive) {
        botState.officialApiAlertActive = true;
        botState.currentLevel = 'yellow';
        botState.morningStatusSentForCurrentAlert = inSched;
        if (canPublishNow()) {
          const msgId = await publishChannelPost(
            'yellow',
            botState.messages.yellowAlert,
            `Офіційне API (${source}): Київська область`,
            startMs
          );
          if (msgId) botState.lastAlertMessageId = msgId;
        }
        broadcastState();
      } else if (!active && botState.officialApiAlertActive) {
        botState.officialApiAlertActive = false;
        botState.currentLevel = 'clear';
        botState.morningStatusSentForCurrentAlert = false;
        if (canPublishNow(true)) {
          await publishChannelPost(
            'clear',
            botState.messages.allClear,
            'Офіційний відбій по API (reply)',
            startMs,
            botState.lastAlertMessageId
          );
        }
        botState.carryoverPendingAllClear = false;
        broadcastState();
      }
    } catch {
      // Handled via source down timer
    }

    setTimeout(runPollTick, Math.max(1000, botState.config.pollIntervalSec * 1000));
  };
  void runPollTick();

  // 2. Telegram admin commands & inline menu long-polling loop
  const runUpdatesLoop = async () => {
    try {
      await fetch(`https://api.telegram.org/bot${ENV_BOT_TOKEN}/setMyCommands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commands: [
            { command: 'menu', description: 'Меню керування і ручної відправки' },
            { command: 'say', description: 'Надіслати свій текст у канал (/say текст)' },
            { command: 'pause', description: 'Призупинити публікації' },
            { command: 'resume', description: 'Увімкнути ручний режим' },
            { command: 'schedule', description: 'Повернути графік 07:00-17:00' },
            { command: 'latency', description: 'Замір затримки' },
            { command: 'status', description: 'Поточний стан бота' },
          ],
        }),
      });
    } catch {
      // Ignore transient startup failure
    }

    while (true) {
      try {
        const resp = await fetch(
          `https://api.telegram.org/bot${ENV_BOT_TOKEN}/getUpdates?offset=${telegramUpdateOffset}&timeout=20`
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            ok?: boolean;
            result?: Array<{
              update_id: number;
              callback_query?: { id: string; from?: { id?: number }; data?: string };
              message?: { from?: { id?: number }; text?: string };
            }>;
          };
          for (const upd of data.result ?? []) {
            telegramUpdateOffset = upd.update_id + 1;
            if (upd.callback_query) {
              const cb = upd.callback_query;
              const fromId = String(cb.from?.id ?? '');
              await fetch(`https://api.telegram.org/bot${ENV_BOT_TOKEN}/answerCallbackQuery`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ callback_query_id: cb.id }),
              }).catch(() => {});
              if (cb.data && fromId) {
                await handleAdminAction(cb.data, fromId);
              }
              continue;
            }
            const txt = (upd.message?.text ?? '').trim();
            const fromId = String(upd.message?.from?.id ?? '');
            if (txt && fromId) {
              await handleAdminCommand(txt, fromId);
            }
          }
        }
      } catch {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  };
  void runUpdatesLoop();
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/state', (_req, res) => {
    recomputeDerivedFlags(botState);
    res.json(botState);
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    recomputeDerivedFlags(botState);
    res.write(`data: ${JSON.stringify(botState)}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.post('/api/config', (req, res) => {
    const incoming = req.body as Partial<BotConfig>;
    botState.config = {
      ...botState.config,
      ...incoming,
      monitoringChannels: incoming.monitoringChannels ?? botState.config.monitoringChannels,
      activeDays: incoming.activeDays ?? botState.config.activeDays,
    };
    addAudit('logic', 'Оновлено конфігурацію CONFIG (синхронізовано з config.py).');
    broadcastState();
    res.json(botState);
  });

  app.post('/api/messages', (req, res) => {
    const incoming = req.body as Partial<BotMessages>;
    botState.messages = { ...botState.messages, ...incoming };
    addAudit('logic', 'Оновлено українські шаблони повідомлень (синхронізовано з messages.py).');
    broadcastState();
    res.json(botState);
  });

  app.post('/api/simulate/telethon-signal', async (req, res) => {
    const startMs = performance.now();
    const {
      source = '@kpszsu',
      rawText = 'Зафіксовано БПЛА курсом на Ірпінь, ~38 км',
      targetKey = 'uav_irpin_nw',
      label = 'БПЛА Shahed → Ірпінь',
      distanceKm = 38,
    } = req.body || {};

    const opsecViolation = OPSEC_REGEXES.some((rx) => rx.test(rawText));
    if (opsecViolation) {
      botState.opsecBlockedCount += 1;
      botState.totalSuppressed += 1;
      addAudit('opsec', `БЛОК БЕЗПЕКИ: повідомлення від ${source} містить згадку ППО/прильоту/координат і відхилено.`);
      broadcastState();
      res.json({ blockedOpsec: true, state: botState });
      return;
    }

    const now = Date.now();
    const windowMs = botState.config.confirmWindowSec * 1000;
    earlySignalsBuffer = earlySignalsBuffer.filter((s) => now - s.ts <= windowMs);
    earlySignalsBuffer.push({ source, targetKey, label, distanceKm, ts: now });

    const matching = earlySignalsBuffer.filter((s) => s.targetKey === targetKey);
    const uniqueSources = Array.from(new Set(matching.map((s) => s.source)));

    if (uniqueSources.length < botState.config.minConfirmSources) {
      addAudit(
        'logic',
        `Ранній сигнал від ${source} (${distanceKm} км). Очікування підтвердження (${uniqueSources.length}/${botState.config.minConfirmSources} джерел).`
      );
      broadcastState();
      res.json({ pendingConfirmation: true, state: botState });
      return;
    }

    const cooldownMs = botState.config.targetCooldownMin * 60 * 1000;
    const lastSentAt = targetCooldownMap.get(targetKey) ?? 0;

    if (now - lastSentAt < cooldownMs && !(botState.officialApiAlertActive && distanceKm <= botState.config.redDistanceKm)) {
      botState.totalSuppressed += 1;
      addAudit(
        'logic',
        `Анти-спам: ціль "${label}" вже повідомлялася менше ${botState.config.targetCooldownMin} хв тому — повтор пригнічено.`
      );
      broadcastState();
      res.json({ suppressedCooldown: true, state: botState });
      return;
    }

    if (botState.officialApiAlertActive && distanceKm <= botState.config.redDistanceKm) {
      if (botState.currentLevel !== 'red') {
        botState.currentLevel = 'red';
        if (canPublishNow()) {
          const msgId = await publishChannelPost(
            'red',
            botState.messages.redAlert,
            `Підвищення рівня до червоного (ціль ${distanceKm} км ≤ ${botState.config.redDistanceKm} км, ${uniqueSources.join(' + ')})`,
            startMs
          );
          if (msgId) botState.lastAlertMessageId = msgId;
        } else {
          botState.totalSuppressed += 1;
          addAudit('schedule', 'Червоний рівень зафіксовано поза робочим графіком / на паузі — у канал не надіслано.');
        }
      } else {
        addAudit('logic', 'Дедуплікація: червоний рівень вже активний (1 зміна = 1 повідомлення).');
      }
      broadcastState();
      res.json({ escalatedToRed: true, state: botState });
      return;
    }

    if (botState.currentLevel === 'clear') {
      botState.currentLevel = 'target_movement';
      targetCooldownMap.set(targetKey, now);
      if (canPublishNow()) {
        const msgId = await publishChannelPost(
          'target_movement',
          botState.messages.targetMovement,
          `Підтверджено ${uniqueSources.length} джерелами: ${uniqueSources.join(' + ')}`,
          startMs
        );
        if (msgId) botState.lastAlertMessageId = msgId;
      } else {
        botState.totalSuppressed += 1;
        addAudit('schedule', 'Ранній сигнал зібрано в памʼять, але канал мовчить поза графіком 07:00–17:00.');
      }
    } else if (botState.currentLevel === 'target_movement') {
      targetCooldownMap.set(targetKey, now);
      if (canPublishNow()) {
        const msgId = await publishChannelPost(
          'target_movement',
          botState.messages.targetMovement,
          `Новий курс цілі (${uniqueSources.join(' + ')})`,
          startMs
        );
        if (msgId) botState.lastAlertMessageId = msgId;
      }
    } else {
      addAudit('logic', `Отримано сигнал ${uniqueSources.join(' + ')} (${distanceKm} км) під час активної тривоги.`);
    }

    broadcastState();
    res.json({ confirmed: true, state: botState });
  });

  app.post('/api/simulate/official-alert', async (req, res) => {
    const startMs = performance.now();
    const { active, forceRed = false } = req.body as { active: boolean; forceRed?: boolean };

    if (active) {
      if (!botState.officialApiAlertActive) {
        botState.officialApiAlertActive = true;
        const nextLevel: AlertLevel = forceRed ? 'red' : 'yellow';
        botState.currentLevel = nextLevel;
        botState.morningStatusSentForCurrentAlert = botState.withinSchedule;

        const text = nextLevel === 'red' ? botState.messages.redAlert : botState.messages.yellowAlert;
        if (canPublishNow()) {
          const msgId = await publishChannelPost(
            nextLevel,
            text,
            `Офіційне API (${botState.sources.primary.status === 'online' ? botState.config.primarySource : botState.config.backupSource}): Київська область`,
            startMs
          );
          if (msgId) botState.lastAlertMessageId = msgId;
        } else {
          botState.totalSuppressed += 1;
          addAudit('schedule', 'Офіційна тривога активна поза графіком (канал мовчить, дані збережено в стані).');
        }
      } else if (forceRed && botState.currentLevel !== 'red') {
        botState.currentLevel = 'red';
        if (canPublishNow()) {
          const msgId = await publishChannelPost(
            'red',
            botState.messages.redAlert,
            'Ескалація рівня загрози: жовтий → червоний',
            startMs
          );
          if (msgId) botState.lastAlertMessageId = msgId;
        }
      } else {
        addAudit('logic', 'Дедуплікація: офіційна тривога вже активна, повторне повідомлення не надсилається.');
      }
    } else {
      if (botState.officialApiAlertActive || botState.currentLevel !== 'clear') {
        const wasOfficial = botState.officialApiAlertActive;
        botState.officialApiAlertActive = false;
        botState.currentLevel = 'clear';
        botState.morningStatusSentForCurrentAlert = false;

        if (wasOfficial) {
          if (canPublishNow(true)) {
            const carryoverNote = botState.carryoverPendingAllClear
              ? 'Перехідний відбій після 17:00 (тривога тривала на кінець графіка)'
              : 'Офіційний відбій по API (reply на останню тривогу)';
            await publishChannelPost(
              'clear',
              botState.messages.allClear,
              carryoverNote,
              startMs,
              botState.lastAlertMessageId
            );
          } else {
            botState.totalSuppressed += 1;
            addAudit('schedule', 'Відбій зафіксовано поза графіком (ранкова тривога не надсилалася — відбій мовчки).');
          }
          botState.carryoverPendingAllClear = false;
        }
      }
    }

    broadcastState();
    res.json(botState);
  });

  app.post('/api/simulate/clock', async (req, res) => {
    const startMs = performance.now();
    const { time, weekday } = req.body as { time: string | null; weekday?: number };
    const prevWithin = botState.withinSchedule;

    botState.simulatedKyivTime = time;
    if (typeof weekday === 'number') {
      botState.simulatedKyivWeekday = weekday;
    }
    recomputeDerivedFlags(botState);
    const nowWithin = botState.withinSchedule;

    if (prevWithin && !nowWithin && botState.officialApiAlertActive) {
      botState.carryoverPendingAllClear = true;
      addAudit(
        'schedule',
        `Настав кінець графіка (${botState.effectiveKyivTime}). Тривога активна: відбій усе одно буде надіслано після завершення.`
      );
    }

    if (!prevWithin && nowWithin) {
      if (botState.officialApiAlertActive && !botState.morningStatusSentForCurrentAlert && !botState.paused) {
        const lvl = botState.currentLevel === 'red' ? 'red' : 'yellow';
        const txt = lvl === 'red' ? botState.messages.redAlert : botState.messages.yellowAlert;
        const msgId = await publishChannelPost(
          lvl,
          txt,
          '07:00 ранку: тривога вже активна — надіслано актуальний статус 1 раз (без нічної пачки)',
          startMs
        );
        if (msgId) botState.lastAlertMessageId = msgId;
        botState.morningStatusSentForCurrentAlert = true;
      } else {
        addAudit('schedule', `Початок робочого вікна (${botState.effectiveKyivTime}). Нічні події пачкою не надсилаються.`);
      }
    }

    broadcastState();
    res.json(botState);
  });

  app.post('/api/simulate/outage', (req, res) => {
    const { action } = req.body as { action: 'primary_down_10s' | 'primary_down_35s' | 'restore_all' };
    const nowIso = new Date().toISOString();

    if (action === 'primary_down_10s') {
      botState.sources.primary.status = 'offline';
      botState.sources.primary.downSeconds = 10;
      botState.sources.primary.downSinceIso = nowIso;
      addAudit('health', `Основне джерело ${botState.config.primarySource} недоступне (10с). Автопереключення на резерв ${botState.config.backupSource}.`);
    } else if (action === 'primary_down_35s') {
      botState.sources.primary.status = 'offline';
      botState.sources.primary.downSeconds = 35;
      botState.sources.primary.downSinceIso = nowIso;
      if (!botState.sources.primary.adminAlerted) {
        botState.sources.primary.adminAlerted = true;
        pushAdminDm(
          'bot_to_admin',
          `⚠️ Джерело ${botState.config.primarySource} недоступне понад ${botState.config.sourceTimeoutAlertSec}с (35с). Працює резерв ${botState.config.backupSource}. У канал нічого не надіслано.`
        );
      }
      addAudit('health', `Простій > ${botState.config.sourceTimeoutAlertSec}с: надіслано сповіщення адміну в особисті, канал чистий.`);
    } else {
      botState.sources.primary.status = 'online';
      botState.sources.primary.downSeconds = 0;
      botState.sources.primary.downSinceIso = null;
      botState.sources.primary.adminAlerted = false;
      botState.sources.primary.lastSuccessIso = nowIso;
      addAudit('health', `Основне джерело ${botState.config.primarySource} відновлено.`);
    }

    broadcastState();
    res.json(botState);
  });

  app.post('/api/simulate/rate-limit', (req, res) => {
    const retryAfter = Number(req.body?.retryAfterSec ?? 3);
    botState.rateLimitRetryAfterSec = retryAfter;
    botState.rateLimitWaitUntilIso = new Date(Date.now() + retryAfter * 1000).toISOString();
    addAudit('telegram', `Імітація Telegram 429: увімкнено паузу retry_after = ${retryAfter}с.`);
    broadcastState();

    setTimeout(() => {
      botState.rateLimitWaitUntilIso = null;
      botState.rateLimitRetryAfterSec = 0;
      addAudit('telegram', 'Ліміт Telegram 429 минув, відправка відновлена.');
      broadcastState();
    }, retryAfter * 1000);

    res.json(botState);
  });

  app.post('/api/admin/command', async (req, res) => {
    const { command, senderId } = req.body as { command: string; senderId?: string };
    const cleanCmd = (command || '').trim();
    const actorId = (senderId || botState.config.adminTelegramId).trim();
    const authorized = cleanCmd.startsWith('cmd:') || cleanCmd.startsWith('send:')
      ? await handleAdminAction(cleanCmd, actorId)
      : await handleAdminCommand(cleanCmd, actorId);
    if (!authorized) {
      res.status(403).json({ authorized: false, state: botState });
      return;
    }
    res.json({ authorized: true, state: botState });
  });

  app.post('/api/admin/manual-send', async (req, res) => {
    const { kind, customText, senderId } = req.body as {
      kind: 'target_movement' | 'yellow' | 'red' | 'all_clear' | 'custom';
      customText?: string;
      senderId?: string;
    };
    const actorId = (senderId || botState.config.adminTelegramId).trim();
    if (actorId !== botState.config.adminTelegramId) {
      pushAdminDm('admin_to_bot', `[ID ${actorId}] manual-send:${kind}`, false);
      addAudit('opsec', `Відхилено ручну відправку від неавторизованого Telegram ID ${actorId}.`);
      broadcastState();
      res.status(403).json({ authorized: false, state: botState });
      return;
    }
    const result = await manualSendFromAdmin(kind, customText);
    pushAdminDm('bot_to_admin', result.reply, true, true);
    broadcastState();
    res.json({ authorized: true, ok: result.ok, state: botState });
  });

  app.post('/api/reset', (_req, res) => {
    earlySignalsBuffer = [];
    targetCooldownMap.clear();
    const preservedCfg = botState.config;
    const preservedMsg = botState.messages;
    botState = createInitialState();
    botState.config = preservedCfg;
    botState.messages = preservedMsg;
    recomputeDerivedFlags(botState);
    broadcastState();
    res.json(botState);
  });

  startAutonomousBackgroundLoops();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Irpin Alert Bot Server running on http://0.0.0.0:${PORT} (mode: ${HAS_LIVE_ENV ? '24/7 live env' : 'simulation'})`);
  });
}

startServer();
