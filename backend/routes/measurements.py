import math
from datetime import timedelta

from flask import Blueprint, request
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError

from ..database import db, iso, utcnow
from ..models import Device, Measurement, MeasurementBatch, Sensor
from ..services.http import body, by_id, commit, fail, integer, page_meta, paging, timestamp
from ..services.security import admin_required
from .catalog import device_json, sensor_json

measurements = Blueprint("measurements", __name__, url_prefix="/api/measurements")


def date_filters():
    lower = request.args.get("from")
    upper = request.args.get("to")
    start = timestamp(lower, "from") if lower is not None else None
    end = timestamp(upper, "to") if upper is not None else None
    if start and end and start > end:
        fail(400, "Начало периода должно предшествовать концу.")
    filters = []
    if start:
        filters.append(MeasurementBatch.measured_at >= start)
    if end:
        filters.append(MeasurementBatch.measured_at <= end)
    return filters


def opt_int(key):
    value = request.args.get(key)
    return integer(value, key) if value is not None else None


@measurements.get("")
def history():
    filters = date_filters()
    for key, column in (
        ("device_id", MeasurementBatch.device_id),
        ("sensor_type_id", Sensor.sensor_type_id),
        ("sensor_id", Measurement.sensor_id),
    ):
        value = opt_int(key)
        if value is not None:
            filters.append(column == value)
    sort = request.args.get("sort", "desc")
    if sort not in {"desc", "asc"}:
        fail(400, "Сортировка принимает значения asc или desc.")
    order = MeasurementBatch.measured_at.desc() if sort == "desc" else MeasurementBatch.measured_at.asc()
    statement = select(Measurement, MeasurementBatch, Sensor, Device).join(
        MeasurementBatch, Measurement.batch_id == MeasurementBatch.id
    ).join(Sensor, Measurement.sensor_id == Sensor.id).join(
        Device, MeasurementBatch.device_id == Device.id
    ).where(*filters)
    page, per_page = paging()
    total = db.session.scalar(select(func.count()).select_from(
        statement.with_only_columns(Measurement.id).subquery()
    ))
    rows = db.session.execute(statement.order_by(order, Measurement.id).limit(per_page)
                              .offset((page - 1) * per_page)).all()
    return {"items": [{
        "id": item.id, "batch_id": batch.id, "device_id": device.id, "device_name": device.name,
        "sensor": sensor_json(sensor), "measured_at": iso(batch.measured_at),
        "received_at": iso(batch.received_at), "is_test": batch.is_test, "value": item.value,
    } for item, batch, sensor, device in rows], **page_meta(page, per_page, total)}


@measurements.get("/latest")
def latest():
    id = opt_int("device_id")
    device = by_id(Device, id) if id is not None else db.session.scalar(
        select(Device).order_by(Device.id).limit(1))
    if device is None:
        return {"device": None, "batch": None, "items": []}
    batch = db.session.scalar(select(MeasurementBatch).where(
        MeasurementBatch.device_id == device.id
    ).order_by(MeasurementBatch.measured_at.desc()).limit(1))
    statement = select(Sensor, Measurement.value).where(Sensor.device_id == device.id)
    if batch:
        statement = statement.outerjoin(Measurement, and_(
            Measurement.sensor_id == Sensor.id, Measurement.batch_id == batch.id))
        rows = db.session.execute(statement.order_by(Sensor.id)).all()
    else:
        rows = [(sensor, None) for sensor in db.session.scalars(
            select(Sensor).where(Sensor.device_id == device.id).order_by(Sensor.id))]
    return {"device": device_json(device, batch),
            "batch": {"id": batch.id, "measured_at": iso(batch.measured_at),
                      "is_test": batch.is_test} if batch else None,
            "items": [{"sensor": sensor_json(sensor), "value": value} for sensor, value in rows]}


