"""initial schema

Revision ID: 0001
Revises: none
"""
from alembic import op
import sqlalchemy as sa


revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('devices',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('serial_number', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_devices')),
        sa.UniqueConstraint('serial_number', name=op.f('uq_devices_serial_number'))
    )
    op.create_table('roles',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=16), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_roles')),
        sa.UniqueConstraint('name', name=op.f('uq_roles_name'))
    )
    op.create_table('sensor_types',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('code', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('unit', sa.String(length=24), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_sensor_types')),
        sa.UniqueConstraint('code', name=op.f('uq_sensor_types_code'))
    )
    op.create_table('measurement_batches',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('device_id', sa.Integer(), nullable=False),
        sa.Column('measured_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('received_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('is_test', sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(['device_id'], ['devices.id'], name=op.f('fk_measurement_batches_device_id_devices'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_measurement_batches')),
        sa.UniqueConstraint('device_id', 'measured_at', name=op.f('uq_measurement_batches_device_id'))
    )
    op.create_index('ix_batches_measured_at', 'measurement_batches', ['measured_at', 'id'], unique=False)
    op.create_table('sensors',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('device_id', sa.Integer(), nullable=False),
        sa.Column('sensor_type_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['device_id'], ['devices.id'], name=op.f('fk_sensors_device_id_devices'), ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['sensor_type_id'], ['sensor_types.id'], name=op.f('fk_sensors_sensor_type_id_sensor_types')),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_sensors')),
        sa.UniqueConstraint('device_id', 'name', name=op.f('uq_sensors_device_id'))
    )
    op.create_index('ix_sensors_type_device', 'sensors', ['sensor_type_id', 'device_id'], unique=False)
    op.create_table('users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('role_id', sa.Integer(), nullable=False),
        sa.Column('username', sa.String(length=40), nullable=False),
        sa.Column('username_key', sa.String(length=120), nullable=False),
        sa.Column('email', sa.String(length=254), nullable=False),
        sa.Column('password_hash', sa.String(length=256), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['role_id'], ['roles.id'], name=op.f('fk_users_role_id_roles')),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_users')),
        sa.UniqueConstraint('email', name=op.f('uq_users_email')),
        sa.UniqueConstraint('username_key', name=op.f('uq_users_username_key'))
    )
    op.create_table('login_sessions',
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_login_sessions_user_id_users'), ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('token_hash', name=op.f('pk_login_sessions'))
    )
    op.create_index(op.f('ix_login_sessions_expires_at'), 'login_sessions', ['expires_at'], unique=False)
    op.create_index(op.f('ix_login_sessions_user_id'), 'login_sessions', ['user_id'], unique=False)
    op.create_table('measurements',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('batch_id', sa.Integer(), nullable=False),
        sa.Column('sensor_id', sa.Integer(), nullable=False),
        sa.Column('value', sa.Float(), nullable=False),
        sa.CheckConstraint('value >= -1000000000 AND value <= 1000000000', name=op.f('ck_measurements_finite_value')),
        sa.ForeignKeyConstraint(['batch_id'], ['measurement_batches.id'], name=op.f('fk_measurements_batch_id_measurement_batches'), ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['sensor_id'], ['sensors.id'], name=op.f('fk_measurements_sensor_id_sensors'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_measurements')),
        sa.UniqueConstraint('batch_id', 'sensor_id', name=op.f('uq_measurements_batch_id'))
    )
    op.create_index(op.f('ix_measurements_sensor_id'), 'measurements', ['sensor_id'], unique=False)
    op.create_table('posts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('author_id', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=140), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['author_id'], ['users.id'], name=op.f('fk_posts_author_id_users'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_posts'))
    )
    op.create_index(op.f('ix_posts_published_at'), 'posts', ['published_at'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_posts_published_at'), table_name='posts')
    op.drop_table('posts')
    op.drop_index(op.f('ix_measurements_sensor_id'), table_name='measurements')
    op.drop_table('measurements')
    op.drop_index(op.f('ix_login_sessions_user_id'), table_name='login_sessions')
    op.drop_index(op.f('ix_login_sessions_expires_at'), table_name='login_sessions')
    op.drop_table('login_sessions')
    op.drop_table('users')
    op.drop_index('ix_sensors_type_device', table_name='sensors')
    op.drop_table('sensors')
    op.drop_index('ix_batches_measured_at', table_name='measurement_batches')
    op.drop_table('measurement_batches')
    op.drop_table('sensor_types')
    op.drop_table('roles')
    op.drop_table('devices')
