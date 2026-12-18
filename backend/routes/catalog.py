import re
from datetime import timedelta

from flask import Blueprint, request
from flask_login import current_user
from sqlalchemy import func, select

from ..database import db, iso, utcnow
from ..models import Device, MeasurementBatch, Post, Sensor, SensorType, User
from ..services.http import body, by_id, commit, fail, integer, page_meta, paginated, paging, text_field
from ..services.security import admin_required, require_admin

catalog = Blueprint("catalog", __name__, url_prefix="/api")
UNLOADED = object()


def post_json(post):
    return {
        "id": post.id, "author": post.author.username, "title": post.title, "content": post.content,
        "created_at": iso(post.created_at), "updated_at": iso(post.updated_at),
        "published_at": iso(post.published_at),
    }


def update_post(post, data):
    for key, title, size in (("title", "Заголовок", 140), ("content", "Текст", 6000)):
        if key in data or post.id is None:
            setattr(post, key, text_field(data, key, title, 1, size))
    if "published" in data:
        if type(data["published"]) is not bool:
            fail(400, "Поле published должно быть логическим.")
        post.published_at = (post.published_at or utcnow()) if data["published"] else None


@catalog.get("/posts")
def posts():
    visibility = request.args.get("visibility", "published")
    statement = select(Post)
    if visibility == "published":
        statement = statement.where(Post.published_at.is_not(None)).order_by(
            Post.published_at.desc(), Post.id.desc())
    elif visibility == "all":
        require_admin()
        statement = statement.order_by(Post.updated_at.desc(), Post.id.desc())
    else:
        fail(400, "visibility принимает значения published или all.")
    return paginated(statement, post_json)


@catalog.get("/posts/<int:id>")
def get_post(id):
    post = by_id(Post, id)
    if not post.published_at and not (current_user.is_authenticated and current_user.role.name == "admin"):
        fail(404, "Объявление не найдено.")
    return post_json(post)


@catalog.post("/posts")
@admin_required
def create_post():
    post = Post(author_id=current_user.id)
    update_post(post, body("title", "content", "published"))
    db.session.add(post)
    commit()
    return post_json(post), 201


@catalog.patch("/posts/<int:id>")
@admin_required
def edit_post(id):
    post = by_id(Post, id)
    update_post(post, body("title", "content", "published"))
    commit()
    return post_json(post)


@catalog.delete("/posts/<int:id>")
@admin_required
def delete_post(id):
    db.session.delete(by_id(Post, id))
    commit()
    return "", 204


def device_json(device, last=UNLOADED):
    if last is UNLOADED:
        last = db.session.scalar(select(MeasurementBatch).where(
            MeasurementBatch.device_id == device.id
        ).order_by(MeasurementBatch.measured_at.desc()).limit(1))
    status = "empty"
    if last:
        status = "demo" if last.is_test else (
            "recent" if last.measured_at >= utcnow() - timedelta(hours=2) else "stale")
    return {
        "id": device.id, "serial_number": device.serial_number, "name": device.name,
        "description": device.description, "created_at": iso(device.created_at),
        "updated_at": iso(device.updated_at), "status": status,
        "last_measured_at": iso(last.measured_at) if last else None,
    }


def update_device(device, data):
    if "serial_number" in data or device.id is None:
        serial = text_field(data, "serial_number", "Серийный номер", 1, 40)
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", serial):
            fail(400, "Серийный номер допускает латинские буквы, цифры, дефис и подчёркивание.")
        device.serial_number = serial.upper()
    if "name" in data or device.id is None:
        device.name = text_field(data, "name", "Название", 1, 120)
    if "description" in data:
        device.description = text_field(data, "description", "Описание", 0, 1000)


@catalog.get("/devices")
def devices():
    page, per_page = paging()
    latest = select(MeasurementBatch.id).where(MeasurementBatch.device_id == Device.id).order_by(
        MeasurementBatch.measured_at.desc()
    ).limit(1).correlate(Device).scalar_subquery()
    rows = db.session.execute(select(Device, MeasurementBatch).outerjoin(
        MeasurementBatch, MeasurementBatch.id == latest
    ).order_by(Device.id).limit(per_page).offset((page - 1) * per_page)).all()
    count = db.session.scalar(select(func.count()).select_from(Device))
    return {"items": [device_json(device, batch) for device, batch in rows],
            **page_meta(page, per_page, count)}


@catalog.get("/devices/<int:id>")
def get_device(id):
    return device_json(by_id(Device, id))


@catalog.post("/devices")
@admin_required
def create_device():
    device = Device()
    update_device(device, body("serial_number", "name", "description"))
    db.session.add(device)
    commit("Этот серийный номер уже используется.")
    return device_json(device), 201


@catalog.patch("/devices/<int:id>")
@admin_required
def edit_device(id):
    device = by_id(Device, id)
    update_device(device, body("serial_number", "name", "description"))
    commit("Этот серийный номер уже используется.")
    return device_json(device)


@catalog.delete("/devices/<int:id>")
@admin_required
def delete_device(id):
    device = by_id(Device, id)
    db.session.delete(device)
    commit("Сначала удалите датчики устройства. Устройство с историей удалить нельзя.")
    return "", 204


def type_json(kind):
    return {"id": kind.id, "code": kind.code, "name": kind.name, "unit": kind.unit,
            "description": kind.description}


def sensor_json(sensor):
    return {"id": sensor.id, "device_id": sensor.device_id, "name": sensor.name,
            "type": type_json(sensor.sensor_type), "created_at": iso(sensor.created_at)}


@catalog.get("/sensor-types")
def sensor_types():
    return paginated(select(SensorType).order_by(SensorType.id), type_json)


@catalog.get("/devices/<int:id>/sensors")
def sensors(id):
    by_id(Device, id)
    return paginated(select(Sensor).where(Sensor.device_id == id).order_by(Sensor.id), sensor_json)


@catalog.post("/devices/<int:id>/sensors")
@admin_required
def add_sensor(id):
    by_id(Device, id)
    data = body("name", "sensor_type_id")
    kind = by_id(SensorType, integer(data.get("sensor_type_id"), "sensor_type_id"))
    sensor = Sensor(device_id=id, sensor_type=kind, name=text_field(data, "name", "Название", 1, 120))
    db.session.add(sensor)
    commit("У устройства уже есть датчик с таким названием.")
    return sensor_json(sensor), 201


@catalog.patch("/devices/<int:id>/sensors/<int:sensor_id>")
@admin_required
def edit_sensor(id, sensor_id):
    sensor = by_id(Sensor, sensor_id)
    if sensor.device_id != id:
        fail(404, "Датчик не найден.")
    data = body("name")
    sensor.name = text_field(data, "name", "Название", 1, 120)
    commit("У устройства уже есть датчик с таким названием.")
    return sensor_json(sensor)


@catalog.delete("/devices/<int:id>/sensors/<int:sensor_id>")
@admin_required
def delete_sensor(id, sensor_id):
    sensor = by_id(Sensor, sensor_id)
    if sensor.device_id != id:
        fail(404, "Датчик не найден.")
    db.session.delete(sensor)
    commit("Датчик с историей измерений удалить нельзя.")
    return "", 204


@catalog.get("/admin/summary")
@admin_required
def summary():
    return {key: db.session.scalar(select(func.count()).select_from(model)) for key, model in (
        ("devices", Device), ("sensors", Sensor), ("batches", MeasurementBatch),
        ("posts", Post), ("users", User),
    )}
