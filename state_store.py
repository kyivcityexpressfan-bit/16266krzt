# -*- coding: utf-8 -*-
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
