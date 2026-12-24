from fastapi import APIRouter, Response

from clients.bmrc import BmrcClient
from core.cdn import NEWS
from schemas.news import NewsItem
from services.news import list_news

router = APIRouter(tags=["news"])


def bind(client: BmrcClient) -> APIRouter:
    @router.get("/news", response_model=list[NewsItem])
    async def news(response: Response) -> list[NewsItem]:
        response.headers["Cache-Control"] = NEWS
        return await list_news(client)

    return router