@measurements.get("/series")
def series():
    sensor = by_id(Sensor, integer(request.args.get("sensor_id"), "sensor_id"))
    filters = [MeasurementBatch.device_id == sensor.device_id, *date_filters()]
    hours = opt_int("hours")
    if hours is not None:
        if hours > 24 * 366:
            fail(400, "Период не может быть больше 366 дней.")
        anchor = db.session.scalar(select(func.max(MeasurementBatch.measured_at)).where(*filters))
        if anchor:
            filters.append(MeasurementBatch.measured_at >= anchor - timedelta(hours=hours))
    # LEFT JOIN сохраняет пустые точки датчика. Прореживаем длинный ряд только для графика.
    ranked = select(
        MeasurementBatch.measured_at.label("measured_at"),
        MeasurementBatch.is_test.label("is_test"),
        Measurement.value.label("value"),
        func.row_number().over(order_by=MeasurementBatch.measured_at).label("row_number"),
        func.count().over().label("size"),
    ).outerjoin(Measurement, and_(
        Measurement.batch_id == MeasurementBatch.id, Measurement.sensor_id == sensor.id
    )).where(*filters).subquery()
    step = (ranked.c.size + 597) // 598
    rows = db.session.execute(select(ranked).where(or_(
        ranked.c.row_number == 1, ranked.c.row_number == ranked.c.size,
        ranked.c.size <= 600, (ranked.c.row_number - 1) % step == 0,
    )).order_by(ranked.c.row_number)).all()
    return {"sensor": sensor_json(sensor),
            "total": rows[0].size if rows else 0,
            "items": [{"measured_at": iso(row.measured_at),
                       "value": row.value, "is_test": row.is_test} for row in rows]}


VALUE_LIMITS = {
    "water_temperature": (-100, 150), "air_temperature": (-100, 150),
    "humidity": (0, 100), "pressure": (0, 2000), "current_speed": (0, 100),
    "turbidity": (0, 100000), "ph": (0, 14), "tds": (0, 1000000),
}


@measurements.post("")
@admin_required
def record_measurement():
    data = body("device_id", "measured_at", "values")
    device = by_id(Device, integer(data.get("device_id"), "device_id"))
    measured = timestamp(data.get("measured_at"), "measured_at")
    if measured > utcnow() + timedelta(minutes=5):
        fail(400, "Время измерения находится в будущем.")
    readings = data.get("values")
    if not isinstance(readings, list) or not 1 <= len(readings) <= 100:
        fail(400, "Добавьте от 1 до 100 показаний.")
    values = {}
    for entry in readings:
        if not isinstance(entry, dict) or set(entry) != {"sensor_id", "value"}:
            fail(400, "Укажите sensor_id и value для каждого показания.")
        id = integer(entry["sensor_id"], "sensor_id")
        value = entry["value"]
        if id in values:
            fail(400, "Датчик встречается дважды в одном сеансе.")
        if type(value) not in (int, float) or not -1e9 <= value <= 1e9 or not math.isfinite(value):
            fail(400, "Показание должно быть конечным числом в диапазоне ±1 млрд.")
        values[id] = value
    sensors = list(db.session.scalars(select(Sensor).where(Sensor.id.in_(values))))
    if len(sensors) != len(values) or any(sensor.device_id != device.id for sensor in sensors):
        fail(422, "Все датчики должны принадлежать выбранному устройству.")
    for sensor in sensors:
        low, high = VALUE_LIMITS.get(sensor.sensor_type.code, (-1e9, 1e9))
        if not low <= values[sensor.id] <= high:
            fail(422, f"«{sensor.name}»: допустимый диапазон от {low} до {high} {sensor.sensor_type.unit}.")
    batch = MeasurementBatch(device_id=device.id, measured_at=measured, is_test=True)
    db.session.add(batch)
    # Вместе с сеансом записываются все показания или ни одного.
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        fail(409, "На это время уже есть сеанс измерений устройства.")
    db.session.add_all(Measurement(batch_id=batch.id, sensor_id=id, value=value)
                       for id, value in values.items())
    commit()
    return {"id": batch.id, "device_id": device.id, "measured_at": iso(batch.measured_at),
            "received_at": iso(batch.received_at), "is_test": True, "count": len(values)}, 201
