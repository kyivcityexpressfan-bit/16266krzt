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
config.py — Уся конфігурація бота тривог для м. Ірпінь (Бучанський район).
Працює без ADMIN_TELEGRAM_ID; основне джерело — ТГК єТривога (@UkraineAlarmSignal).
"""
import os
from dataclasses import dataclass
from typing import Dict, Any

@dataclass(frozen=True)
class Secrets:
    BOT_TOKEN: str = os.getenv("BOT_TOKEN", "")
    ALERTS_IN_UA_TOKEN: str = os.getenv("ALERTS_IN_UA_TOKEN", "")
    UKRAINE_ALARM_TOKEN: str = os.getenv("UKRAINE_ALARM_TOKEN", "")
    TELETHON_API_ID: int = int(os.getenv("TELETHON_API_ID", "0") or 0)
    TELETHON_API_HASH: str = os.getenv("TELETHON_API_HASH", "")
    TELETHON_SESSION: str = os.getenv("TELETHON_SESSION", "")

CONFIG: Dict[str, Any] = {
    # Інтервал опитування ТГК єТривога та API (1-2 секунди)
    "POLL_INTERVAL_SEC": ${config.pollIntervalSec},
    "PRIMARY_SOURCE": "${config.primarySource}",
    "BACKUP_SOURCE": "${config.backupSource}",
    "SOURCE_DOWN_ALERT_SEC": ${config.sourceTimeoutAlertSec},

    # Цільовий район: Бучанський район (Ірпінь) у ТГК єТривога
    "ETRYVOGA_CHANNEL_URL": "https://t.me/s/UkraineAlarmSignal",
    "TARGET_KEYWORDS_BUCHA": [
        "бучанський район",
        "бучанськ",
        "ірпінь",
        "ірпінськ",
        "буча",
        "гостомель",
    ],
    "KYIV_OBLAST_UID": 14,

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

    "STATE_FILE": os.getenv("STATE_FILE", "data/bot_state.json"),

    # Додаткові моніторингові канали (Telethon reader, за потреби)
    "MONITORING_CHANNELS": [
${channelsPy}
    ],
}
`;

  const stateStorePy = `# -*- coding: utf-8 -*-
"""
state_store.py — Атомарне збереження стану на диск без запитів у гарячому циклі.
"""
import json
import os
from dataclasses import dataclass, asdict, field
from typing import Optional, List

@dataclass
class BotState:
    current_level: str = "clear"  # clear | target_movement | yellow | red
    official_api_active: bool = False
    last_alert_message_id: Optional[int] = None
    carryover_pending_all_clear: bool = False
    morning_status_sent: bool = False
    paused: bool = False
    manual_override: bool = False
    channel_mode: str = ""
    last_etryvoga_post_id: int = 0
    admin_chat_ids: List[int] = field(default_factory=list)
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
alerts_client.py — Читання тривог для Бучанського району з ТГК єТривога
(t.me/UkraineAlarmSignal) без потреби в токенах, із резервом на alerts.in.ua / ukrainealarm.com.
"""
import html
import re
import time
from typing import Optional, Tuple, List
import aiohttp

POST_RE = re.compile(
    r'data-post="UkraineAlarmSignal/(\\d+)".*?tgme_widget_message_text[^>]*>(.*?)</div>',
    re.S,
)
TAG_RE = re.compile(r"<[^>]+>")

