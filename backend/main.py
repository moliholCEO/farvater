import os
from pathlib import Path

from flask import Flask, abort, current_app, request, send_from_directory
from sqlalchemy.engine import make_url
from werkzeug.exceptions import HTTPException, InternalServerError
from werkzeug.routing import PathConverter

from .config import settings
from .database import db
from .routes.accounts import accounts
from .routes.catalog import catalog
from .routes.measurements import measurements
from .services.security import LoginLimiter, login, verify_csrf


class BrowserPath(PathConverter):
    regex = r"(?!api(?:/|$))[^/].*?"


def create_app(overrides=None):
    app = Flask(__name__, static_folder=None)
    app.url_map.converters["browser"] = BrowserPath
    app.config.from_mapping(settings())
    if overrides:
        app.config.update(overrides)
    url = make_url(app.config["SQLALCHEMY_DATABASE_URI"])
    if url.get_backend_name() == "sqlite" and url.database not in {None, "", ":memory:"}:
        Path(url.database).parent.mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    login.init_app(app)
    app.extensions["login_limiter"] = LoginLimiter()
    app.register_blueprint(accounts)
    app.register_blueprint(catalog)
    app.register_blueprint(measurements)
    app.before_request(verify_csrf)

    from .commands import register_commands
    register_commands(app)

    @app.after_request
    def secure_response(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; font-src 'self'; connect-src 'self'; "
            "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
        )
        if app.config["PUBLIC_HTTPS"]:
            response.headers["Strict-Transport-Security"] = "max-age=86400"
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.errorhandler(HTTPException)
    def error_response(error):
        if request.path == "/api" or request.path.startswith("/api/"):
            messages = {
                404: "Маршрут не найден.", 405: "Метод не поддерживается.",
                413: "Размер запроса слишком большой.", 415: "Ожидается Content-Type: application/json.",
                500: "Внутренняя ошибка сервера.",
            }
            message = messages.get(error.code, "Некорректный запрос." if error.code == 400
                                   else "Не удалось выполнить запрос.")
            if error.code != 500 and error.description != type(error).description:
                message = error.description
            response = current_app.json.response(error={"status": error.code, "message": message})
            response.status_code = error.code
            if error.code == 405 and error.valid_methods:
                response.headers["Allow"] = ", ".join(error.valid_methods)
            if error.code == 429:
                response.headers["Retry-After"] = "900"
            return response
        return error

    @app.errorhandler(500)
    def internal_error(error):
        db.session.rollback()
        return error_response(InternalServerError())

    @app.get("/assets/<path:name>")
    def assets(name):
        return send_from_directory(app.config["FRONTEND_DIR"] / "assets", name, max_age=31536000)

    @app.get("/theme-init.js")
    def theme_script():
        return send_from_directory(app.config["FRONTEND_DIR"], "theme-init.js")

    # React Router разрешает маршруты браузера. Ошибочные URL API остаются ответами JSON.
    @app.get("/")
    @app.get("/<browser:path>")
    def frontend(path=""):
        if "." in path.rsplit("/", 1)[-1]:
            abort(404)
        if not (app.config["FRONTEND_DIR"] / "index.html").is_file():
            return "Соберите Frontend командой node build.cjs или откройте Vite.", 503
        return send_from_directory(app.config["FRONTEND_DIR"], "index.html")

    return app


if __name__ == "__main__":
    from waitress import serve

    application = create_app()
    application.config["DEBUG"] = False
    serve(application, host="127.0.0.1", port=int(os.getenv("BACKEND_PORT", "5517")),
          threads=4, max_request_body_size=64 * 1024)
