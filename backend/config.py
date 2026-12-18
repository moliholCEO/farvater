import os
from datetime import timedelta
from pathlib import Path
from secrets import token_hex

from dotenv import load_dotenv
from sqlalchemy import URL

ROOT = Path(__file__).resolve().parents[1]


def settings():
    load_dotenv(ROOT / ".env")
    public = os.getenv("PUBLIC_HTTPS") == "1"
    secret = os.getenv("SECRET_KEY")
    if public and (not secret or len(secret) < 32):
        raise RuntimeError("Укажите случайный SECRET_KEY длиной от 32 символов для HTTPS.")
    db_path = ROOT / os.getenv("DATABASE_PATH", "backend/instance/farvater.sqlite3")
    return {
        "SECRET_KEY": secret or token_hex(32),
        "SQLALCHEMY_DATABASE_URI": os.getenv("DATABASE_URL") or URL.create(
            "sqlite", database=str(db_path)
        ),
        "TRUSTED_HOSTS": [
            "localhost", "127.0.0.1",
            *[host.strip() for host in os.getenv("PUBLIC_HOSTS", "").split(",") if host.strip()],
        ],
        "PUBLIC_HTTPS": public,
        "SESSION_COOKIE_NAME": "__Host-farvater" if public else "farvater_lab",
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SECURE": public,
        "SESSION_COOKIE_SAMESITE": "Lax",
        "SESSION_COOKIE_PATH": "/",
        "SESSION_REFRESH_EACH_REQUEST": False,
        "PERMANENT_SESSION_LIFETIME": timedelta(hours=12),
        "MAX_CONTENT_LENGTH": 64 * 1024,
        "FRONTEND_DIR": ROOT / "dist",
    }
