"""Seed the reference tables and protect device ownership at the database boundary."""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

TYPES = (
    ("water_temperature", "Температура воды", "°C", "Температура воды у измерительного буя."),
    ("air_temperature", "Температура воздуха", "°C", "Температура воздуха над водой."),
    ("pressure", "Атмосферное давление", "гПа", "Давление окружающего воздуха."),
    ("humidity", "Относительная влажность воздуха", "%", "Относительная влажность воздуха."),
    ("current_speed", "Скорость течения воды", "м/с", "Скорость потока у станции."),
    ("turbidity", "Мутность воды", "NTU", "Нефелометрическая мутность воды."),
    ("ph", "pH", "pH", "Водородный показатель воды."),
    ("tds", "TDS", "мг/л", "Содержание растворённых веществ."),
)

OWNERSHIP_CONDITION = """
    NOT EXISTS (SELECT 1 FROM sensors s JOIN measurement_batches b ON b.device_id = s.device_id
                WHERE s.id = NEW.sensor_id AND b.id = NEW.batch_id)
"""
TRIGGERS = (
    ("sensors_identity", "sensors", "UPDATE OF device_id, sensor_type_id",
     "OLD.device_id <> NEW.device_id OR OLD.sensor_type_id <> NEW.sensor_type_id",
     "Sensor device and type are immutable"),
    ("batches_device", "measurement_batches", "UPDATE OF device_id",
     "OLD.device_id <> NEW.device_id", "Measurement batch device is immutable"),
    ("measurements_device_insert", "measurements", "INSERT",
     OWNERSHIP_CONDITION, "Sensor and batch belong to different devices"),
    ("measurements_device_update", "measurements", "UPDATE OF batch_id, sensor_id",
     OWNERSHIP_CONDITION, "Sensor and batch belong to different devices"),
)


def upgrade():
    roles = sa.table("roles", sa.column("name", sa.String()))
    op.bulk_insert(roles, [{"name": "user"}, {"name": "admin"}])
    keys = ("code", "name", "unit", "description")
    sensor_types = sa.table("sensor_types", *(sa.column(key, sa.String()) for key in keys))
    op.bulk_insert(sensor_types, [dict(zip(keys, row)) for row in TYPES])

    dialect = op.get_bind().dialect.name
    for name, table, event, condition, message in TRIGGERS:
        if dialect == "sqlite":
            op.execute(f"""
                CREATE TRIGGER {name} BEFORE {event} ON {table}
                FOR EACH ROW WHEN {condition}
                BEGIN SELECT RAISE(ABORT, '{message}'); END
            """)
        elif dialect == "postgresql":
            op.execute(f"""
                CREATE FUNCTION {name}_check() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF {condition} THEN RAISE EXCEPTION '{message}' USING ERRCODE = '23514'; END IF;
                    RETURN NEW;
                END;
                $$
            """)
            op.execute(f"""
                CREATE TRIGGER {name} BEFORE {event} ON {table}
                FOR EACH ROW EXECUTE FUNCTION {name}_check()
            """)
        else:
            raise RuntimeError(f"Unsupported migration dialect: {dialect}")


def downgrade():
    postgres = op.get_bind().dialect.name == "postgresql"
    for name, table, *_ in reversed(TRIGGERS):
        op.execute(f"DROP TRIGGER {name} ON {table}" if postgres else f"DROP TRIGGER {name}")
        if postgres:
            op.execute(f"DROP FUNCTION {name}_check()")
    # Ссылки не позволят удалить справочники, пока они используются.
    op.execute("DELETE FROM roles WHERE name IN ('user', 'admin')")
    sensor_types = sa.table("sensor_types", sa.column("code", sa.String()))
    op.execute(sensor_types.delete().where(sensor_types.c.code.in_([row[0] for row in TYPES])))
