from flask import Blueprint, current_app
from flask_login import current_user, login_required
from sqlalchemy import select, update
from werkzeug.security import check_password_hash, generate_password_hash

from ..database import db, iso
from ..models import Role, User
from ..services.http import body, commit, email, fail, paginated, text_field, username
from ..services.security import admin_required, csrf_token, end_login, replace_login

accounts = Blueprint("accounts", __name__, url_prefix="/api")
# Один хеш для выравнивания работы при входе в несуществующий аккаунт.
DUMMY_HASH = generate_password_hash("farvater-dummy-login")


def public_user(user):
    return {
        "id": user.id, "username": user.username, "email": user.email,
        "role": user.role.name, "created_at": iso(user.created_at), "updated_at": iso(user.updated_at),
    }


def credentials(data):
    name, key = username(data)
    address = email(data)
    password = text_field(data, "password", "Пароль", 10, 128, trim=False)
    if password != data.get("password_confirmation"):
        fail(400, "Пароли не совпадают.")
    return name, key, address, password


def add_user(name, key, address, password, role_name):
    if db.session.scalar(select(User.id).where(User.email == address)):
        fail(409, "Аккаунт с такой почтой уже существует.")
    if db.session.scalar(select(User.id).where(User.username_key == key)):
        fail(409, "Это имя пользователя уже занято.")
    role = db.session.scalar(select(Role).where(Role.name == role_name))
    user = User(username=name, username_key=key, email=address,
                password_hash=generate_password_hash(password), role=role)
    db.session.add(user)
    commit("Имя пользователя или электронная почта уже заняты.")
    return user


@accounts.get("/auth/me")
def auth_me():
    return {"user": public_user(current_user) if current_user.is_authenticated else None,
            "csrf_token": csrf_token()}


@accounts.post("/auth/register")
def register():
    data = body("username", "email", "password", "password_confirmation")
    current_app.extensions["login_limiter"].reserve("", action="register")
    user = add_user(*credentials(data), "user")
    return {"user": public_user(user)}, 201


@accounts.post("/auth/login")
def sign_in():
    data = body("email", "password")
    address = email(data)
    password = text_field(data, "password", "Пароль", 1, 128, trim=False)
    limiter = current_app.extensions["login_limiter"]
    key = limiter.reserve(address)
    user = db.session.scalar(select(User).where(User.email == address))
    password_hash = user.password_hash if user else DUMMY_HASH
    valid = check_password_hash(password_hash, password)
    if not valid or user is None:
        fail(401, "Неверная почта или пароль.")
    # Удерживаем блокировку записи до выдачи сессии, если одновременно меняется пароль.
    result = db.session.execute(update(User).where(
        User.id == user.id, User.password_hash == password_hash
    ).values(password_hash=password_hash, updated_at=User.updated_at))
    if result.rowcount != 1:
        fail(401, "Неверная почта или пароль.")
    replace_login(user)
    limiter.clear_account(key)
    return {"user": public_user(user), "csrf_token": csrf_token()}


@accounts.post("/auth/logout")
def sign_out():
    end_login()
    return {"user": None, "csrf_token": csrf_token()}


@accounts.get("/users")
@admin_required
def users():
    return paginated(select(User).order_by(User.id.desc()), public_user)


@accounts.get("/users/me")
@login_required
def user_me():
    return public_user(current_user)


@accounts.patch("/users/me")
@login_required
def update_me():
    data = body("username")
    current_user.username, current_user.username_key = username(data)
    commit("Это имя пользователя уже занято.")
    return public_user(current_user)


@accounts.post("/users/me/change-password")
@login_required
def change_password():
    user = current_user._get_current_object()
    data = body("current_password", "password", "password_confirmation")
    current = text_field(data, "current_password", "Текущий пароль", 1, 128, trim=False)
    new = text_field(data, "password", "Новый пароль", 10, 128, trim=False)
    if new != data.get("password_confirmation"):
        fail(400, "Пароли не совпадают.")
    limiter = current_app.extensions["login_limiter"]
    limiter.reserve(user.email, action="password")
    old_hash = user.password_hash
    if not check_password_hash(old_hash, current):
        fail(400, "Текущий пароль указан неверно.")
    result = db.session.execute(update(User).where(
        User.id == user.id, User.password_hash == old_hash
    ).values(password_hash=generate_password_hash(new)))
    if result.rowcount != 1:
        fail(409, "Пароль уже изменился. Войдите повторно.")
    replace_login(user, revoke_all=True)
    return {"user": public_user(user), "csrf_token": csrf_token()}
