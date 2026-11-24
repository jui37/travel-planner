import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import get_current_user
from app.models import User, UserSession
from app.ratelimit import SlidingWindowLimiter, rate_limit_key
from app.schemas import LoginIn, RegisterIn, UserOut
from app.security import hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

SESSION_TTL = timedelta(days=30)
MAX_TRACKED_KEYS = 10_000

# 以 email 為鍵：擋針對單一帳號的暴力嘗試
login_by_email = SlidingWindowLimiter(
    window_seconds=900.0, limit=10, max_keys=MAX_TRACKED_KEYS
)
# 以來源 IP 為鍵：擋 password spraying（一個常見密碼掃很多帳號）。
# 只有 email 桶子的話，每個帳號各失敗一次就永遠不會觸發限制。
login_by_ip = SlidingWindowLimiter(window_seconds=900.0, limit=50, max_keys=MAX_TRACKED_KEYS)
# 註冊端點的 409/201 是一個帳號枚舉 oracle，節流讓它無法被大規模利用。
# 記錄每一次嘗試（不只失敗），因為兩種結果都會洩漏資訊。
register_by_ip = SlidingWindowLimiter(
    window_seconds=3600.0,
    limit=settings.register_limit_per_hour,
    max_keys=MAX_TRACKED_KEYS,
)

LIMITERS = (login_by_email, login_by_ip, register_by_ip)

# 帳號不存在時拿來燒掉等量時間用的假雜湊，避免時間側通道（見 login()）
_DUMMY_HASH = hash_password(secrets.token_urlsafe(32))


@router.post("/register", status_code=201, response_model=UserOut)
def register(data: RegisterIn, request: Request, db: Session = Depends(get_db)) -> User:
    ip_key = rate_limit_key(request)
    if register_by_ip.is_blocked(ip_key):
        raise HTTPException(status_code=429, detail="Too many attempts")
    register_by_ip.record(ip_key)

    if db.scalar(select(User).where(User.email == data.email)):
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        display_name=data.display_name,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=UserOut)
def login(
    data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)
) -> User:
    ip_key = rate_limit_key(request)
    if login_by_email.is_blocked(data.email) or login_by_ip.is_blocked(ip_key):
        raise HTTPException(status_code=429, detail="Too many failed attempts")

    user = db.scalar(select(User).where(User.email == data.email))
    if user is None:
        # 帳號不存在時也跑一次 argon2，否則兩條路徑的耗時差距（實測 38ms vs ~0ms）
        # 就是一個帳號枚舉 oracle：訊息模糊沒有用，時間會說話。
        verify_password(data.password, _DUMMY_HASH)
        authenticated = False
    else:
        authenticated = verify_password(data.password, user.password_hash)

    if not authenticated:
        login_by_email.record(data.email)
        login_by_ip.record(ip_key)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    assert user is not None  # authenticated 為真時 user 必定存在
    token = secrets.token_urlsafe(32)
    db.add(
        UserSession(
            token=token,
            user_id=user.id,
            expires_at=datetime.now(UTC) + SESSION_TTL,
        )
    )
    db.commit()
    response.set_cookie(
        "session_token",
        token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=int(SESSION_TTL.total_seconds()),
    )
    return user


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> None:
    token = request.cookies.get("session_token")
    if token and (sess := db.get(UserSession, token)):
        db.delete(sess)
        db.commit()
    response.delete_cookie("session_token")
