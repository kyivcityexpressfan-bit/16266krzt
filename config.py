# -*- coding: utf-8 -*-
"""
config.py — Мінімальна конфігурація бота тривог для м. Ірпінь (Бучанський район).
Потрібні лише BOT_TOKEN та CHANNEL_ID.
Джерело тривог: https://t.me/UkraineAlarmSignal
"""
import os
from dataclasses import dataclass
from typing import Dict, Any

@dataclass(frozen=True)
class Secrets:
    BOT_TOKEN: str = os.getenv("BOT_TOKEN", "")
    CHANNEL_ID: str = os.getenv("CHANNEL_ID", "")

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
