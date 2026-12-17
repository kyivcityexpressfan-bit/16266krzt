# -*- coding: utf-8 -*-
"""
alerts_client.py — Читання тривог для Бучанського району з https://t.me/UkraineAlarmSignal.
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
        channel_url: str,
        bucha_keywords: List[str],
    ):
        self.session = session
        self.channel_url = channel_url
        self.bucha_keywords = [k.lower() for k in bucha_keywords]
        self.down_since: float | None = None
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

    async def fetch_bucha_status(self, last_seen_post_id: int) -> Tuple[Optional[str], int]:
        headers = {"User-Agent": "Mozilla/5.0"}
        try:
            async with self.session.get(
                self.channel_url,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=3.0),
            ) as resp:
                resp.raise_for_status()
                body = await resp.text()
            self.down_since = None
        except Exception:
            if self.down_since is None:
                self.down_since = time.monotonic()
            raise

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
