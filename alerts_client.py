# -*- coding: utf-8 -*-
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
    r'data-post="UkraineAlarmSignal/(\d+)".*?tgme_widget_message_text[^>]*>(.*?)</div>',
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
        try:
            level, newest_id = await self._fetch_etryvoga(last_seen_post_id)
            self.primary_down_since = None
            self.active_source = "etryvoga (ТГК єТривога)"
            return level, newest_id, self.active_source
        except Exception as exc:
            if self.primary_down_since is None:
                self.primary_down_since = time.monotonic()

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

        if not self.initialized_baseline and last_seen_post_id == 0:
            self.initialized_baseline = True
            latest_bucha = None
            for _, raw_html in matches:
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