class AlertsClient:
    def __init__(
        self,
        session: aiohttp.ClientSession,
        etryvoga_url: str,
        bucha_keywords: List[str],
        primary_token: str = "",
        backup_token: str = "",
    ):
        self.session = session
        self.etryvoga_url = etryvoga_url
        self.bucha_keywords = [k.lower() for k in bucha_keywords]
        self.primary_token = primary_token
        self.backup_token = backup_token
        self.primary_down_since: float | None = None
        self.active_source = "etryvoga"
        self.initialized_baseline = False

    def _parse_bucha_level(self, text: str) -> Optional[str]:
        low = text.lower()
        if not any(kw in low for kw in self.bucha_keywords):
            return None
        if "відбій" in low or "🟢" in text:
            return "clear"
        if "червон" in low or "🔴" in text or "баліст" in low or "ракетн" in low:
            return "red"
        if "бпла" in low or "шахед" in low or "🛸" in text:
            return "target_movement"
        if "жовт" in low or "🟡" in text or "тривог" in low:
            return "yellow"
        return "yellow"

    async def fetch_bucha_status(
        self, last_seen_post_id: int, oblast_uid: int
    ) -> Tuple[Optional[str], int, str]:
        """
        Повертає (detected_level, newest_post_id, source_used).
        detected_level може бути: None (немає нових подій), 'clear', 'target_movement', 'yellow', 'red'.
        """
        try:
            level, newest_id = await self._fetch_etryvoga(last_seen_post_id)
            self.primary_down_since = None
            self.active_source = "etryvoga (ТГК єТривога)"
            return level, newest_id, self.active_source
        except Exception as exc:
            if self.primary_down_since is None:
                self.primary_down_since = time.monotonic()

            # Резервне джерело, якщо задано токен
            if self.primary_token:
                active = await self._fetch_alerts_in_ua(oblast_uid)
                self.active_source = "alerts.in.ua (резерв)"
                return ("yellow" if active else "clear"), last_seen_post_id, self.active_source
            if self.backup_token:
                active = await self._fetch_ukrainealarm(oblast_uid)
                self.active_source = "ukrainealarm.com (резерв)"
                return ("yellow" if active else "clear"), last_seen_post_id, self.active_source
            raise RuntimeError(f"ТГК єТривога тимчасово недоступний: {exc}") from exc

    async def _fetch_etryvoga(self, last_seen_post_id: int) -> Tuple[Optional[str], int]:
        headers = {"User-Agent": "Mozilla/5.0"}
        async with self.session.get(
            self.etryvoga_url,
            headers=headers,
            timeout=aiohttp.ClientTimeout(total=3.0),
        ) as resp:
            resp.raise_for_status()
            body = await resp.text()

        matches = POST_RE.findall(body)
        if not matches:
            return None, last_seen_post_id

        newest_id = max(int(pid) for pid, _ in matches)

        # Перший старт без стану: запамʼятовуємо поточний пост, щоб не слати старі нічні події
        if not self.initialized_baseline and last_seen_post_id == 0:
            self.initialized_baseline = True
            latest_bucha = None
            for pid_str, raw_html in matches:
                clean = TAG_RE.sub(" ", html.unescape(raw_html)).strip()
                lvl = self._parse_bucha_level(clean)
                if lvl is not None:
                    latest_bucha = lvl
            return latest_bucha, newest_id

        self.initialized_baseline = True
        detected_level: Optional[str] = None
        for pid_str, raw_html in matches:
            pid = int(pid_str)
            if pid <= last_seen_post_id:
                continue
            clean = TAG_RE.sub(" ", html.unescape(raw_html)).strip()
            lvl = self._parse_bucha_level(clean)
            if lvl is not None:
                detected_level = lvl

        return detected_level, max(last_seen_post_id, newest_id)

    async def _fetch_alerts_in_ua(self, oblast_uid: int) -> bool:
        url = "https://api.alerts.in.ua/v1/alerts/active.json"
        headers = {"Authorization": f"Bearer {self.primary_token}"}
        async with self.session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=2.0)) as resp:
            resp.raise_for_status()
            data = await resp.json()
            return any(str(a.get("location_uid")) == str(oblast_uid) for a in data.get("alerts", []))

    async def _fetch_ukrainealarm(self, oblast_uid: int) -> bool:
        url = f"https://api.ukrainealarm.com/api/v3/alerts/{oblast_uid}"
        headers = {"Authorization": self.backup_token}
        async with self.session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=2.0)) as resp:
            resp.raise_for_status()
            data = await resp.json()
            return bool(data and data[0].get("activeAlerts"))
`;

  const telethonPy = `# -*- coding: utf-8 -*-
