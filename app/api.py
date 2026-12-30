"""本机单进程入口。前端只暴露 dist 下的构建资源。"""

import re
import sqlite3

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import admin, agency, assistant, geo, identity, trips
from .core import DATA_VERSION, ROOT, VERSION, Store, configuration, installation
from .gateway import Gateway, ServiceError


def problem(text, status):
    return JSONResponse({"detail": text}, status_code=status, headers={"Cache-Control": "no-store"})


def create_app(directory=None, overrides=None, static=None):
    env = configuration(overrides)
    app = FastAPI(
        title="行遇",
        version=VERSION,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        redirect_slashes=False,
    )
    app.state.db = Store(directory or env.get("XY_DATA_DIR") or ROOT / ".local", env)
    app.state.gateway = Gateway(app.state.db)
    dist = static or ROOT / "dist"

    @app.exception_handler(ServiceError)
    async def service_error(request, exc):
        return problem(
            exc.reason, 429 if exc.status in ("cap", "rate") else 403 if exc.status == "disabled" else 503
        )

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return problem("没有通过输入检查，请核对必填内容、格式及长度。", 422)

    @app.exception_handler(sqlite3.Error)
    async def database_error(request, exc):
        return problem("暂时无法读写本机数据，请稍后重试。", 503)

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        host = request.headers.get("host", "")
        origin = request.headers.get("origin")
        if not re.fullmatch(r"(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?", host):
            return problem("只支持本机访问。", 403)
        if origin and origin not in ("http://" + host, "https://" + host):
            return problem("请从行遇本机页面操作。", 403)
        if request.method not in {"GET", "HEAD"}:
            if request.headers.get("x-xingyu") != "1":
                return problem("请从行遇页面重新发起。", 403)
            raw = request.headers.get("content-length", "0")
            if not raw.isdigit() or int(raw) > 1600000 or "transfer-encoding" in request.headers:
                return problem("这次提交太长，试试精简一下。", 413)
        try:
            response = await call_next(request)
        except Exception:  # noqa: BLE001 - 最外层只返回脱敏故障提示
            # 故障响应不携带上游请求、认证参数、校验原值或正文。
            return problem("暂时无法完成这一步，原有内容已保留。", 500)
        if not request.url.path.startswith("/assets/") or request.url.path.endswith((".css", ".js")):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(self), microphone=(), camera=()"
        return response

    for router in (
        identity.router,
        trips.router,
        assistant.router,
        geo.router,
        agency.router,
        admin.router,
    ):
        app.include_router(router)

    @app.get("/api/health")
    def status():
        return {
            "name": "xingyu",
            "version": VERSION,
            "data": DATA_VERSION,
            "installation": installation(app.state.db.folder),
            "ready": (dist / "index.html").is_file(),
        }

    if (dist / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=str(dist / "assets")), name="assets")

    @app.get("/")
    @app.get("/staff")
    @app.get("/admin")
    @app.get("/s/{share}")
    def home():
        if not (dist / "index.html").is_file():
            return problem("前端文件尚未生成，请运行构建脚本或使用完整交付包。", 503)
        return FileResponse(dist / "index.html")

    return app
