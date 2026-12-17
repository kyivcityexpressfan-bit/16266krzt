# -*- coding: utf-8 -*-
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
            f"🎛 Меню бота (Ірпінь · Бучанський район)\n"
            f"• Джерело: ТГК єТривога\n"
            f"• Поточний рівень: {self.state.current_level.upper()}\n"
            f"• Канал: {mode} ({self.target_channel_id()})\n"
            f"• Режим роботи: {work}\n"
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
        print("[BOT] Listening (without ADMIN_TELEGRAM_ID lock). Source: єТривога Бучанський район", flush=True)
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
