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
  OblastStatus,
  TargetVector,
} from './src/types/bot.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const STATE_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(STATE_DIR, 'bot_state.json');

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
  channelMode: 'test',
  testChannelId: '-1002199990001',
  prodChannelId: '-1002188880002',
  adminTelegramId: '519482710',
  abkMonitorUrl: 'https://abk-monitor.local',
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

const INITIAL_OBLASTS: OblastStatus[] = [
  { id: 'kyiv-city', nameUk: 'м. Київ', nameEn: 'Kyiv City', alert: false, updatedAt: '' },
  { id: 'kyiv', nameUk: 'Київська область', nameEn: 'Kyiv Oblast', alert: false, updatedAt: '' },
  { id: 'chernihiv', nameUk: 'Чернігівська область', nameEn: 'Chernihiv', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'sumy', nameUk: 'Сумська область', nameEn: 'Sumy', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'zhytomyr', nameUk: 'Житомирська область', nameEn: 'Zhytomyr', alert: false, updatedAt: '' },
  { id: 'rivne', nameUk: 'Рівненська область', nameEn: 'Rivne', alert: false, updatedAt: '' },
  { id: 'volyn', nameUk: 'Волинська область', nameEn: 'Volyn', alert: false, updatedAt: '' },
  { id: 'lviv', nameUk: 'Львівська область', nameEn: 'Lviv', alert: false, updatedAt: '' },
  { id: 'zakarpattia', nameUk: 'Закарпатська область', nameEn: 'Zakarpattia', alert: false, updatedAt: '' },
  { id: 'ivano-frankivsk', nameUk: 'Івано-Франківська область', nameEn: 'Ivano-Frankivsk', alert: false, updatedAt: '' },
  { id: 'ternopil', nameUk: 'Тернопільська область', nameEn: 'Ternopil', alert: false, updatedAt: '' },
  { id: 'chernivtsi', nameUk: 'Чернівецька область', nameEn: 'Chernivtsi', alert: false, updatedAt: '' },
  { id: 'khmelnytskyi', nameUk: 'Хмельницька область', nameEn: 'Khmelnytskyi', alert: false, updatedAt: '' },
  { id: 'vinnytsia', nameUk: 'Вінницька область', nameEn: 'Vinnytsia', alert: false, updatedAt: '' },
  { id: 'cherkasy', nameUk: 'Черкаська область', nameEn: 'Cherkasy', alert: false, updatedAt: '' },
  { id: 'poltava', nameUk: 'Полтавська область', nameEn: 'Poltava', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'kharkiv', nameUk: 'Харківська область', nameEn: 'Kharkiv', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'kirovohrad', nameUk: 'Кіровоградська область', nameEn: 'Kirovohrad', alert: false, updatedAt: '' },
  { id: 'dnipropetrovsk', nameUk: 'Дніпропетровська область', nameEn: 'Dnipropetrovsk', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'donetsk', nameUk: 'Донецька область', nameEn: 'Donetsk', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'luhansk', nameUk: 'Луганська область', nameEn: 'Luhansk', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'zaporizhzhia', nameUk: 'Запорізька область', nameEn: 'Zaporizhzhia', alert: true, alertType: 'air', updatedAt: '' },
  { id: 'kherson', nameUk: 'Херсонська область', nameEn: 'Kherson', alert: true, alertType: 'artillery', updatedAt: '' },
  { id: 'mykolaiv', nameUk: 'Миколаївська область', nameEn: 'Mykolaiv', alert: false, updatedAt: '' },
  { id: 'odesa', nameUk: 'Одеська область', nameEn: 'Odesa', alert: false, updatedAt: '' },
  { id: 'crimea', nameUk: 'АР Крим', nameEn: 'AR Crimea', alert: true, alertType: 'air', updatedAt: '' },
];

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
  if (state.simulatedKyivTime) {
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
    simulatedKyivTime: '11:20',
    simulatedKyivWeekday: 3,
    effectiveKyivTime: '11:20',
    effectiveKyivWeekday: 3,
    withinSchedule: true,
    canPublishToChannel: true,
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
        name: 'Telethon Reader (@irpin_reader)',
        role: 'telethon',
        status: 'online',
        lastSuccessIso: nowIso,
        downSinceIso: null,
        downSeconds: 0,
        adminAlerted: false,
      },
    },
    oblasts: INITIAL_OBLASTS.map((o) => ({ ...o, updatedAt: nowIso })),
    activeVectors: [],
    channelPosts: [],
    adminMessages: [],
    latencyHistory: [
      { id: uid(), event: 'Ініціалізація рушія (in-memory)', detectToSendMs: 38, timestampIso: nowIso },
    ],
    auditLogs: [
      {
        id: uid(),
        timestampIso: nowIso,
        kyivTimeStr: within ? live.hhmm : '11:20',
        category: 'logic',
        message: 'Бот ініціалізовано. Постійне зʼєднання активне, стан завантажено з диску.',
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
  originOblast: string;
  distanceKm: number;
  bearingDeg: number;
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
        config: { ...DEFAULT_CONFIG, ...(raw.config || {}) },
        messages: { ...DEFAULT_MESSAGES, ...(raw.messages || {}) },
      };
    }
  } catch {
    // Fallback cleanly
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
    // Non-fatal in ephemeral containers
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

function publishChannelPost(
  level: AlertLevel,
  text: string,
  reason: string,
  detectStartMs: number,
  replyToMessageId: number | null = null
): number | null {
  const nowIso = new Date().toISOString();
  const eff = getEffectiveClock(botState);
  const channelId =
    botState.config.channelMode === 'production'
      ? botState.config.prodChannelId
      : botState.config.testChannelId;

  // Simulate Telegram 429 check
  if (botState.rateLimitWaitUntilIso && new Date(botState.rateLimitWaitUntilIso).getTime() > Date.now()) {
    addAudit(
      'telegram',
      `Telegram API 429: очікування retry_after ${botState.rateLimitRetryAfterSec}с перед відправкою (${level}).`
    );
  }

  const msgId = ++nextTelegramMsgId;
  const latencyMs = Math.max(24, Math.round(performance.now() - detectStartMs + 28));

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
  addAudit('telegram', `Надіслано #${msgId} у ${botState.config.channelMode === 'production' ? 'бойовий' : 'тестовий'} канал (${latencyMs} мс).`);
  return msgId;
}

function pushAdminDm(direction: 'bot_to_admin' | 'admin_to_bot', text: string, authorized = true) {
  const eff = getEffectiveClock(botState);
  botState.adminMessages.unshift({
    id: uid(),
    direction,
    text,
    timestampIso: new Date().toISOString(),
    kyivTimeStr: eff.hhmm,
    authorized,
  });
  botState.adminMessages = botState.adminMessages.slice(0, 40);
}

function setKyivOblastAlert(active: boolean) {
  const nowIso = new Date().toISOString();
  botState.oblasts = botState.oblasts.map((o) =>
    o.id === 'kyiv' || o.id === 'kyiv-city'
      ? { ...o, alert: active, alertType: active ? 'air' : undefined, updatedAt: nowIso }
      : o
  );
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

  // 1. Telethon early signal injection
  app.post('/api/simulate/telethon-signal', (req, res) => {
    const startMs = performance.now();
    const {
      source = '@kpszsu',
      rawText = 'Зафіксовано БПЛА з Чернігівщини курсом на Київщину / Ірпінь, ~38 км',
      targetKey = 'uav_irpin_nw',
      label = 'БПЛА Shahed → Ірпінь',
      originOblast = 'chernihiv',
      distanceKm = 38,
      bearingDeg = 235,
    } = req.body || {};

    // Check OpSec filter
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
    earlySignalsBuffer.push({ source, targetKey, label, originOblast, distanceKm, bearingDeg, ts: now });

    const matching = earlySignalsBuffer.filter((s) => s.targetKey === targetKey);
    const uniqueSources = Array.from(new Set(matching.map((s) => s.source)));

    if (uniqueSources.length < botState.config.minConfirmSources) {
      const vec: TargetVector = {
        id: uid(),
        label,
        originOblast,
        distanceKm,
        bearingDeg,
        confirmedBy: uniqueSources,
        createdAtIso: new Date().toISOString(),
        status: 'pending_confirmation',
      };
      botState.activeVectors = [vec, ...botState.activeVectors.filter((v) => v.label !== label)].slice(0, 6);
      addAudit(
        'logic',
        `Ранній сигнал від ${source} (${distanceKm} км). Очікування підтвердження (${uniqueSources.length}/${botState.config.minConfirmSources} джерел).`
      );
      broadcastState();
      res.json({ pendingConfirmation: true, state: botState });
      return;
    }

    // Confirmed by 2+ sources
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

    const vec: TargetVector = {
      id: uid(),
      label,
      originOblast,
      distanceKm,
      bearingDeg,
      confirmedBy: uniqueSources,
      createdAtIso: new Date().toISOString(),
      status: 'confirmed',
    };
    botState.activeVectors = [vec, ...botState.activeVectors.filter((v) => v.label !== label)].slice(0, 6);

    // Check escalation to Red if official alert active & within redDistanceKm
    if (botState.officialApiAlertActive && distanceKm <= botState.config.redDistanceKm) {
      if (botState.currentLevel !== 'red') {
        botState.currentLevel = 'red';
        if (canPublishNow()) {
          const msgId = publishChannelPost(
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

    // Early target movement alert
    if (botState.currentLevel === 'clear') {
      botState.currentLevel = 'target_movement';
      targetCooldownMap.set(targetKey, now);
      if (canPublishNow()) {
        const msgId = publishChannelPost(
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
        const msgId = publishChannelPost(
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

  // 2. Official API alert toggle (alerts.in.ua / ukrainealarm.com)
  app.post('/api/simulate/official-alert', (req, res) => {
    const startMs = performance.now();
    const { active, forceRed = false } = req.body as { active: boolean; forceRed?: boolean };

    if (active) {
      setKyivOblastAlert(true);
      if (!botState.officialApiAlertActive) {
        botState.officialApiAlertActive = true;
        const nextLevel: AlertLevel = forceRed ? 'red' : 'yellow';
        botState.currentLevel = nextLevel;
        botState.morningStatusSentForCurrentAlert = botState.withinSchedule;

        const text = nextLevel === 'red' ? botState.messages.redAlert : botState.messages.yellowAlert;
        if (canPublishNow()) {
          const msgId = publishChannelPost(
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
        addAudit('abk', 'ABK Monitor: Київська область та м. Київ підсвічено червоним.');
      } else if (forceRed && botState.currentLevel !== 'red') {
        botState.currentLevel = 'red';
        if (canPublishNow()) {
          const msgId = publishChannelPost(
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
      // Clear official alert
      setKyivOblastAlert(false);
      if (botState.officialApiAlertActive || botState.currentLevel !== 'clear') {
        const wasOfficial = botState.officialApiAlertActive;
        botState.officialApiAlertActive = false;
        botState.currentLevel = 'clear';
        botState.morningStatusSentForCurrentAlert = false;
        botState.activeVectors = [];

        if (wasOfficial) {
          if (canPublishNow(true)) {
            const carryoverNote = botState.carryoverPendingAllClear
              ? 'Перехідний відбій після 17:00 (тривога тривала на кінець графіка)'
              : 'Офіційний відбій по API (reply на останню тривогу)';
            publishChannelPost(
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
          addAudit('abk', 'ABK Monitor: підсвічування Київської області знято.');
        }
      }
    }

    broadcastState();
    res.json(botState);
  });

  // 3. Simulated Europe/Kyiv clock transitions (07:00 & 17:00 rules)
  app.post('/api/simulate/clock', (req, res) => {
    const startMs = performance.now();
    const { time, weekday } = req.body as { time: string | null; weekday?: number };
    const prevWithin = botState.withinSchedule;

    botState.simulatedKyivTime = time;
    if (typeof weekday === 'number') {
      botState.simulatedKyivWeekday = weekday;
    }
    recomputeDerivedFlags(botState);
    const nowWithin = botState.withinSchedule;

    // Crossed 17:00 while alert is active -> arm carryover all-clear
    if (prevWithin && !nowWithin && botState.officialApiAlertActive) {
      botState.carryoverPendingAllClear = true;
      addAudit(
        'schedule',
        `Настав кінець графіка (${botState.effectiveKyivTime}). Тривога активна: відбій усе одно буде надіслано після завершення.`
      );
    }

    // Crossed 07:00 -> if alert already active, send current status ONCE (no batch of night events!)
    if (!prevWithin && nowWithin) {
      if (botState.officialApiAlertActive && !botState.morningStatusSentForCurrentAlert && !botState.paused) {
        const lvl = botState.currentLevel === 'red' ? 'red' : 'yellow';
        const txt = lvl === 'red' ? botState.messages.redAlert : botState.messages.yellowAlert;
        const msgId = publishChannelPost(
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

  // 4. Source outage (>30s -> Admin DM) & failover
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

  // 5. Telegram 429 simulation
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

  // 6. Admin command console (/pause, /resume, /latency, /status)
  app.post('/api/admin/command', (req, res) => {
    const { command, senderId } = req.body as { command: string; senderId?: string };
    const cleanCmd = (command || '').trim();
    const actorId = (senderId || botState.config.adminTelegramId).trim();

    if (actorId !== botState.config.adminTelegramId) {
      pushAdminDm('admin_to_bot', `[ID ${actorId}] ${cleanCmd}`, false);
      addAudit('opsec', `Відхилено команду "${cleanCmd}" від неавторизованого Telegram ID ${actorId}.`);
      broadcastState();
      res.status(403).json({ authorized: false, state: botState });
      return;
    }

    pushAdminDm('admin_to_bot', cleanCmd, true);

    if (cleanCmd === '/pause') {
      botState.paused = true;
      pushAdminDm('bot_to_admin', '⏸ Бота призупинено (/pause). Публікацію в канал вимкнено, збір даних триває.');
      addAudit('telegram', 'Адмін виконав /pause.');
    } else if (cleanCmd === '/resume') {
      botState.paused = false;
      botState.manualOverrideActive = true;
      pushAdminDm('bot_to_admin', '▶️ Роботу бота відновлено (/resume). Увімкнено ручний режим поза розкладом.');
      addAudit('telegram', 'Адмін виконав /resume (ручний режим активний).');
    } else if (cleanCmd === '/schedule') {
      botState.paused = false;
      botState.manualOverrideActive = false;
      pushAdminDm('bot_to_admin', `🗓 Повернуто автоматичний розклад ${botState.config.scheduleStart}–${botState.config.scheduleEnd} Europe/Kyiv.`);
      addAudit('schedule', 'Повернуто автоматичний графік публікацій.');
    } else if (cleanCmd === '/latency') {
      const last = botState.lastEventLatencyMs ?? 0;
      const avg = botState.avgLatencyMs ?? 0;
      pushAdminDm('bot_to_admin', `⏱ Затримка (виявлення → Telegram): остання ${last} мс | середня ${avg} мс`);
      addAudit('logic', `Адмін запросив /latency (${last} мс / сер. ${avg} мс).`);
    } else if (cleanCmd === '/status') {
      pushAdminDm(
        'bot_to_admin',
        `📊 Статус: ${botState.currentLevel.toUpperCase()} | Канал: ${botState.config.channelMode} | Пауза: ${botState.paused ? 'так' : 'ні'} | Графік: ${botState.effectiveKyivTime} (${botState.withinSchedule ? 'активний' : 'тиша'})`
      );
    } else {
      pushAdminDm('bot_to_admin', 'Доступні команди: /pause, /resume, /schedule, /latency, /status');
    }

    broadcastState();
    res.json({ authorized: true, state: botState });
  });

  // 7. ABK Monitor map oblast toggle
  app.post('/api/abk/toggle-oblast', (req, res) => {
    const { oblastId } = req.body as { oblastId: string };
    const nowIso = new Date().toISOString();
    botState.oblasts = botState.oblasts.map((o) =>
      o.id === oblastId ? { ...o, alert: !o.alert, alertType: !o.alert ? 'air' : undefined, updatedAt: nowIso } : o
    );
    const target = botState.oblasts.find((o) => o.id === oblastId);
    if (target) {
      addAudit('abk', `ABK Monitor: ${target.nameUk} → ${target.alert ? 'червона тривога' : 'відбій'}.`);
    }
    broadcastState();
    res.json(botState);
  });

  // 8. Reset simulation state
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

  // Vite dev middleware vs static prod bundle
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
    console.log(`ABK Monitor & Irpin Alert Bot Command Center running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
