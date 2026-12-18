from flask_login import UserMixin
from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Boolean, Float, String, Text

from .database import UTCDateTime, db, utcnow


class Timestamps:
    created_at = mapped_column(UTCDateTime(), nullable=False, default=utcnow)
    updated_at = mapped_column(UTCDateTime(), nullable=False, default=utcnow, onupdate=utcnow)


class Role(db.Model):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    name = mapped_column(String(16), nullable=False, unique=True)


class User(UserMixin, Timestamps, db.Model):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    role_id = mapped_column(ForeignKey("roles.id"), nullable=False)
    role: Mapped[Role] = relationship(lazy="joined")
    username = mapped_column(String(40), nullable=False)
    username_key = mapped_column(String(120), nullable=False, unique=True)
    email = mapped_column(String(254), nullable=False, unique=True)
    password_hash = mapped_column(String(256), nullable=False)


class LoginSession(db.Model):
    __tablename__ = "login_sessions"
    token_hash = mapped_column(String(64), primary_key=True)
    user_id = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = mapped_column(UTCDateTime(), nullable=False, index=True)


class Device(Timestamps, db.Model):
    __tablename__ = "devices"
    id: Mapped[int] = mapped_column(primary_key=True)
    serial_number = mapped_column(String(40), nullable=False, unique=True)
    name = mapped_column(String(120), nullable=False)
    description = mapped_column(Text, nullable=False, default="")


class SensorType(db.Model):
    __tablename__ = "sensor_types"
    id: Mapped[int] = mapped_column(primary_key=True)
    code = mapped_column(String(40), nullable=False, unique=True)
    name = mapped_column(String(120), nullable=False)
    unit = mapped_column(String(24), nullable=False)
    description = mapped_column(Text, nullable=False, default="")


class Sensor(db.Model):
    __tablename__ = "sensors"
    __table_args__ = (
        UniqueConstraint("device_id", "name"),
        Index("ix_sensors_type_device", "sensor_type_id", "device_id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    device_id = mapped_column(ForeignKey("devices.id", ondelete="RESTRICT"), nullable=False)
    sensor_type_id = mapped_column(ForeignKey("sensor_types.id"), nullable=False)
    sensor_type: Mapped[SensorType] = relationship(lazy="joined")
    name = mapped_column(String(120), nullable=False)
    created_at = mapped_column(UTCDateTime(), nullable=False, default=utcnow)


class MeasurementBatch(db.Model):
    __tablename__ = "measurement_batches"
    __table_args__ = (
        UniqueConstraint("device_id", "measured_at"),
        Index("ix_batches_measured_at", "measured_at", "id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    device_id = mapped_column(ForeignKey("devices.id", ondelete="RESTRICT"), nullable=False)
    measured_at = mapped_column(UTCDateTime(), nullable=False)
    received_at = mapped_column(UTCDateTime(), nullable=False, default=utcnow)
    is_test = mapped_column(Boolean, nullable=False, default=True)


class Measurement(db.Model):
    __tablename__ = "measurements"
    __table_args__ = (
        UniqueConstraint("batch_id", "sensor_id"),
        CheckConstraint("value >= -1000000000 AND value <= 1000000000", name="finite_value"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id = mapped_column(ForeignKey("measurement_batches.id", ondelete="RESTRICT"), nullable=False)
    sensor_id = mapped_column(ForeignKey("sensors.id", ondelete="RESTRICT"), nullable=False, index=True)
    value = mapped_column(Float, nullable=False)


class Post(Timestamps, db.Model):
    __tablename__ = "posts"
    id: Mapped[int] = mapped_column(primary_key=True)
    author_id = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    author: Mapped[User] = relationship(lazy="joined")
    title = mapped_column(String(140), nullable=False)
    content = mapped_column(Text, nullable=False)
    published_at = mapped_column(UTCDateTime(), index=True)
