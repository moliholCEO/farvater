from collections import OrderedDict, deque
from functools import wraps
from hashlib import sha256
from hmac import compare_digest
from ipaddress import ip_address
from secrets import token_urlsafe
from threading import Lock
from time import monotonic

from flask import current_app, request, session
from flask_login import LoginManager, current_user, login_user, logout_user
from sqlalchemy import delete

from ..database import db, utcnow
from ..models import LoginSession, User
from .http import fail

login = LoginManager()
# The server-side session registry handles revocation. Flask-Login's IP-based
# fingerprint would otherwise log out a tablet when its network changes.
login.session_protection = None


def digest(token):
    return sha256(token.encode()).hexdigest()


@login.user_loader
def load_user(user_id):
    token = session.get("login_token")
    if not token or not user_id.isdecimal():
        return None
    record = db.session.get(LoginSession, digest(token))
    if record and record.user_id == int(user_id) and record.expires_at > utcnow():
        return db.session.get(User, record.user_id)
    return None


@login.unauthorized_handler
def unauthorized():
    fail(401, "Войдите в аккаунт.")


def require_admin():
    if not current_user.is_authenticated:
        unauthorized()
    if current_user.role.name != "admin":
        fail(403, "Требуются права администратора.")


def admin_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        require_admin()
        return fn(*args, **kwargs)
    return wrapped


def csrf_token():
    if "csrf_token" not in session:
        session["csrf_token"] = token_urlsafe(32)
    return session["csrf_token"]


def verify_csrf():
    if not request.path.startswith("/api/") or request.method in {"GET", "HEAD", "OPTIONS"}:
        return
    origin = request.headers.get("Origin")
    scheme = "https" if current_app.config["PUBLIC_HTTPS"] else request.scheme
    if origin and origin != f"{scheme}://{request.host}":
        fail(403, "Источник запроса не совпадает с адресом приложения.")
    token = session.get("csrf_token")
    provided = request.headers.get("X-CSRF-Token", "")
    if not token or not provided.isascii() or not compare_digest(provided, token):
        fail(403, "Токен CSRF недействителен. Обновите страницу.")


def replace_login(user, *, revoke_all=False):
    """Запись сессии и смена пароля завершаются в одной транзакции."""
    token = token_urlsafe(32)
    old = session.get("login_token")
    now = utcnow()
    expired = LoginSession.expires_at <= now
    if revoke_all:
        expired = expired | (LoginSession.user_id == user.id)
    if old:
        expired = expired | (LoginSession.token_hash == digest(old))
    db.session.execute(delete(LoginSession).where(expired))
    db.session.add(LoginSession(
        token_hash=digest(token), user_id=user.id,
        expires_at=now + current_app.permanent_session_lifetime,
    ))
    db.session.commit()
    session.clear()
    session.permanent = True
    session["login_token"] = token
    login_user(user)


def end_login():
    token = session.get("login_token")
    if token:
        db.session.execute(delete(LoginSession).where(LoginSession.token_hash == digest(token)))
        db.session.commit()
    logout_user()
    session.clear()


class LoginLimiter:
    """Один процесс Waitress. Резервируем попытку до дорогого хеширования."""

    def __init__(self):
        self.buckets = OrderedDict()
        self.lock = Lock()

    def reserve(self, account, *, action="login"):
        address = request.remote_addr or "local"
        # Этот заголовок принимается только на loopback HTTP-ориджине Cloudflare.
        if current_app.config["PUBLIC_HTTPS"] and address in {"127.0.0.1", "::1"}:
            try:
                address = str(ip_address(request.headers.get("CF-Connecting-IP", "")))
            except ValueError:
                pass
        limits = [(f"{action}:{address}", 25 if action == "login" else 8)]
        if action == "login":
            limits.append((f"account:{address}:{account}", 5))
        with self.lock:
            now = monotonic()
            while self.buckets and next(iter(self.buckets.values()))[-1] <= now - 900:
                self.buckets.popitem(last=False)
            for key, limit in limits:
                bucket = self.buckets.get(key, ())
                if sum(t > now - 900 for t in bucket) >= limit:
                    fail(429, "Слишком много попыток. Повторите через 15 минут.")
            if len(self.buckets) + sum(key not in self.buckets for key, _ in limits) > 20000:
                fail(429, "Слишком много попыток. Повторите позже.")
            for key, _ in limits:
                bucket = self.buckets.setdefault(key, deque())
                while bucket and bucket[0] <= now - 900:
                    bucket.popleft()
                bucket.append(now)
                self.buckets.move_to_end(key)
        return limits[-1][0]

    def clear_account(self, key):
        with self.lock:
            self.buckets.pop(key, None)
