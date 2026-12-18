import json
import subprocess
from datetime import UTC, datetime
from secrets import token_urlsafe

import click
from alembic import command
from alembic.config import Config
from sqlalchemy import select
from werkzeug.exceptions import HTTPException
from werkzeug.security import generate_password_hash

from .config import ROOT
from .database import db, utcnow
from .models import Device, Measurement, MeasurementBatch, Post, Role, Sensor, SensorType, User
from .routes.accounts import add_user, credentials

DEMO_FIELDS = {
    "water_temperature": "temperature", "air_temperature": "airTemperature",
    "humidity": "humidity", "pressure": "pressure", "current_speed": "currentSpeed",
    "turbidity": "turbidity", "ph": "ph", "tds": "tds",
}


def migration_config(connection):
    config = Config()
    config.set_main_option("script_location", str(ROOT / "backend" / "migrations"))
    config.attributes["connection"] = connection
    return config


def register_commands(app):
    @app.cli.command("db-upgrade")
    def db_upgrade():
        """Применить миграции Alembic."""
        with db.engine.connect() as connection:
            command.upgrade(migration_config(connection), "head")
        click.echo("Миграции применены.")

    @app.cli.command("create-admin")
    @click.option("--username", prompt="Имя пользователя")
    @click.option("--email", "address", prompt="Электронная почта")
    @click.password_option(prompt="Пароль администратора", confirmation_prompt="Повторите пароль")
    def create_admin(username, address, password):
        """Создать нового администратора локально."""
        try:
            user = add_user(*credentials({
                "username": username, "email": address,
                "password": password, "password_confirmation": password,
            }), "admin")
        except HTTPException as error:
            raise click.ClickException(error.description) from error
        click.echo(f"Создан администратор {user.username}.")

    @app.cli.command("seed-demo")
    def seed_demo():
        """Импортировать исходные демонстрационные показания."""
        try:
            result = subprocess.run(
                ["node", "-e", "process.stdout.write(require('./backend/export-readings.cjs').exportReadings())"],
                cwd=ROOT, capture_output=True, check=True, text=True, encoding="utf-8",
            )
            source = json.loads(result.stdout)
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            raise click.ClickException("Не удалось прочитать публичный экспорт. Проверьте Node.js.") from error
        if source["mode"] != "demo":
            raise click.ClickException("Ожидался источник в демонстрационном режиме.")
        serial = "FV-LAB-01"
        if db.session.scalar(select(Device.id).where(Device.serial_number == serial)):
            click.echo("Демонстрационное устройство уже существует. Импорт пропущен.")
            return
        device = Device(serial_number=serial, name="Речная станция",
                        description="Демонстрационный буй с архивными замерами воды и воздуха.")
        db.session.add(device)
        db.session.flush()
        sensors = {}
        for kind in db.session.scalars(select(SensorType).order_by(SensorType.id)):
            if kind.code in DEMO_FIELDS:
                sensor = Sensor(device_id=device.id, sensor_type_id=kind.id, name=kind.name)
                sensors[DEMO_FIELDS[kind.code]] = sensor
                db.session.add(sensor)
        db.session.flush()
        batches = []
        for reading in source["readings"]:
            batch = MeasurementBatch(device_id=device.id, is_test=True,
                                     measured_at=datetime.fromtimestamp(reading["time"] / 1000, UTC))
            db.session.add(batch)
            batches.append((batch, reading))
        db.session.flush()
        for batch, reading in batches:
            db.session.add_all(
                Measurement(batch_id=batch.id, sensor_id=sensor.id, value=reading[field])
                for field, sensor in sensors.items() if reading.get(field) is not None
            )
        # У служебного автора обычная роль, случайный пароль нигде не сохраняется.
        author = db.session.scalar(select(User).where(User.email == "lab-demo@farvater.invalid"))
        if author is None:
            role = db.session.scalar(select(Role).where(Role.name == "user"))
            author = User(role=role, username="Фарватер Lab", username_key="farvater:demo",
                          email="lab-demo@farvater.invalid", password_hash=generate_password_hash(token_urlsafe(48)))
            db.session.add(author)
            db.session.flush()
        db.session.add(Post(
            author=author, title="Лаборатория открыта", published_at=utcnow(),
            content="В обзоре показан демонстрационный архив станции. "
                    "В истории можно выбрать датчик и сравнить замеры за разные периоды.",
        ))
        db.session.commit()
        click.echo(f"Добавлено демонстрационных сеансов: {len(batches)}.")
