FROM python:3.13-slim
# uv 釘版本＋digest：latest 每次建置都可能拿到不同的 uv，而它會被打包進正式環境的 image。
# 有 digest 時 Docker 只認 digest，前面的版本號是寫給人看的。
# 升級：docker buildx imagetools inspect ghcr.io/astral-sh/uv:<新版本> 查 digest。
COPY --from=ghcr.io/astral-sh/uv:0.13.10@sha256:a3ea1357342c1a4bf9a0c53a3deb1b55379aefa037338d8113d5771efa01774f /uv /usr/local/bin/uv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
COPY backend/alembic ./alembic
COPY backend/alembic.ini ./
ENV PATH="/app/.venv/bin:$PATH"
# 放在所有 COPY 之後：每次 commit 的 sha 都不同，放前面會讓依賴層的快取每次失效
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
EXPOSE 8080
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