"""
telethon_listener.py — Подійне читання моніторингових каналів через окремий
акаунт-читач Telethon (за бажанням, якщо задані TELETHON_* змінні).
"""
import re
import time
from typing import Callable, Awaitable, Dict, Any
from telethon import TelegramClient, events
from telethon.sessions import StringSession
from messages import OPSEC_FORBIDDEN_PATTERNS

TARGET_KEYWORDS = ("ірпінь", "буча", "бучанськ", "гостомель", "шахед", "бпла", "ракета", "ціль")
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
        detect_perf = time.perf_counter()
        raw_text = event.raw_text or ""
        lower = raw_text.lower()
        if not any(kw in lower for kw in TARGET_KEYWORDS):
            return

        ok, _ = sanitize_opsec(raw_text)
        if not ok:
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
            "target_key": "air_target_bucha_irpin",
            "detect_perf": detect_perf,
        })

    await client.start()
    return client
`;

  const botPy = `# -*- coding: utf-8 -*-
"""
bot.py — Автономний 24/7 бот тривог для м. Ірпінь (Бучанський район).
Джерело тривог: ТГК єТривога (t.me/UkraineAlarmSignal) + резервні API.
Працює без ADMIN_TELEGRAM_ID — будь-хто, хто відкриє /start або /menu, бачить меню керування.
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
from telethon_listener import start_telethon_listener, sanitize_opsec

KYIV_TZ = ZoneInfo(CONFIG["TIMEZONE"])

class IrpinAlertBot:
    def __init__(self):
        self.secrets = Secrets()
        self.store = StateStore(CONFIG["STATE_FILE"])
        self.state = self.store.state
        self.session: aiohttp.ClientSession | None = None
        self.alerts_client: AlertsClient | None = None
        self.early_signals: list[dict] = []
        self.last_target_sent_ts: dict[str, float] = {}
        self.latency_samples: list[float] = []
        self.was_within_schedule = self.is_within_schedule(datetime.now(KYIV_TZ))
        self.primary_alerted_down = False
        self.awaiting_custom_text_chats: set[int] = set()

    def active_channel_mode(self) -> str:
        return self.state.channel_mode or CONFIG["CHANNEL_MODE"]

    def target_channel_id(self) -> str:
        if self.active_channel_mode() == "production":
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

    def remember_admin_chat(self, chat_id: int) -> None:
        if chat_id and chat_id not in self.state.admin_chat_ids:
            self.state.admin_chat_ids.append(chat_id)
            self.state.admin_chat_ids = self.state.admin_chat_ids[-10:]
            self.store.save()

    def build_admin_menu(self) -> dict:
        mode_label = "📢 Бойовий канал" if self.active_channel_mode() == "production" else "🧪 Тестовий канал"
        pause_btn = (
            {"text": "▶️ Відновити", "callback_data": "cmd:resume"}
            if self.state.paused
            else {"text": "⏸ Пауза", "callback_data": "cmd:pause"}
        )
        return {
            "inline_keyboard": [
                [
                    {"text": "✈️ Рух цілі", "callback_data": "send:target_movement"},
                    {"text": "🟡 Жовтий рівень", "callback_data": "send:yellow"},
                ],
                [
                    {"text": "🔴 Червоний рівень", "callback_data": "send:red"},
                    {"text": "🟢 Відбій (reply)", "callback_data": "send:all_clear"},
                ],
                [
                    {"text": "✍️ Написати свій текст у канал", "callback_data": "cmd:custom_text"},
                ],
                [
                    pause_btn,
                    {"text": "🗓 Графік 07–17", "callback_data": "cmd:schedule"},
                ],
                [
                    {"text": "📊 Статус", "callback_data": "cmd:status"},
                    {"text": "⏱ Затримка", "callback_data": "cmd:latency"},
                ],
                [
                    {"text": f"Канал: {mode_label} (змінити)", "callback_data": "cmd:toggle_channel"},
                ],
            ]
        }

    def format_status_text(self) -> str:
        mode = "Бойовий" if self.active_channel_mode() == "production" else "Тестовий"
        work = "На паузі" if self.state.paused else ("Ручний режим" if self.state.manual_override else "За графіком")
        return (
            f"🎛 Меню бота (Ірпінь · Бучанський район)\\n"
            f"• Джерело: ТГК єТривога\\n"
            f"• Поточний рівень: {self.state.current_level.upper()}\\n"
            f"• Канал: {mode} ({self.target_channel_id()})\\n"
            f"• Режим роботи: {work}\\n"
            f"• Останнє повідомлення: {self.state.last_message_iso or 'ще не було'}"
        )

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

    async def reply_chat(self, chat_id: int, text: str, reply_markup: dict | None = None) -> None:
        payload: dict = {"chat_id": chat_id, "text": text}
        if reply_markup:
            payload["reply_markup"] = reply_markup
        await self.tg_request("sendMessage", payload)

    async def notify_all_admins(self, text: str) -> None:
        for cid in self.state.admin_chat_ids:
            await self.reply_chat(cid, text)

    async def manual_send_preset(self, kind: str) -> str:
        detect_perf = time.perf_counter()
        if kind == "target_movement":
            msg_id = await self.send_channel(MESSAGES["target_movement"], detect_perf=detect_perf)
            if msg_id:
                self.state.current_level = "target_movement"
                self.state.last_alert_message_id = msg_id
                self.store.save()
                return f"✈️ Надіслано «Рух цілі» (#{msg_id})"
        elif kind == "yellow":
            msg_id = await self.send_channel(MESSAGES["yellow_alert"], detect_perf=detect_perf)
            if msg_id:
                self.state.official_api_active = True
                self.state.current_level = "yellow"
                self.state.last_alert_message_id = msg_id
                self.store.save()
                return f"🟡 Надіслано «Жовтий рівень» (#{msg_id})"
        elif kind == "red":
            msg_id = await self.send_channel(MESSAGES["red_alert"], detect_perf=detect_perf)
            if msg_id:
                self.state.official_api_active = True
                self.state.current_level = "red"
                self.state.last_alert_message_id = msg_id
                self.store.save()
                return f"🔴 Надіслано «Червоний рівень» (#{msg_id})"
        elif kind == "all_clear":
            msg_id = await self.send_channel(
                MESSAGES["all_clear"],
                reply_to=self.state.last_alert_message_id,
                detect_perf=detect_perf,
            )
            if msg_id:
                self.state.official_api_active = False
                self.state.current_level = "clear"
                self.state.carryover_pending_all_clear = False
                self.store.save()
                return f"🟢 Надіслано «Відбій» (#{msg_id})"
        return "❌ Не вдалося надіслати в канал (перевірте права бота та ID каналу)."

    async def on_early_signal(self, sig: dict) -> None:
        detect_perf = sig.get("detect_perf", time.perf_counter())
        now_mono = time.monotonic()
        window = CONFIG["CONFIRM_WINDOW_SEC"]
        self.early_signals = [s for s in self.early_signals if now_mono - s["ts"] <= window]
        self.early_signals.append({**sig, "ts": now_mono})

        unique_sources = {s["source"] for s in self.early_signals}
        if len(unique_sources) < CONFIG["MIN_CONFIRM_SOURCES"]:
            return

        tkey = sig["target_key"]
        cooldown_sec = CONFIG["TARGET_COOLDOWN_MIN"] * 60
        if now_mono - self.last_target_sent_ts.get(tkey, 0.0) < cooldown_sec:
            return

        now_kyiv = datetime.now(KYIV_TZ)
        if self.state.current_level == "clear" and self.can_publish(now_kyiv):
            msg_id = await self.send_channel(MESSAGES["target_movement"], detect_perf=detect_perf)
            if msg_id:
                self.last_target_sent_ts[tkey] = now_mono
                self.state.current_level = "target_movement"
                self.state.last_alert_message_id = msg_id
                self.store.save()

    async def poll_official_loop(self) -> None:
        assert self.alerts_client is not None
        while True:
            detect_perf = time.perf_counter()
            now_kyiv = datetime.now(KYIV_TZ)
            in_sched = self.is_within_schedule(now_kyiv)

            if self.was_within_schedule and not in_sched and self.state.official_api_active:
                self.state.carryover_pending_all_clear = True
                self.store.save()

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
                detected_level, newest_id, _ = await self.alerts_client.fetch_bucha_status(
                    self.state.last_etryvoga_post_id,
                    CONFIG["KYIV_OBLAST_UID"],
                )
                self.primary_alerted_down = False
                if newest_id > self.state.last_etryvoga_post_id:
                    self.state.last_etryvoga_post_id = newest_id
                    self.store.save()

                if detected_level == "target_movement" and self.state.current_level == "clear":
                    self.state.current_level = "target_movement"
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["target_movement"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "yellow" and self.state.current_level not in ("yellow", "red"):
                    self.state.official_api_active = True
                    self.state.current_level = "yellow"
                    self.state.morning_status_sent = in_sched
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["yellow_alert"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "red" and self.state.current_level != "red":
                    self.state.official_api_active = True
                    self.state.current_level = "red"
                    self.state.morning_status_sent = in_sched
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["red_alert"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "clear" and (self.state.official_api_active or self.state.current_level != "clear"):
                    was_active = self.state.official_api_active or self.state.current_level in ("yellow", "red")
                    self.state.official_api_active = False
                    self.state.current_level = "clear"
                    self.state.morning_status_sent = False
                    if was_active and self.can_publish(now_kyiv, is_all_clear=True):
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
                        await self.notify_all_admins(
                            f"⚠️ Джерело єТривога недоступне > {CONFIG['SOURCE_DOWN_ALERT_SEC']}с: {exc}"
                        )

            await asyncio.sleep(CONFIG["POLL_INTERVAL_SEC"])

    async def handle_admin_action(self, chat_id: int, action: str) -> str:
        if action.startswith("send:"):
            return await self.manual_send_preset(action.split(":", 1)[1])
        if action == "cmd:pause":
            self.state.paused = True
            self.store.save()
            return "⏸ Бота призупинено (/pause)."
        if action == "cmd:resume":
            self.state.paused = False
            self.state.manual_override = True
            self.store.save()
            return "▶️ Роботу бота відновлено (ручний режим активний)."
        if action == "cmd:schedule":
            self.state.paused = False
            self.state.manual_override = False
            self.store.save()
            return "🗓 Повернуто автоматичний графік роботи."
        if action == "cmd:latency":
            avg = sum(self.latency_samples) / len(self.latency_samples) if self.latency_samples else 0.0
            last = self.latency_samples[-1] if self.latency_samples else 0.0
            return f"⏱ Затримка: остання {last:.1f} мс | середня {avg:.1f} мс"
        if action == "cmd:status":
            return self.format_status_text()
        if action == "cmd:toggle_channel":
            nxt = "test" if self.active_channel_mode() == "production" else "production"
            self.state.channel_mode = nxt
            self.store.save()
            return f"🔁 Перемкнуто на {'бойовий' if nxt == 'production' else 'тестовий'} канал."
        if action == "cmd:custom_text":
            self.awaiting_custom_text_chats.add(chat_id)
            return "✍️ Надішліть наступним повідомленням текст для каналу (або /cancel для скасування)."
        return ""

    async def admin_commands_loop(self) -> None:
        await self.tg_request("deleteWebhook", {"drop_pending_updates": False})
        await self.tg_request("setMyCommands", {
            "commands": [
                {"command": "menu", "description": "Відкрити меню керування і ручної відправки"},
                {"command": "say", "description": "Надіслати свій текст у канал (/say текст)"},
                {"command": "pause", "description": "Призупинити публікації"},
                {"command": "resume", "description": "Увімкнути ручний режим"},
                {"command": "schedule", "description": "Повернути графік 07:00-17:00"},
                {"command": "latency", "description": "Замір затримки"},
                {"command": "status", "description": "Поточний стан бота"},
            ]
        })
        print(f"[BOT] Listening (without ADMIN_TELEGRAM_ID lock). Source: єТривога Бучанський район", flush=True)
        offset = 0
        while True:
            res = await self.tg_request("getUpdates", {"offset": offset, "timeout": 25})
            if res and res.get("ok"):
                for upd in res.get("result", []):
                    offset = upd["update_id"] + 1

                    cb = upd.get("callback_query")
                    if cb:
                        chat_id = (cb.get("message") or {}).get("chat", {}).get("id") or cb.get("from", {}).get("id")
                        if not chat_id:
                            continue
                        self.remember_admin_chat(chat_id)
                        await self.tg_request("answerCallbackQuery", {"callback_query_id": cb["id"]})
                        reply = await self.handle_admin_action(chat_id, cb.get("data", ""))
                        if reply:
                            await self.reply_chat(chat_id, reply, reply_markup=self.build_admin_menu())
                        continue

                    msg = upd.get("message") or {}
                    chat_id = msg.get("chat", {}).get("id")
                    text = (msg.get("text") or "").strip()
                    if not chat_id or not text:
                        continue

                    self.remember_admin_chat(chat_id)

                    if text in ("/start", "/menu"):
                        self.awaiting_custom_text_chats.discard(chat_id)
                        await self.reply_chat(chat_id, self.format_status_text(), reply_markup=self.build_admin_menu())
                    elif text == "/cancel":
                        self.awaiting_custom_text_chats.discard(chat_id)
                        await self.reply_chat(chat_id, "Скасовано.", reply_markup=self.build_admin_menu())
                    elif text.startswith("/say "):
                        custom = text[5:].strip()
                        ok, _ = sanitize_opsec(custom)
                        if not ok:
                            await self.reply_chat(chat_id, "🛡 Блок безпеки: текст містить згадку ППО/прильоту/координат.")
                        else:
                            msg_id = await self.send_channel(custom, detect_perf=time.perf_counter())
                            await self.reply_chat(chat_id, f"📨 Надіслано в канал (#{msg_id})", reply_markup=self.build_admin_menu())
                    elif chat_id in self.awaiting_custom_text_chats and not text.startswith("/"):
                        self.awaiting_custom_text_chats.discard(chat_id)
                        ok, _ = sanitize_opsec(text)
                        if not ok:
                            await self.reply_chat(chat_id, "🛡 Блок безпеки: текст містить згадку ППО/прильоту/координат.", reply_markup=self.build_admin_menu())
                        else:
                            msg_id = await self.send_channel(text, detect_perf=time.perf_counter())
                            await self.reply_chat(chat_id, f"📨 Надіслано в канал (#{msg_id})", reply_markup=self.build_admin_menu())
                    elif text == "/pause":
                        await self.reply_chat(chat_id, await self.handle_admin_action(chat_id, "cmd:pause"), reply_markup=self.build_admin_menu())
                    elif text == "/resume":
                        await self.reply_chat(chat_id, await self.handle_admin_action(chat_id, "cmd:resume"), reply_markup=self.build_admin_menu())
                    elif text == "/schedule":
                        await self.reply_chat(chat_id, await self.handle_admin_action(chat_id, "cmd:schedule"), reply_markup=self.build_admin_menu())
                    elif text == "/latency":
                        await self.reply_chat(chat_id, await self.handle_admin_action(chat_id, "cmd:latency"), reply_markup=self.build_admin_menu())
                    elif text == "/status":
                        await self.reply_chat(chat_id, self.format_status_text(), reply_markup=self.build_admin_menu())
            await asyncio.sleep(0.5)

    async def run(self) -> None:
        if not self.secrets.BOT_TOKEN:
            raise RuntimeError("BOT_TOKEN не задано у змінних середовища (Railway Variables)!")
        print("[BOT] Starting Irpin Alert Bot (єТривога Бучанський район)...", flush=True)
        connector = aiohttp.TCPConnector(limit=20, keepalive_timeout=60)
        async with aiohttp.ClientSession(connector=connector) as session:
            self.session = session
            self.alerts_client = AlertsClient(
                session,
                CONFIG["ETRYVOGA_CHANNEL_URL"],
                CONFIG["TARGET_KEYWORDS_BUCHA"],
                self.secrets.ALERTS_IN_UA_TOKEN,
                self.secrets.UKRAINE_ALARM_TOKEN,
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

  const systemdService = `[Unit]
Description=Irpin Alert Telegram Bot (24/7 Autonomous Worker)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/opt/irpin-alert-bot
EnvironmentFile=/opt/irpin-alert-bot/.env
ExecStart=/opt/irpin-alert-bot/.venv/bin/python /opt/irpin-alert-bot/bot.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
`;

  const railwayJson = `{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "DOCKERFILE"
  },
  "deploy": {
    "restartPolicyType": "ALWAYS",
    "restartPolicyMaxRetries": 100
  }
}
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
# Бот працює 24/7 на постійному сервері (Fly.io / Railway / VPS).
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

  const envExample = `# Мінімально достатньо лише BOT_TOKEN та ID каналу!
# ADMIN_TELEGRAM_ID не потрібен; тривоги по Бучанському району йдуть із ТГК єТривога автоматично.
BOT_TOKEN=
CHANNEL_MODE=${config.channelMode}
TEST_CHANNEL_ID=${config.testChannelId}
PROD_CHANNEL_ID=${config.prodChannelId}

# Резервні джерела (не обовʼязкові)
ALERTS_IN_UA_TOKEN=
UKRAINE_ALARM_TOKEN=
TELETHON_API_ID=
TELETHON_API_HASH=
TELETHON_SESSION=
`;

  const readmeMd = `# Irpin Alert Bot (Бучанський район · ТГК єТривога)

Автономний бот 24/7 для Ірпеня (Бучанський район).
- **Без ADMIN_TELEGRAM_ID**: напишіть \`/start\` або \`/menu\` у боті, щоб відкрити меню ручної відправки.
- **ТГК єТривога**: бере тривоги і відбої саме для **Бучанського району** з каналу \`t.me/UkraineAlarmSignal\` без жодних додаткових API-токенів.

## Перемінні у Railway (Variables):
Обовʼязково додайте лише:
- \`BOT_TOKEN\` — токен від \`@BotFather\`
- \`TEST_CHANNEL_ID\` або \`PROD_CHANNEL_ID\` — ID вашого каналу (напр. \`-100...\`), де бот є адміністратором.
`;

  return [
    {
      path: 'bot.py',
      language: 'python',
      description: 'Головний процес бота: меню /start /menu без ADMIN_ID, Бучанський район із ТГК єТривога',
      content: botPy,
    },
    {
      path: 'alerts_client.py',
      language: 'python',
      description: 'Парсер ТГК єТривога (Бучанський район) + резерв alerts.in.ua / ukrainealarm.com',
      content: alertsClientPy,
    },
    {
      path: 'config.py',
      language: 'python',
      description: 'Конфігурація CONFIG (ключові слова Бучанського району, розклад, канали)',
      content: configPy,
    },
    {
      path: 'messages.py',
      language: 'python',
      description: 'Українські шаблони повідомлень та OpSec-фільтр без зміни логіки',
      content: messagesPy,
    },
    {
      path: 'state_store.py',
      language: 'python',
      description: 'Персистентне збереження стану, чатів меню та останнього поста єТривога',
      content: stateStorePy,
    },
    {
      path: 'telethon_listener.py',
      language: 'python',
      description: 'Додатковий Telethon-слухач (за бажанням)',
      content: telethonPy,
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
      description: 'Контейнер для постійного 24/7 запуску на Railway / Fly.io',
      content: dockerfile,
    },
    {
      path: 'railway.json',
      language: 'json',
      description: 'Конфігурація постійного запуску на Railway',
      content: railwayJson,
    },
    {
      path: 'fly.toml',
      language: 'toml',
      description: 'Конфігурація постійного worker-процесу на Fly.io',
      content: flyToml,
    },
    {
      path: 'irpin-alert-bot.service',
      language: 'ini',
      description: 'Systemd сервіс для VPS з автоперезапуском 24/7',
      content: systemdService,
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
      description: 'Шаблон змінних середовища (лише BOT_TOKEN і ID каналу)',
      content: envExample,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Швидка інструкція запуску на Railway',
      content: readmeMd,
    },
  ];
}
