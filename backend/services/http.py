import re
import unicodedata
from datetime import UTC, datetime

from flask import abort, request
from sqlalchemy.exc import IntegrityError

from ..database import db


def fail(status, message):
    abort(status, description=message)


def body(*allowed):
    data = request.get_json()
    if not isinstance(data, dict):
        fail(400, "Ожидается объект JSON.")
    if set(data).difference(allowed):
        fail(400, "Запрос содержит неизвестные поля.")
    return data


def text_field(data, key, title, low, high, *, trim=True):
    value = data.get(key)
    if isinstance(value, str):
        value = value.strip() if trim else value
        if low <= len(value) <= high and "\x00" not in value:
            return value
    fail(400, f"Поле «{title}» должно содержать от {low} до {high} символов.")


def username(data):
    value = text_field(data, "username", "Имя пользователя", 2, 40)
    if any(unicodedata.category(char).startswith("C") for char in value):
        fail(400, "Имя пользователя содержит недопустимые символы.")
    key = unicodedata.normalize("NFKC", value).casefold()
    if len(key) > 120 or key in {"farvater:demo", "фарватер lab"}:
        fail(400, "Выберите другое имя пользователя.")
    return value, key


def email(data):
    value = text_field(data, "email", "Электронная почта", 3, 254).lower()
    if value.endswith(".invalid") or not re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+", value):
        fail(400, "Введите действительный адрес электронной почты.")
    local, domain = value.split("@")
    if len(local) > 64 or local.startswith(".") or local.endswith(".") or ".." in local:
        fail(400, "Введите действительный адрес электронной почты.")
    if any(len(part) > 63 or part.startswith("-") or part.endswith("-") for part in domain.split(".")):
        fail(400, "Введите действительный адрес электронной почты.")
    return value


def integer(value, key, *, minimum=1, maximum=2_147_483_647):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,10}", value):
        value = int(value)
    if type(value) is not int or not minimum <= value <= maximum:
        fail(400, f"Поле «{key}» должно быть целым числом от {minimum} до {maximum}.")
    return value


def timestamp(value, key):
    try:
        result = datetime.fromisoformat(value)
        if result.utcoffset() is not None:
            return result.astimezone(UTC)
    except (ValueError, TypeError, OverflowError):
        pass
    fail(400, f"Поле «{key}» должно содержать дату ISO 8601 с часовым поясом.")


def paging():
    return (
        integer(request.args.get("page", 1), "page", maximum=1000000),
        integer(request.args.get("per_page", 20), "per_page", maximum=100),
    )


def page_meta(page, per_page, count):
    return {"page": page, "per_page": per_page, "total": count, "pages": (count + per_page - 1) // per_page}


def paginated(statement, serialize):
    page, per_page = paging()
    result = db.paginate(statement, page=page, per_page=per_page, error_out=False)
    return {"items": [serialize(item) for item in result.items],
            **page_meta(page, per_page, result.total)}


def by_id(model, id):
    record = db.session.get(model, id) if id <= 2_147_483_647 else None
    if record is None:
        fail(404, "Запись не найдена.")
    return record


def commit(conflict="Запись уже существует или связана с другими данными."):
    # Уникальность проверяет сама БД, включая параллельные запросы.
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        fail(409, conflict)
