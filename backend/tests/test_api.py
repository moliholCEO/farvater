import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import URL, select, text
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash

from backend.database import db
from backend.main import create_app
from backend.models import Device, Measurement, MeasurementBatch, User

PASSWORD = "local-test-password"


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.config = {
            "TESTING": True, "SECRET_KEY": "test-key-not-used-by-the-running-app",
            "SQLALCHEMY_DATABASE_URI": URL.create("sqlite", database=str(Path(self.folder.name) / "test.sqlite3")),
            "PUBLIC_HTTPS": True, "SESSION_COOKIE_SECURE": True, "SESSION_COOKIE_NAME": "__Host-farvater",
        }
        self.app = create_app(self.config)
        self.addCleanup(self.dispose, self.app)
        result = self.app.test_cli_runner().invoke(args=["db-upgrade"])
        self.assertEqual(result.exit_code, 0, repr(result.exception))
        self.client = self.app.test_client()

    @staticmethod
    def dispose(app):
        with app.app_context():
            db.engine.dispose()

    def get(self, path, client=None):
        return (client or self.client).get(path, base_url="https://localhost")

    def write(self, method, path, payload=None, *, client=None, token=None, origin="https://localhost"):
        client = client or self.client
        if token is None:
            token = self.get("/api/auth/me", client).json["csrf_token"]
        return client.open(path, method=method, base_url="https://localhost", json=payload,
                           headers={"X-CSRF-Token": token, "Origin": origin})

    def register(self, username="Читатель", email="visitor@example.test", **extra):
        return self.write("POST", "/api/auth/register", {
            "username": username, "email": email, "password": PASSWORD,
            "password_confirmation": PASSWORD, **extra,
        })

    def login(self, email="visitor@example.test", password=PASSWORD, client=None):
        return self.write("POST", "/api/auth/login", {"email": email, "password": password}, client=client)

    def as_admin(self):
        result = self.app.test_cli_runner().invoke(
            args=["create-admin", "--username", "Оператор", "--email", "admin@example.test"],
            input=f"{PASSWORD}\n{PASSWORD}\n",
        )
        self.assertEqual(result.exit_code, 0, repr(result.exception))
        self.assertEqual(self.login("admin@example.test").status_code, 200)

    def device(self, serial="FV-A"):
        response = self.write("POST", "/api/devices", {"serial_number": serial, "name": serial})
        self.assertEqual(response.status_code, 201, response.json)
        return response.json["id"]

    def sensor(self, device_id, name="Вода"):
        type_id = self.get("/api/sensor-types").json["items"][0]["id"]
        response = self.write("POST", f"/api/devices/{device_id}/sensors",
                              {"name": name, "sensor_type_id": type_id})
        self.assertEqual(response.status_code, 201, response.json)
        return response.json["id"]

    def test_registration_login_hash_session_and_logout(self):
        token = self.get("/api/auth/me")
        cookie = token.headers["Set-Cookie"]
        for flag in ("Secure", "HttpOnly", "SameSite=Lax", "Path=/"):
            self.assertIn(flag, cookie)
        self.assertEqual(self.register(role="admin").status_code, 400)
        self.assertEqual(self.register(password_confirmation="other").status_code, 400)
        created = self.register()
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json["user"]["role"], "user")
        self.assertEqual(self.register(email="VISITOR@example.test").status_code, 409)
        self.assertEqual(self.register(username="читатель", email="second@example.test").status_code, 409)
        with self.app.app_context():
            user = db.session.scalar(select(User))
            self.assertNotEqual(user.password_hash, PASSWORD)
            self.assertTrue(check_password_hash(user.password_hash, PASSWORD))
        self.assertEqual(self.login(password="incorrect").status_code, 401)
        result = self.login()
        self.assertEqual(result.status_code, 200)
        self.assertNotEqual(result.json["csrf_token"], token.json["csrf_token"])
        self.assertNotIn("password", str(result.json))
        cookie = self.client.get_cookie("__Host-farvater")
        self.assertEqual(self.get("/api/users/me").status_code, 200)
        self.assertEqual(self.write("POST", "/api/auth/logout").status_code, 200)
        self.client.set_cookie(cookie.key, cookie.value, secure=True)
        self.assertEqual(self.get("/api/users/me").status_code, 401)

    def test_profile_and_password_revoke_other_sessions(self):
        self.register()
        self.login()
        other = self.app.test_client()
        self.assertEqual(self.login(client=other).status_code, 200)
        result = self.write("PATCH", "/api/users/me", {"username": "Новое имя"})
        self.assertEqual(result.json["username"], "Новое имя")
        url = "/api/users/me/change-password"
        data = {"current_password": "wrong", "password": "changed-test-password",
                "password_confirmation": "changed-test-password"}
        self.assertEqual(self.write("POST", url, data).status_code, 400)
        data["current_password"] = PASSWORD
        self.assertEqual(self.write("POST", url, data).status_code, 200)
        self.assertEqual(self.get("/api/users/me").status_code, 200)
        self.assertEqual(self.get("/api/users/me", other).status_code, 401)
        self.assertEqual(self.login().status_code, 401)
        self.assertEqual(self.login(password=data["password"]).status_code, 200)

    def test_permissions_for_anonymous_and_user(self):
        operations = [
            ("POST", "/api/posts"), ("PATCH", "/api/posts/1"), ("DELETE", "/api/posts/1"),
            ("POST", "/api/devices"), ("PATCH", "/api/devices/1"), ("DELETE", "/api/devices/1"),
            ("POST", "/api/devices/1/sensors"), ("PATCH", "/api/devices/1/sensors/1"),
            ("DELETE", "/api/devices/1/sensors/1"), ("POST", "/api/measurements"),
        ]
        for expected in [401, 403]:
            if expected == 403:
                self.register()
                self.login()
            for path in ["/api/users", "/api/admin/summary", "/api/posts?visibility=all"]:
                self.assertEqual(self.get(path).status_code, expected, path)
            for method, path in operations:
                self.assertEqual(self.write(method, path, {}).status_code, expected, path)

    def test_post_lifecycle_and_headers(self):
        self.as_admin()
        data = {"title": "Объявление", "content": "<b>Отображается как текст</b>"}
        created = self.write("POST", "/api/posts", data)
        self.assertEqual(created.status_code, 201)
        post = f"/api/posts/{created.json['id']}"
        anonymous = self.app.test_client()
        self.assertEqual(self.get(post, anonymous).status_code, 404)
        self.assertEqual(self.get("/api/posts", anonymous).json["total"], 0)
        published = self.write("PATCH", post, {"published": True, "title": "Обновление"})
        self.assertNotEqual(published.json["created_at"], published.json["updated_at"])
        visible = self.get(post, anonymous)
        self.assertEqual(visible.json["content"], data["content"])
        self.assertIn("script-src 'self'", visible.headers["Content-Security-Policy"])
        self.assertEqual(visible.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(self.write("DELETE", post).status_code, 204)
        self.assertEqual(self.get(post, anonymous).status_code, 404)

    def test_measurements_filters_integrity_and_restart(self):
        self.as_admin()
        device, other = self.device(), self.device("FV-B")
        catalog = self.get("/api/devices?per_page=1&page=2").json
        self.assertEqual((catalog["total"], catalog["items"][0]["id"]), (2, other))
        sensor, other_sensor = self.sensor(device), self.sensor(other)
        self.assertEqual(self.write("PATCH", f"/api/devices/{device}", {"name": "Первая станция"}).status_code, 200)
        self.assertEqual(self.write("PATCH", f"/api/devices/{other}/sensors/{other_sensor}",
                                    {"name": "Датчик второй станции"}).status_code, 200)
        stamp = datetime.now(UTC) - timedelta(hours=1)
        data = {"device_id": device, "measured_at": stamp.isoformat(),
                "values": [{"sensor_id": other_sensor, "value": 20}]}
        self.assertEqual(self.write("POST", "/api/measurements", data).status_code, 422)
        self.assertEqual(self.get("/api/measurements").json["total"], 0)
        self.assertEqual(self.get(f"/api/measurements/series?sensor_id={sensor}").json["items"], [])
        data["values"][0]["sensor_id"] = sensor
        saved = self.write("POST", "/api/measurements", data)
        self.assertEqual(saved.status_code, 201, saved.json)
        self.assertTrue(saved.json["is_test"])
        self.assertEqual(self.write("POST", "/api/measurements", data).status_code, 409)
        second = {**data, "measured_at": (stamp + timedelta(minutes=5)).isoformat()}
        self.assertEqual(self.write("POST", "/api/measurements", second).status_code, 201)
        self.assertEqual(self.get(f"/api/measurements/series?sensor_id={sensor}&hours=24").json["total"], 2)
        self.assertEqual(self.get(f"/api/measurements/latest?device_id={device}").json["items"][0]["value"], 20)
        self.assertEqual(self.get(f"/api/measurements?device_id={other}").json["total"], 0)
        page = self.get(f"/api/measurements?device_id={device}&sort=asc&per_page=1&page=2").json
        self.assertEqual((page["total"], page["pages"], page["items"][0]["batch_id"]), (2, 2, saved.json["id"] + 1))
        self.assertEqual(self.write("DELETE", f"/api/devices/{device}/sensors/{sensor}").status_code, 409)
        self.assertEqual(self.write("DELETE", f"/api/devices/{device}").status_code, 409)
        self.assertEqual(self.write("DELETE", f"/api/devices/{other}/sensors/{other_sensor}").status_code, 204)
        new_other_sensor = self.sensor(other)
        with self.app.app_context():
            self.assertEqual(db.session.execute(text("PRAGMA foreign_keys")).scalar(), 1)
            for bad in [
                Measurement(batch_id=saved.json["id"], sensor_id=new_other_sensor, value=20),
                MeasurementBatch(device_id=999, measured_at=stamp, is_test=True),
            ]:
                db.session.add(bad)
                with self.assertRaises(IntegrityError):
                    db.session.commit()
                db.session.rollback()
            with self.assertRaises(IntegrityError):
                db.session.execute(text("UPDATE sensors SET device_id=:device WHERE id=:sensor"),
                                   {"device": other, "sensor": sensor})
            db.session.rollback()
        self.assertEqual(self.write("DELETE", f"/api/devices/{other}/sensors/{new_other_sensor}").status_code, 204)
        self.assertEqual(self.write("DELETE", f"/api/devices/{other}").status_code, 204)
        restarted = create_app(self.config)
        self.addCleanup(self.dispose, restarted)
        self.assertEqual(self.get("/api/measurements", restarted.test_client()).json["total"], 2)

    def test_bad_requests_csrf_and_throttling(self):
        self.assertEqual(self.write("POST", "/api/auth/login", {}, token="bad").status_code, 403)
        self.assertEqual(self.write("POST", "/api/auth/login", {}, origin="https://elsewhere.test").status_code, 403)
        self.assertEqual(self.get("/api/measurements?from=2026-01-01").status_code, 400)
        self.assertEqual(self.get("/api/measurements?device_id=x").status_code, 400)
        self.assertEqual(self.get("/api/measurements?sort=x").status_code, 400)
        self.assertEqual(self.get("/api/absent").status_code, 404)
        self.assertEqual(self.get("/api/auth/login").status_code, 405)
        self.assertEqual(self.write("POST", "/api/absent", {}).status_code, 404)
        self.assertEqual(self.write("POST", "/api/auth/login").status_code, 415)
        for _ in range(5):
            self.assertEqual(self.login(password="incorrect").status_code, 401)
        response = self.login(password="incorrect")
        self.assertEqual(response.status_code, 429)
        self.assertIn("Retry-After", response.headers)

    def test_demo_seed_again_uses_public_fields(self):
        runner = self.app.test_cli_runner()
        for _ in range(2):
            result = runner.invoke(args=["seed-demo"])
            self.assertEqual(result.exit_code, 0, repr(result.exception))
        with self.app.app_context():
            self.assertEqual(db.session.scalar(select(Device)).serial_number, "FV-LAB-01")
            model = db.session.scalar(select(MeasurementBatch))
            self.assertTrue(model.is_test)
        readings = self.get("/api/measurements/latest").json
        self.assertEqual(len(readings["items"]), 8)
        self.assertEqual(sum(row["value"] is not None for row in readings["items"]), 3)
        self.assertNotIn("voltage", str(readings))
        self.assertEqual(self.get("/api/posts").json["total"], 1)


if __name__ == "__main__":
    unittest.main()
