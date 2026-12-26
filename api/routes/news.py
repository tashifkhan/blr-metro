from fastapi import APIRouter, Response

from clients.bmrc import BmrcClient
from core.cdn import NEVER, NEWS
from schemas.news import NewsItem
from services.news import list_news

router = APIRouter(tags=["news"])


def bind(client: BmrcClient) -> APIRouter:
    @router.get("/news", response_model=list[NewsItem])
    async def news(response: Response) -> list[NewsItem]:
        items, complete = await list_news(client)
        # A notice may be missing, so the next caller should ask again.
        response.headers["Cache-Control"] = NEWS if complete else NEVER
        return items

    return router
