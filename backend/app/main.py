from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import auth, days, expenses, places, share, trips


def _docs_kwargs(enabled: bool) -> dict[str, str | None]:
    """關閉時把三個文件端點都設成 None；開啟時交還 FastAPI 預設值。"""
    if enabled:
        return {}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


app = FastAPI(title="Travel Planner API", **_docs_kwargs(settings.docs_enabled))

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(trips.router)
app.include_router(days.router)
app.include_router(places.router)
app.include_router(share.router)
app.include_router(expenses.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": settings.app_version}
