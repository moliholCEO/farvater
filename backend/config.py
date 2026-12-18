import os
from datetime import timedelta
from pathlib import Path
from secrets import token_hex

from dotenv import load_dotenv
from sqlalchemy import URL, make_url

ROOT = Path(__file__).resolve().parents[1]


def settings():
    load_dotenv(ROOT / ".env")
    vercel_env = os.getenv("VERCEL_ENV")
    vercel_deploy = vercel_env in {"preview", "production"} or (
        os.getenv("VERCEL") == "1" and vercel_env != "development"
    )
    public = vercel_deploy or os.getenv("PUBLIC_HTTPS") == "1"
    secret = os.getenv("SECRET_KEY")
    if public and (not secret or len(secret) < 32):
        raise RuntimeError("Укажите случайный SECRET_KEY длиной от 32 символов для HTTPS.")
    raw_url = os.getenv("DATABASE_URL")
    if raw_url:
        url = make_url(raw_url)
        if url.drivername in {"postgres", "postgresql"}:
            url = url.set(drivername="postgresql+psycopg")
    else:
        db_path = ROOT / os.getenv("DATABASE_PATH", "backend/instance/farvater.sqlite3")
        url = URL.create("sqlite", database=str(db_path))
    if vercel_deploy and url.get_backend_name() != "postgresql":
        raise RuntimeError("Для Vercel необходим PostgreSQL в DATABASE_URL.")

    hosts = [host.strip() for host in os.getenv("PUBLIC_HOSTS", "").split(",") if host.strip()]
    if vercel_deploy:
        hosts.extend(host for key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL")
                     if (host := os.getenv(key)))
    return {
        "SECRET_KEY": secret or token_hex(32),
        "SQLALCHEMY_DATABASE_URI": url,
        "TRUSTED_HOSTS": ["localhost", "127.0.0.1", *hosts],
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
