# -*- coding: utf-8 -*-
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
DISTANCE_RE = re.compile(r"(\d{1,3})\s*км", re.IGNORECASE)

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
