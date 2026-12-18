from alembic import context

from backend.database import db
from backend import models  # noqa: F401 — register model metadata for autogenerate

connection = context.config.attributes["connection"]
sqlite = connection.dialect.name == "sqlite"
context.configure(connection=connection, target_metadata=db.metadata, compare_type=True,
                  transactional_ddl=True)
with context.begin_transaction():
    if sqlite:
        # sqlite3 в legacy transaction mode не открывает транзакцию для DDL.
        connection.exec_driver_sql("BEGIN")
    context.run_migrations()
