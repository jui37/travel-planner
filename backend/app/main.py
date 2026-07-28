from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.routers import auth

app = FastAPI(title="Travel Planner API")

app.include_router(auth.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


class SPAStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 404:
            response = await super().get_response("index.html", scope)
        return response


static_dir = Path(__file__).parent / "static"
if static_dir.exists():
    app.mount("/", SPAStaticFiles(directory=static_dir, html=True), name="spa")
