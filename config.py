# -*- coding: utf-8 -*-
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
    "POLL_INTERVAL_SEC": 1.5,
    "PRIMARY_SOURCE": "etryvoga",
    "BACKUP_SOURCE": "alerts.in.ua",
    "SOURCE_DOWN_ALERT_SEC": 30,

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
    "SCHEDULE_START": "07:00",
    "SCHEDULE_END": "17:00",
    "ACTIVE_WEEKDAYS": [1, 2, 3, 4, 5],

    # Правила ранніх сигналів та рівнів тривоги
    "MIN_CONFIRM_SOURCES": 2,
    "CONFIRM_WINDOW_SEC": 90,
    "TARGET_COOLDOWN_MIN": 5,
    "YELLOW_DISTANCE_KM": 60,
    "RED_DISTANCE_KM": 25,

    # Режим каналу: "test" перед бойовим або "production"
    "CHANNEL_MODE": os.getenv("CHANNEL_MODE", "test"),
    "TEST_CHANNEL_ID": os.getenv("TEST_CHANNEL_ID", ""),
    "PROD_CHANNEL_ID": os.getenv("PROD_CHANNEL_ID", ""),

    "STATE_FILE": os.getenv("STATE_FILE", "data/bot_state.json"),

    "MONITORING_CHANNELS": [
        {"handle": "@UkraineAlarmSignal", "title": "єТривога (Бучанський район)", "priority": 10, "enabled": True},
        {"handle": "@kpszsu", "title": "Повітряні Сили ЗС України", "priority": 9, "enabled": True},
        {"handle": "@kyiv_monitor", "title": "Монітор Київщина / Ірпінь", "priority": 8, "enabled": True},
        {"handle": "@vanek_nikolaev", "title": "Николаевский Ванёк", "priority": 7, "enabled": True},
    ],
}
