# -*- coding: utf-8 -*-
"""
bot.py — Бот тривог для м. Ірпінь (Бучанський район).
Джерело: https://t.me/UkraineAlarmSignal
Налаштування: лише BOT_TOKEN і CHANNEL_ID (основний чат).
"""
import asyncio
import re
import time
from datetime import datetime
from zoneinfo import ZoneInfo
import aiohttp

from config import CONFIG, Secrets
from messages import MESSAGES, OPSEC_FORBIDDEN_PATTERNS
from state_store import StateStore
from alerts_client import AlertsClient

KYIV_TZ = ZoneInfo(CONFIG["TIMEZONE"])

def sanitize_opsec(text: str) -> bool:
    return not any(re.search(p, text, re.IGNORECASE) for p in OPSEC_FORBIDDEN_PATTERNS)

class IrpinAlertBot:
    def __init__(self):
        self.secrets = Secrets()
        self.store = StateStore(CONFIG["STATE_FILE"])
        self.state = self.store.state
        self.session: aiohttp.ClientSession | None = None
        self.alerts_client: AlertsClient | None = None
        self.latency_samples: list[float] = []
        self.was_within_schedule = self.is_within_schedule(datetime.now(KYIV_TZ))
        self.alerted_down = False
        self.awaiting_custom_text_chats: set[int] = set()
        self.last_tg_error: str = ""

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

    def build_menu(self) -> dict:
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
                    {"text": "✍️ Написати свій текст у чат", "callback_data": "cmd:custom_text"},
                ],
                [
                    pause_btn,
                    {"text": "🗓 Графік 07–17", "callback_data": "cmd:schedule"},
                ],
                [
                    {"text": "📊 Статус", "callback_data": "cmd:status"},
                    {"text": "⏱ Затримка", "callback_data": "cmd:latency"},
                ],
            ]
        }

    def format_status_text(self) -> str:
        work = "На паузі" if self.state.paused else ("Ручний режим" if self.state.manual_override else "За графіком")
        return (
            f"🎛 Меню бота (Ірпінь · Бучанський район)\n"
            f"• Джерело: t.me/UkraineAlarmSignal\n"
            f"• Рівень: {self.state.current_level.upper()}\n"
            f"• Основний канал: {self.secrets.CHANNEL_ID}\n"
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
                    try:
                        err_data = await resp.json()
                        self.last_tg_error = err_data.get("description", f"HTTP {resp.status}")
                    except Exception:
                        self.last_tg_error = f"HTTP {resp.status}"
                    print(f"[TG ERROR] {method}: {self.last_tg_error}", flush=True)
                    return None
                self.last_tg_error = ""
                return await resp.json()

    async def send_channel(self, text: str, reply_to: int | None = None, detect_perf: float | None = None) -> int | None:
        if not self.secrets.CHANNEL_ID:
            return None
        payload: dict = {
            "chat_id": self.secrets.CHANNEL_ID,
            "text": text,
            "disable_web_page_preview": True,
        }
        if reply_to:
            payload["reply_to_message_id"] = reply_to
        res = await self.tg_request("sendMessage", payload)
        if res and res.get("ok"):
            if detect_perf is not None:
                latency_ms = (time.perf_counter() - detect_perf) * 1000.0
                self.latency_samples.append(latency_ms)
                self.latency_samples = self.latency_samples[-50:]
            self.state.last_message_iso = datetime.now(KYIV_TZ).isoformat()
            self.store.save()
            return res["result"]["message_id"]
        return None

    async def reply_chat(self, chat_id: int, text: str, reply_markup: dict | None = None) -> None:
        payload: dict = {"chat_id": chat_id, "text": text}
        if reply_markup:
            payload["reply_markup"] = reply_markup
        await self.tg_request("sendMessage", payload)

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
                self.state.alert_active = True
                self.state.current_level = "yellow"
                self.state.last_alert_message_id = msg_id
                self.store.save()
                return f"🟡 Надіслано «Жовтий рівень» (#{msg_id})"
        elif kind == "red":
            msg_id = await self.send_channel(MESSAGES["red_alert"], detect_perf=detect_perf)
            if msg_id:
                self.state.alert_active = True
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
                self.state.alert_active = False
                self.state.current_level = "clear"
                self.state.carryover_pending_all_clear = False
                self.store.save()
                return f"🟢 Надіслано «Відбій» (#{msg_id})"
        err_hint = f" ({self.last_tg_error})" if self.last_tg_error else ""
        return f"❌ Не вдалося надіслати в {self.secrets.CHANNEL_ID}{err_hint}. Переконайтеся, що бот доданий адміністратором каналу з правом публікації."

    async def poll_loop(self) -> None:
        assert self.alerts_client is not None
        while True:
            detect_perf = time.perf_counter()
            now_kyiv = datetime.now(KYIV_TZ)
            in_sched = self.is_within_schedule(now_kyiv)

            if self.was_within_schedule and not in_sched and self.state.alert_active:
                self.state.carryover_pending_all_clear = True
                self.store.save()

            if not self.was_within_schedule and in_sched:
                if self.state.alert_active and not self.state.morning_status_sent and not self.state.paused:
                    text = MESSAGES["red_alert"] if self.state.current_level == "red" else MESSAGES["yellow_alert"]
                    msg_id = await self.send_channel(text, detect_perf=detect_perf)
                    if msg_id:
                        self.state.last_alert_message_id = msg_id
                        self.state.morning_status_sent = True
                        self.store.save()

            self.was_within_schedule = in_sched

            try:
                detected_level, newest_id = await self.alerts_client.fetch_bucha_status(self.state.last_post_id)
                self.alerted_down = False
                if newest_id > self.state.last_post_id:
                    self.state.last_post_id = newest_id
                    self.store.save()

                if detected_level == "target_movement" and self.state.current_level == "clear":
                    self.state.current_level = "target_movement"
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["target_movement"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "yellow" and self.state.current_level not in ("yellow", "red"):
                    self.state.alert_active = True
                    self.state.current_level = "yellow"
                    self.state.morning_status_sent = in_sched
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["yellow_alert"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "red" and self.state.current_level != "red":
                    self.state.alert_active = True
                    self.state.current_level = "red"
                    self.state.morning_status_sent = in_sched
                    if self.can_publish(now_kyiv):
                        msg_id = await self.send_channel(MESSAGES["red_alert"], detect_perf=detect_perf)
                        if msg_id:
                            self.state.last_alert_message_id = msg_id
                    self.store.save()

                elif detected_level == "clear" and (self.state.alert_active or self.state.current_level != "clear"):
                    was_active = self.state.alert_active or self.state.current_level in ("yellow", "red")
                    self.state.alert_active = False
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
                down_since = self.alerts_client.down_since
                if down_since and (time.monotonic() - down_since) > CONFIG["SOURCE_DOWN_ALERT_SEC"]:
                    if not self.alerted_down:
                        self.alerted_down = True
                        for cid in self.state.admin_chat_ids:
                            await self.reply_chat(cid, f"⚠️ Джерело t.me/UkraineAlarmSignal недоступне > {CONFIG['SOURCE_DOWN_ALERT_SEC']}с: {exc}")

            await asyncio.sleep(CONFIG["POLL_INTERVAL_SEC"])

    async def handle_action(self, chat_id: int, action: str) -> str:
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
            return "🗓 Повернуто автоматичний графік 07:00–17:00."
        if action == "cmd:latency":
            avg = sum(self.latency_samples) / len(self.latency_samples) if self.latency_samples else 0.0
            last = self.latency_samples[-1] if self.latency_samples else 0.0
            return f"⏱ Затримка: остання {last:.1f} мс | середня {avg:.1f} мс"
        if action == "cmd:status":
            return self.format_status_text()
        if action == "cmd:custom_text":
            self.awaiting_custom_text_chats.add(chat_id)
            return "✍️ Надішліть наступним повідомленням текст для основного чату (або /cancel)."
        return ""

    async def commands_loop(self) -> None:
        await self.tg_request("deleteWebhook", {"drop_pending_updates": False})
        await self.tg_request("setMyCommands", {
            "commands": [
                {"command": "menu", "description": "Меню керування і ручної відправки"},
                {"command": "say", "description": "Надіслати свій текст у чат (/say текст)"},
                {"command": "pause", "description": "Призупинити публікації"},
                {"command": "resume", "description": "Увімкнути ручний режим"},
                {"command": "schedule", "description": "Повернути графік 07:00-17:00"},
                {"command": "latency", "description": "Замір затримки"},
                {"command": "status", "description": "Поточний стан бота"},
            ]
        })
        print(f"[BOT] Started. CHANNEL_ID={self.secrets.CHANNEL_ID}", flush=True)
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
                        reply = await self.handle_action(chat_id, cb.get("data", ""))
                        if reply:
                            await self.reply_chat(chat_id, reply, reply_markup=self.build_menu())
                        continue

                    msg = upd.get("message") or {}
                    chat_id = msg.get("chat", {}).get("id")
                    text = (msg.get("text") or "").strip()
                    if not chat_id or not text:
                        continue

                    self.remember_admin_chat(chat_id)

                    if text in ("/start", "/menu"):
                        self.awaiting_custom_text_chats.discard(chat_id)
                        await self.reply_chat(chat_id, self.format_status_text(), reply_markup=self.build_menu())
                    elif text == "/cancel":
                        self.awaiting_custom_text_chats.discard(chat_id)
                        await self.reply_chat(chat_id, "Скасовано.", reply_markup=self.build_menu())
                    elif text.startswith("/say "):
                        custom = text[5:].strip()
                        if not sanitize_opsec(custom):
                            await self.reply_chat(chat_id, "🛡 Блок безпеки: текст містить згадку ППО/прильоту/координат.")
                        else:
                            msg_id = await self.send_channel(custom, detect_perf=time.perf_counter())
                            if msg_id:
                                await self.reply_chat(chat_id, f"📨 Надіслано в чат (#{msg_id})", reply_markup=self.build_menu())
                            else:
                                err_hint = f" ({self.last_tg_error})" if self.last_tg_error else ""
                                await self.reply_chat(chat_id, f"❌ Не вдалося надіслати в {self.secrets.CHANNEL_ID}{err_hint}.", reply_markup=self.build_menu())
                    elif chat_id in self.awaiting_custom_text_chats and not text.startswith("/"):
                        self.awaiting_custom_text_chats.discard(chat_id)
                        if not sanitize_opsec(text):
                            await self.reply_chat(chat_id, "🛡 Блок безпеки: текст містить згадку ППО/прильоту/координат.", reply_markup=self.build_menu())
                        else:
                            msg_id = await self.send_channel(text, detect_perf=time.perf_counter())
                            if msg_id:
                                await self.reply_chat(chat_id, f"📨 Надіслано в чат (#{msg_id})", reply_markup=self.build_menu())
                            else:
                                err_hint = f" ({self.last_tg_error})" if self.last_tg_error else ""
                                await self.reply_chat(chat_id, f"❌ Не вдалося надіслати в {self.secrets.CHANNEL_ID}{err_hint}.", reply_markup=self.build_menu())
                    elif text == "/pause":
                        await self.reply_chat(chat_id, await self.handle_action(chat_id, "cmd:pause"), reply_markup=self.build_menu())
                    elif text == "/resume":
                        await self.reply_chat(chat_id, await self.handle_action(chat_id, "cmd:resume"), reply_markup=self.build_menu())
                    elif text == "/schedule":
                        await self.reply_chat(chat_id, await self.handle_action(chat_id, "cmd:schedule"), reply_markup=self.build_menu())
                    elif text == "/latency":
                        await self.reply_chat(chat_id, await self.handle_action(chat_id, "cmd:latency"), reply_markup=self.build_menu())
                    elif text == "/status":
                        await self.reply_chat(chat_id, self.format_status_text(), reply_markup=self.build_menu())
            await asyncio.sleep(0.5)

    async def run(self) -> None:
        if not self.secrets.BOT_TOKEN:
            raise RuntimeError("BOT_TOKEN не задано у змінних середовища (Railway Variables)!")
        connector = aiohttp.TCPConnector(limit=10, keepalive_timeout=60)
        async with aiohttp.ClientSession(connector=connector) as session:
            self.session = session
            self.alerts_client = AlertsClient(
                session,
                CONFIG["ETRYVOGA_CHANNEL_URL"],
                CONFIG["TARGET_KEYWORDS_BUCHA"],
            )
            await asyncio.gather(
                self.poll_loop(),
                self.commands_loop(),
            )

if __name__ == "__main__":
    asyncio.run(IrpinAlertBot().run())
