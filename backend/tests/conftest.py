import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.db import Base, get_db
from app.main import app

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://app:app@localhost:5432/travel_test"
)
engine = create_engine(TEST_DATABASE_URL)
TestSession = sessionmaker(bind=engine)


@pytest.fixture(autouse=True)
def _fresh_schema() -> Generator[None]:
    from app.routers.auth import LIMITERS
    from app.routers.share import public_reads

    for limiter in (*LIMITERS, public_reads):
        limiter.clear()
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client() -> Generator[TestClient]:
    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _register_and_login(c: TestClient, email: str) -> None:
    c.post(
        "/api/auth/register",
        json={"email": email, "password": "pw12345678", "display_name": email.split("@")[0]},
    )
    c.post("/api/auth/login", json={"email": email, "password": "pw12345678"})


@pytest.fixture
def auth_client(client: TestClient) -> TestClient:
    _register_and_login(client, "owner@example.com")
    return client


@pytest.fixture
def other_client(client: TestClient) -> Generator[TestClient]:
    with TestClient(app) as c:
        _register_and_login(c, "other@example.com")
        yield c


@pytest.fixture
def db() -> Generator[Session]:
    """直接操作資料庫的 session。

    用來測 API 打不到的東西——例如外鍵的 ON DELETE 行為。
    那是資料庫層的保證，不該只透過 HTTP 間接驗證。
    """
    session = TestSession()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def sql_log() -> Generator[list[str]]:
    """收集期間送到資料庫的每一條 SQL，用來驗查詢次數（例如抓 N+1）。"""
    statements: list[str] = []

    def _record(conn, cursor, statement, parameters, context, executemany):  # noqa: ANN001
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", _record)
    yield statements
    event.remove(engine, "before_cursor_execute", _record)
