# -*- coding: utf-8 -*-
"""
config.py — Мінімальна конфігурація бота тривог для м. Ірпінь (Бучанський район).
Потрібні лише BOT_TOKEN та CHANNEL_ID (можна вказати посилання https://t.me/... або @username).
Джерело тривог: https://t.me/UkraineAlarmSignal
"""
import os
import re
from dataclasses import dataclass
from typing import Dict, Any

DEFAULT_CHANNEL_LINK = "https://t.me/air_aleart_12school"

def normalize_channel_id(raw: str) -> str:
    val = (raw or "").strip()
    if not val or re.fullmatch(r"-?\d+", val):
        val = DEFAULT_CHANNEL_LINK
    # Приймає посилання https://t.me/air_aleart_12school, t.me/... або @username
    m = re.match(r"^(?:https?://)?(?:t\.me|telegram\.me)/([A-Za-z0-9_]+)(?:[/?].*)?$", val)
    if m:
        return f"@{m.group(1)}"
    if val.startswith("@"):
        return val
    if re.fullmatch(r"[A-Za-z0-9_]{4,}", val):
        return f"@{val}"
    return val

@dataclass(frozen=True)
class Secrets:
    BOT_TOKEN: str = os.getenv("BOT_TOKEN", "").strip()
    CHANNEL_ID: str = normalize_channel_id(os.getenv("CHANNEL_ID", DEFAULT_CHANNEL_LINK))

CONFIG: Dict[str, Any] = {
    # Опитування https://t.me/UkraineAlarmSignal кожні 1.5 секунди
    "POLL_INTERVAL_SEC": 1.5,
    "SOURCE_DOWN_ALERT_SEC": 30,

    # Джерело тривог: https://t.me/UkraineAlarmSignal (фільтр по Бучанському району)
    "ETRYVOGA_CHANNEL_URL": "https://t.me/s/UkraineAlarmSignal",
    "TARGET_KEYWORDS_BUCHA": [
        "бучанський район",
        "бучанськ",
        "ірпінь",
        "ірпінськ",
        "буча",
        "гостомель",
    ],

    # Графік публікації в основний чат (Europe/Kyiv)
    "TIMEZONE": "Europe/Kyiv",
    "SCHEDULE_START": "07:00",
    "SCHEDULE_END": "17:00",
    "ACTIVE_WEEKDAYS": [1, 2, 3, 4, 5],

    "STATE_FILE": os.getenv("STATE_FILE", "data/bot_state.json"),
}
