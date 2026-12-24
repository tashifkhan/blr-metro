"""News list. PDF paths on the fare host are turned into absolute URLs."""

import asyncio
from urllib.parse import quote, urljoin, urlsplit, urlunsplit

from pydantic import ValidationError

from clients.bmrc import BmrcClient
from core.config import settings
from core.errors import UpstreamApiError
from schemas.news import NewsItem


def _file_root() -> str:
    parts = urlsplit(str(settings.bmrc_base_url))
    return f"{parts.scheme}://{parts.netloc}"


def _absolute(path: object, *, kannada: bool = False) -> str | None:
    if not path or not isinstance(path, str):
        return None
    text = path.strip()
    if not text:
        return None
    if text.startswith("http://") or text.startswith("https://"):
        return text
    # The feed omits the language-specific directory containing each upload.
    relative = text.lstrip("/")
    if relative.lower().startswith("fileuploads/"):
        folder = "Kannada/uploads/news/kannada" if kannada else "English/uploads/news/english"
        text = f"/{folder}/{relative}"
    parts = urlsplit(urljoin(_file_root() + "/", text))
    return urlunsplit(parts._replace(path=quote(parts.path, safe="/%:@!$&'()*+,;=-._~")))


def _item(row: object) -> NewsItem | None:
    """One notice, or None for a row that isn't one."""

    if not isinstance(row, dict):
        return None
    try:
        return _read(row)
    except (KeyError, TypeError, ValueError, ValidationError):
        return None


def _read(row: dict) -> NewsItem:
    return NewsItem(
        id=int(row["Id"]),
        title=str(row.get("NewsDescriptionEng") or row.get("engLinkText") or "").strip(),
        title_kn=str(row.get("NewsDescriptionKan") or row.get("kanLinkText") or "").strip(),
        from_date=row.get("from_date"),
        to_date=row.get("to_date"),
        marquee=bool(row.get("is_marquee")),
        latest=bool(row.get("is_latestnews")),
        pdf_url=_absolute(row.get("eng_file_source")),
        pdf_url_kn=_absolute(row.get("kan_file_source"), kannada=True),
    )


async def list_news(client: BmrcClient) -> tuple[list[NewsItem], bool]:
    """The notices, and whether every one in both feeds could be read.

    Raises UpstreamApiError when something was unreadable and nothing is left.
    """

    complete = True
    latest, marquee = await asyncio.gather(
        client.get_json("/users/news/getNewDetails/latestnews"),
        client.get_json("/users/news/getNewDetails/marquee"),
    )
    merged: dict[int, NewsItem] = {}
    for payload in (latest, marquee):
        rows = payload.get("results") if isinstance(payload, dict) else None
        if not isinstance(rows, list):
            complete = False
            continue
        for row in rows:
            item = _item(row)
            if item is None:
                complete = False
                continue
            existing = merged.get(item.id)
            if existing is None:
                merged[item.id] = item
                continue
            merged[item.id] = existing.model_copy(
                update={
                    "marquee": existing.marquee or item.marquee,
                    "latest": existing.latest or item.latest,
                    "pdf_url": existing.pdf_url or item.pdf_url,
                    "pdf_url_kn": existing.pdf_url_kn or item.pdf_url_kn,
                }
            )
    if not complete and not merged:
        # The app would save an empty list and say there are no notices.
        raise UpstreamApiError("BMRCL notices could not be read.")
    return sorted(merged.values(), key=lambda item: item.id, reverse=True), complete
