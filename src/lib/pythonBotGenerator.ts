import { BotConfig, BotMessages, PythonProjectFile } from '../types/bot';

export function generatePythonProjectFiles(
  config: BotConfig,
  messages: BotMessages
): PythonProjectFile[] {
  const escapePy = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"');

  const channelsPy = config.monitoringChannels
    .map(
      (c) =>
        `    {"handle": "${c.handle}", "title": "${c.title.replace(/"/g, '\\"')}", "priority": ${c.priority}, "enabled": ${c.enabled ? 'True' : 'False'}},`
    )
    .join('\n');

  const activeDaysPy = `[${config.activeDays.join(', ')}]`;

  const messagesPy = `# -*- coding: utf-8 -*-
"""
messages.py — Шаблони повідомлень українською мовою.
Редагуються без зміни основної логіки бота.
"""

MESSAGES = {
    "target_movement": """${escapePy(messages.targetMovement)}""",
    "yellow_alert": """${escapePy(messages.yellowAlert)}""",
    "red_alert": """${escapePy(messages.redAlert)}""",
    "all_clear": """${escapePy(messages.allClear)}""",
}

# Заборонені патерни (ПВО, місця прильотів, точні координати) — фільтр безпеки
OPSEC_FORBIDDEN_PATTERNS = [
    r"\\bппо\\b",
    r"\\bпво\\b",
    r"\\bзрк\\b",
    r"\\bприліт\\w*",
    r"\\bприлет\\w*",
    r"\\bвлучанн\\w*",
    r"\\bуламк\\w*",
    r"вул\\.?\\s+[а-яіїєґА-ЯІЇЄҐ]+",
    r"\\d{2}\\.\\d{4,}\\s*,\\s*\\d{2}\\.\\d{4,}",
]
`;

  const configPy = `# -*- coding: utf-8 -*-
"""
config.py — Уся конфігурація бота тривог для м. Ірпінь.
Секрети читаються виключно зі змінних середовища (GitHub Secrets / Hosting ENV).
"""
import os
from dataclasses import dataclass, field
from typing import List, Dict, Any

@dataclass(frozen=True)
class Secrets:
    BOT_TOKEN: str = os.getenv("BOT_TOKEN", "")
    ALERTS_IN_UA_TOKEN: str = os.getenv("ALERTS_IN_UA_TOKEN", "")
    UKRAINE_ALARM_TOKEN: str = os.getenv("UKRAINE_ALARM_TOKEN", "")
    TELETHON_API_ID: int = int(os.getenv("TELETHON_API_ID", "0") or 0)
    TELETHON_API_HASH: str = os.getenv("TELETHON_API_HASH", "")
    TELETHON_SESSION: str = os.getenv("TELETHON_SESSION", "")
    ABK_API_KEY: str = os.getenv("ABK_API_KEY", "")

CONFIG: Dict[str, Any] = {
    # Інтервал опитування офіційних API (1-2 секунди)
    "POLL_INTERVAL_SEC": ${config.pollIntervalSec},
    "PRIMARY_SOURCE": "${config.primarySource}",
    "BACKUP_SOURCE": "${config.backupSource}",
    "SOURCE_DOWN_ALERT_SEC": ${config.sourceTimeoutAlertSec},

    # Цільовий регіон (Київська область / Бучанський район / Ірпінь)
    "KYIV_OBLAST_UID": 14,
    "IRPIN_HROMADA_ID": "1097",
    "IRPIN_COORDS": (50.5218, 30.2506),

    # Графік публікації в канал (Europe/Kyiv)
    "TIMEZONE": "Europe/Kyiv",
    "SCHEDULE_START": "${config.scheduleStart}",
    "SCHEDULE_END": "${config.scheduleEnd}",
    "ACTIVE_WEEKDAYS": ${activeDaysPy},  # 1=Пн .. 7=Нд

    # Правила ранніх сигналів та рівнів тривоги
    "MIN_CONFIRM_SOURCES": ${config.minConfirmSources},
    "CONFIRM_WINDOW_SEC": ${config.confirmWindowSec},
    "TARGET_COOLDOWN_MIN": ${config.targetCooldownMin},
    "YELLOW_DISTANCE_KM": ${config.yellowDistanceKm},
    "RED_DISTANCE_KM": ${config.redDistanceKm},

    # Режим каналу: "test" перед бойовим або "production"
    "CHANNEL_MODE": os.getenv("CHANNEL_MODE", "${config.channelMode}"),
    "TEST_CHANNEL_ID": os.getenv("TEST_CHANNEL_ID", "${config.testChannelId}"),
    "PROD_CHANNEL_ID": os.getenv("PROD_CHANNEL_ID", "${config.prodChannelId}"),
    "ADMIN_TELEGRAM_ID": int(os.getenv("ADMIN_TELEGRAM_ID", "${config.adminTelegramId}") or 0),

    # Інтеграція з картою ABK Monitor
    "ABK_MONITOR_URL": os.getenv("ABK_MONITOR_URL", "${config.abkMonitorUrl}"),
    "STATE_FILE": os.getenv("STATE_FILE", "data/bot_state.json"),

    # Моніторингові канали та їх пріоритет (Telethon reader)
    "MONITORING_CHANNELS": [
${channelsPy}
    ],
}
`;

  const stateStorePy = `# -*- coding: utf-8 -*-
"""
state_store.py — Атомарне збереження стану на диск без запитів у гарячому циклі.
Гарантує, що після перезапуску старі тривоги не дублюються.
"""
import json
import os
from dataclasses import dataclass, asdict
from typing import Optional

@dataclass
class BotState:
    current_level: str = "clear"  # clear | target_movement | yellow | red
    official_api_active: bool = False
    last_alert_message_id: Optional[int] = None
    carryover_pending_all_clear: bool = False
    morning_status_sent: bool = False
    paused: bool = False
    manual_override: bool = False
    last_message_iso: Optional[str] = None

class StateStore:
    def __init__(self, path: str):
        self.path = path
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        self.state = self._load()

    def _load(self) -> BotState:
        if not os.path.exists(self.path):
            return BotState()
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                raw = json.load(f)
            return BotState(**{k: v for k, v in raw.items() if k in BotState.__dataclass_fields__})
        except Exception:
            return BotState()

    def save(self) -> None:
        tmp = f"{self.path}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(asdict(self.state), f, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)
`;

  const alertsClientPy = `# -*- coding: utf-8 -*-
"""
alerts_client.py — Опитування офіційних API тривог (alerts.in.ua + ukrainealarm.com)
з автоматичним резервуванням та контролем простою > 30с.
"""
import time
from typing import Tuple, List, Dict, Any
import aiohttp

class AlertsClient:
    def __init__(self, session: aiohttp.ClientSession, primary_token: str, backup_token: str):
        self.session = session
        self.primary_token = primary_token
        self.backup_token = backup_token
        self.primary_down_since: float | None = None
        self.backup_down_since: float | None = None
        self.active_source = "alerts.in.ua"

    async def fetch_active_alerts(self, oblast_uid: int) -> Tuple[bool, List[Dict[str, Any]], str]:
        """Повертає (is_kyiv_oblast_active, all_active_regions, source_used)."""
        try:
            active, regions = await self._fetch_alerts_in_ua(oblast_uid)
            self.primary_down_since = None
            self.active_source = "alerts.in.ua"
            return active, regions, self.active_source
        except Exception:
            if self.primary_down_since is None:
                self.primary_down_since = time.monotonic()

        # Резервне джерело ukrainealarm.com
        try:
            active, regions = await self._fetch_ukrainealarm(oblast_uid)
            self.backup_down_since = None
            self.active_source = "ukrainealarm.com"
            return active, regions, self.active_source
        except Exception as exc:
            if self.backup_down_since is None:
                self.backup_down_since = time.monotonic()
            raise RuntimeError(f"Усі офіційні API недоступні: {exc}") from exc

    async def _fetch_alerts_in_ua(self, oblast_uid: int) -> Tuple[bool, List[Dict[str, Any]]]:
        url = "https://api.alerts.in.ua/v1/alerts/active.json"
        headers = {"Authorization": f"Bearer {self.primary_token}"}
        async with self.session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=2.0)) as resp:
            resp.raise_for_status()
            data = await resp.json()
            alerts = data.get("alerts", [])
            active = any(a.get("location_uid") == str(oblast_uid) for a in alerts)
            return active, alerts

    async def _fetch_ukrainealarm(self, oblast_uid: int) -> Tuple[bool, List[Dict[str, Any]]]:
        url = f"https://api.ukrainealarm.com/api/v3/alerts/{oblast_uid}"
        headers = {"Authorization": self.backup_token}
        async with self.session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=2.0)) as resp:
            resp.raise_for_status()
            data = await resp.json()
            active = bool(data and data[0].get("activeAlerts"))
            return active, data
`;

  const telethonPy = `# -*- coding: utf-8 -*-
"""
telethon_listener.py — Подійне читання моніторингових каналів через окремий
акаунт-читач Telethon (без опитування).
"""
import re
from typing import Callable, Awaitable, Dict, Any
from telethon import TelegramClient, events
from telethon.sessions import StringSession
from messages import OPSEC_FORBIDDEN_PATTERNS

TARGET_KEYWORDS = ("ірпінь", "буча", "гостомель", "київщин", "шахед", "бпла", "ракета", "ціль")
DISTANCE_RE = re.compile(r"(\\d{1,3})\\s*км", re.IGNORECASE)

def sanitize_opsec(text: str) -> tuple[bool, str]:
    """Блокує публікацію місць роботи ППО або місць прильотів."""
    for pattern in OPSEC_FORBIDDEN_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            return False, ""
    return True, text

async def start_telethon_listener(
    api_id: int,
    api_hash: str,
    session_str: str,
    channels: list[Dict[str, Any]],
    on_signal: Callable[[Dict[str, Any]], Awaitable[None]],
) -> TelegramClient:
    client = TelegramClient(StringSession(session_str), api_id, api_hash)
    enabled = {c["handle"].lstrip("@").lower(): c for c in channels if c.get("enabled")}

    @client.on(events.NewMessage(chats=list(enabled.keys())))
    async def handle_new_message(event):
        raw_text = event.raw_text or ""
        lower = raw_text.lower()
        if not any(kw in lower for kw in TARGET_KEYWORDS):
            return

        ok, _ = sanitize_opsec(raw_text)
        if not ok:
            # Сигнал містить чутливі дані (ППО / приліт) — відхиляємо
            return

        dist_match = DISTANCE_RE.search(raw_text)
        distance_km = int(dist_match.group(1)) if dist_match else 45
        chat = await event.get_chat()
        username = (getattr(chat, "username", "") or "").lower()
        meta = enabled.get(username, {"priority": 1, "handle": f"@{username}"})

        await on_signal({
            "source": meta["handle"],
            "priority": meta["priority"],
            "distance_km": distance_km,
            "target_key": "air_target_kyiv_nw",
            "detected_at_perf": event.date.timestamp(),
        })

    await client.start()
    return client
`;

  const abkClientPy = `# -*- coding: utf-8 -*-
"""
abk_client.py — Надсилання подій бота на карту ABK Monitor
(підсвітка областей та статус у панелі адміністратора).
"""
import aiohttp
from typing import Dict, Any

class ABKMonitorClient:
    def __init__(self, session: aiohttp.ClientSession, base_url: str, api_key: str):
        self.session = session
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key

    async def push_event(self, payload: Dict[str, Any]) -> None:
        if not self.base_url:
            return
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        try:
            async with self.session.post(
                f"{self.base_url}/api/abk/events",
                json=payload,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=1.5),
            ) as resp:
                resp.raise_for_status()
        except Exception:
            # Не блокуємо основний цикл Telegram при тимчасовому таймауті карти
            pass
`;

  const botPy = `# -*- coding: utf-8 -*-
"""
bot.py — Головний асинхронний рушій бота тривог для м. Ірпінь.
Працює повністю в пам'яті з постійними з'єднаннями (без холодних стартів).
"""
import asyncio
import time
from datetime import datetime
from zoneinfo import ZoneInfo
import aiohttp

from config import CONFIG, Secrets
from messages import MESSAGES
from state_store import StateStore
from alerts_client import AlertsClient
from telethon_listener import start_telethon_listener
from abk_client import ABKMonitorClient

KYIV_TZ = ZoneInfo(CONFIG["TIMEZONE"])

class IrpinAlertBot:
    def __init__(self):
        self.secrets = Secrets()
        self.store = StateStore(CONFIG["STATE_FILE"])
        self.state = self.store.state
        self.session: aiohttp.ClientSession | None = None
        self.alerts_client: AlertsClient | None = None
        self.abk_client: ABKMonitorClient | None = None
        self.early_signals: list[dict] = []
        self.last_target_sent_ts: dict[str, float] = {}
        self.latency_samples: list[float] = []
        self.was_within_schedule = False
        self.primary_alerted_down = False

    def target_channel_id(self) -> str:
        if CONFIG["CHANNEL_MODE"] == "production":
            return CONFIG["PROD_CHANNEL_ID"]
        return CONFIG["TEST_CHANNEL_ID"]

    def is_within_schedule(self, now: datetime) -> bool:
        if now.isoweekday() not in CONFIG["ACTIVE_WEEKDAYS"]:
            return False
        hhmm = now.strftime("%H:%M")
        return CONFIG["SCHEDULE_START"] <= hhmm < CONFIG["SCHEDULE_END"]

    def can_publish(self, now: datetime, is_all_clear: bool = False) -> bool:
        if self.state.paused:
            return False
        if self.state.manual_override:
            return True
        if is_all_clear and self.state.carryover_pending_all_clear:
            return True
        return self.is_within_schedule(now)

    async def tg_request(self, method: str, payload: dict) -> dict | None:
        assert self.session is not None
        url = f"https://api.telegram.org/bot{self.secrets.BOT_TOKEN}/{method}"
        while True:
            async with self.session.post(url, json=payload) as resp:
                if resp.status == 429:
                    data = await resp.json()
                    retry_after = data.get("parameters", {}).get("retry_after", 3)
                    await asyncio.sleep(float(retry_after))
                    continue
                if resp.status >= 400:
                    return None
                return await resp.json()

    async def send_channel(self, text: str, reply_to: int | None = None, detect_perf: float | None = None) -> int | None:
        payload = {
            "chat_id": self.target_channel_id(),
            "text": text,
            "disable_web_page_preview": True,
        }
        if reply_to:
            payload["reply_to_message_id"] = reply_to
        res = await self.tg_request("sendMessage", payload)
        if detect_perf is not None:
            latency_ms = (time.perf_counter() - detect_perf) * 1000.0
            self.latency_samples.append(latency_ms)
            self.latency_samples = self.latency_samples[-50:]
        self.state.last_message_iso = datetime.now(KYIV_TZ).isoformat()
        self.store.save()
        if res and res.get("ok"):
            return res["result"]["message_id"]
        return None

    async def notify_admin(self, text: str) -> None:
        if not CONFIG["ADMIN_TELEGRAM_ID"]:
            return
        await self.tg_request("sendMessage", {
            "chat_id": CONFIG["ADMIN_TELEGRAM_ID"],
            "text": text,
        })

    async def on_early_signal(self, sig: dict) -> None:
        detect_perf = time.perf_counter()
        now_mono = time.monotonic()
        window = CONFIG["CONFIRM_WINDOW_SEC"]
        self.early_signals = [s for s in self.early_signals if now_mono - s["ts"] <= window]
        self.early_signals.append({**sig, "ts": now_mono})

        unique_sources = {s["source"] for s in self.early_signals}
        if len(unique_sources) < CONFIG["MIN_CONFIRM_SOURCES"]:
            return

        # Перевірка інтервалу на одну ціль
        tkey = sig["target_key"]
        cooldown_sec = CONFIG["TARGET_COOLDOWN_MIN"] * 60
        if now_mono - self.last_target_sent_ts.get(tkey, 0.0) < cooldown_sec:
            return

        now_kyiv = datetime.now(KYIV_TZ)
        if self.state.current_level in ("clear",) and self.can_publish(now_kyiv):
            msg_id = await self.send_channel(MESSAGES["target_movement"], detect_perf=detect_perf)
            if msg_id:
                self.last_target_sent_ts[tkey] = now_mono
                self.state.current_level = "target_movement"
                self.state.last_alert_message_id = msg_id
                self.store.save()

        # Ескалація за відстанню до Ірпеня (якщо тривога вже активна)
        dist = sig["distance_km"]
        if self.state.official_api_active and dist <= CONFIG["RED_DISTANCE_KM"] and self.state.current_level != "red":
            if self.can_publish(now_kyiv):
                msg_id = await self.send_channel(MESSAGES["red_alert"], detect_perf=detect_perf)
                if msg_id:
                    self.state.current_level = "red"
                    self.state.last_alert_message_id = msg_id
                    self.store.save()

    async def poll_official_loop(self) -> None:
        assert self.alerts_client is not None and self.abk_client is not None
        while True:
            detect_perf = time.perf_counter()
            now_kyiv = datetime.now(KYIV_TZ)
            in_sched = self.is_within_schedule(now_kyiv)

            # Перехід у 17:00: якщо тривога активна — фіксуємо перехідний відбій
            if self.was_within_schedule and not in_sched and self.state.official_api_active:
                self.state.carryover_pending_all_clear = True
                self.store.save()

            # Перехід у 07:00: якщо тривога вже триває — надсилаємо актуальний статус ОДИН РАЗ
            if not self.was_within_schedule and in_sched:
                if self.state.official_api_active and not self.state.morning_status_sent and not self.state.paused:
                    text = MESSAGES["red_alert"] if self.state.current_level == "red" else MESSAGES["yellow_alert"]
                    msg_id = await self.send_channel(text, detect_perf=detect_perf)
                    if msg_id:
                        self.state.last_alert_message_id = msg_id
                        self.state.morning_status_sent = True
                        self.store.save()

            self.was_within_schedule = in_sched

            try:
                is_active, regions, source = await self.alerts_client.fetch_active_alerts(CONFIG["KYIV_OBLAST_UID"])
                self.primary_alerted_down = False
                await self.abk_client.push_event({
                    "kyiv_oblast_active": is_active,
                    "bot_level": self.state.current_level,
                    "last_message_iso": self.state.last_message_iso,
                    "source": source,
                })

                if is_active and not self.state.official_api_active:
                    # Нова офіційна тривога -> Жовтий рівень
                    self.state.official_api_active = True
                    self.state.current_level = "yellow"
                    self.state.morning_status_sent = in_sched
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["yellow_alert"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif not is_active and self.state.official_api_active:
                    # Офіційний відбій -> Reply на останнє повідомлення тривоги
                    self.state.official_api_active = False
                    self.state.current_level = "clear"
                    self.state.morning_status_sent = False
                    if self.can_publish(now_kyiv, is_all_clear=True):
                        await self.send_channel(
                            MESSAGES["all_clear"],
                            reply_to=self.state.last_alert_message_id,
                            detect_perf=detect_perf,
                        )
                    self.state.carryover_pending_all_clear = False
                    self.store.save()

            except Exception as exc:
                down_since = self.alerts_client.primary_down_since
                if down_since and (time.monotonic() - down_since) > CONFIG["SOURCE_DOWN_ALERT_SEC"]:
                    if not self.primary_alerted_down:
                        self.primary_alerted_down = True
                        await self.notify_admin(f"⚠️ Джерело тривог недоступне > {CONFIG['SOURCE_DOWN_ALERT_SEC']}с: {exc}")

            await asyncio.sleep(CONFIG["POLL_INTERVAL_SEC"])

    async def admin_commands_loop(self) -> None:
        offset = 0
        while True:
            res = await self.tg_request("getUpdates", {"offset": offset, "timeout": 25})
            if res and res.get("ok"):
                for upd in res.get("result", []):
                    offset = upd["update_id"] + 1
                    msg = upd.get("message") or {}
                    from_id = msg.get("from", {}).get("id")
                    text = (msg.get("text") or "").strip()
                    if from_id != CONFIG["ADMIN_TELEGRAM_ID"]:
                        continue
                    if text == "/pause":
                        self.state.paused = True
                        self.store.save()
                        await self.notify_admin("⏸ Бот призупинено (/pause).")
                    elif text == "/resume":
                        self.state.paused = False
                        self.state.manual_override = True
                        self.store.save()
                        await self.notify_admin("▶️ Роботу бота відновлено (ручний режим активний).")
                    elif text == "/latency":
                        avg = sum(self.latency_samples) / len(self.latency_samples) if self.latency_samples else 0.0
                        last = self.latency_samples[-1] if self.latency_samples else 0.0
                        await self.notify_admin(f"⏱ Затримка: остання {last:.1f} мс | середня {avg:.1f} мс")
            await asyncio.sleep(0.5)

    async def run(self) -> None:
        connector = aiohttp.TCPConnector(limit=20, keepalive_timeout=60)
        async with aiohttp.ClientSession(connector=connector) as session:
            self.session = session
            self.alerts_client = AlertsClient(
                session,
                self.secrets.ALERTS_IN_UA_TOKEN,
                self.secrets.UKRAINE_ALARM_TOKEN,
            )
            self.abk_client = ABKMonitorClient(
                session,
                CONFIG["ABK_MONITOR_URL"],
                self.secrets.ABK_API_KEY,
            )
            if self.secrets.TELETHON_API_ID and self.secrets.TELETHON_SESSION:
                await start_telethon_listener(
                    self.secrets.TELETHON_API_ID,
                    self.secrets.TELETHON_API_HASH,
                    self.secrets.TELETHON_SESSION,
                    CONFIG["MONITORING_CHANNELS"],
                    self.on_early_signal,
                )
            await asyncio.gather(
                self.poll_official_loop(),
                self.admin_commands_loop(),
            )

if __name__ == "__main__":
    asyncio.run(IrpinAlertBot().run())
`;

  const requirementsTxt = `aiohttp>=3.11.0
telethon>=1.37.0
tzdata>=2024.2
`;

  const dockerfile = `FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN mkdir -p /app/data

ENV PYTHONUNBUFFERED=1
CMD ["python", "bot.py"]
`;

  const flyToml = `app = "irpin-alert-bot"
primary_region = "waw"

[build]
  dockerfile = "Dockerfile"

[[mounts]]
  source = "bot_data"
  destination = "/app/data"

[processes]
  worker = "python bot.py"
`;

  const githubDeployYml = `name: Deploy Irpin Alert Bot

on:
  push:
    branches: [ "main" ]

# ВАЖЛИВО: не використовуйте schedule/cron у GitHub Actions (затримка >= 5 хв).
# Бот деплоїться як постійний worker-сервіс (Fly.io / Railway / VPS).
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: superfly/flyctl-actions/setup-flyctl@master
      - run: flyctl deploy --remote-only
        env:
          FLY_API_TOKEN: \${{ secrets.FLY_API_TOKEN }}
`;

  const envExample = `# Усі секрети зберігаються лише у GitHub Secrets / змінних хостингу
BOT_TOKEN=
ALERTS_IN_UA_TOKEN=
UKRAINE_ALARM_TOKEN=
TELETHON_API_ID=
TELETHON_API_HASH=
TELETHON_SESSION=
ADMIN_TELEGRAM_ID=${config.adminTelegramId}
CHANNEL_MODE=${config.channelMode}
TEST_CHANNEL_ID=${config.testChannelId}
PROD_CHANNEL_ID=${config.prodChannelId}
ABK_MONITOR_URL=${config.abkMonitorUrl}
ABK_API_KEY=
`;

  return [
    {
      path: 'bot.py',
      language: 'python',
      description: 'Головний асинхронний процес бота (розклад, рівні тривог, 429 retry, /pause, /resume, /latency)',
      content: botPy,
    },
    {
      path: 'config.py',
      language: 'python',
      description: 'Центральна конфігурація CONFIG (джерела, пріоритети каналів, розклад Europe/Kyiv, відстані)',
      content: configPy,
    },
    {
      path: 'messages.py',
      language: 'python',
      description: 'Українські шаблони повідомлень та OpSec-фільтр без зміни логіки',
      content: messagesPy,
    },
    {
      path: 'alerts_client.py',
      language: 'python',
      description: 'Клієнт офіційних API (alerts.in.ua + резерв ukrainealarm.com) з опитуванням 1-2с',
      content: alertsClientPy,
    },
    {
      path: 'telethon_listener.py',
      language: 'python',
      description: 'Подійний Telethon-слухач окремого акаунту-читача з перевіркою ППО/прильотів',
      content: telethonPy,
    },
    {
      path: 'state_store.py',
      language: 'python',
      description: 'Персистентне збереження стану після перезапуску',
      content: stateStorePy,
    },
    {
      path: 'abk_client.py',
      language: 'python',
      description: 'Інтеграція з картою ABK Monitor та панеллю адміністратора',
      content: abkClientPy,
    },
    {
      path: 'requirements.txt',
      language: 'text',
      description: 'Залежності Python 3.12',
      content: requirementsTxt,
    },
    {
      path: 'Dockerfile',
      language: 'dockerfile',
      description: 'Контейнер для постійного 24/7 запуску на VPS / Railway / Fly.io',
      content: dockerfile,
    },
    {
      path: 'fly.toml',
      language: 'toml',
      description: 'Конфігурація постійного worker-процесу на Fly.io (без холодних стартів)',
      content: flyToml,
    },
    {
      path: '.github/workflows/deploy.yml',
      language: 'yaml',
      description: 'CI/CD автодеплой з GitHub при push у main',
      content: githubDeployYml,
    },
    {
      path: '.env.example',
      language: 'text',
      description: 'Шаблон змінних середовища (токени не потрапляють у код)',
      content: envExample,
    },
  ];
}
