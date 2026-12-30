"""仅监听本机，已运行时复用相同实例。"""

import argparse
import asyncio
import http.client
import json
import socket
import webbrowser

import uvicorn

from .api import create_app
from .bundles import ROOT, catalog_js, read_catalog, read_json
from .core import DATA_VERSION, VERSION, configuration, installation


def existing(port, identity):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=1.5)
    try:
        c.request("GET", "/api/health")
        r = c.getresponse()
        payload = json.loads(r.read(2048))
        return (
            r.status == 200
            and payload.get("ready")
            and payload.get("name") == "xingyu"
            and (payload.get("installation"), payload.get("version"), payload.get("data"))
            == (identity, VERSION, DATA_VERSION)
        )
    except (ValueError, OSError, AttributeError, http.client.HTTPException):
        return False
    finally:
        c.close()


def announce(port, open_browser, reused=False):
    url = f"http://127.0.0.1:{port}/"
    print("行遇已在运行。" if reused else "行遇已就绪。关闭此窗口或按 Ctrl+C 可停止服务。", flush=True)
    print(f"网站  {url}", flush=True)
    print("仅限本机使用。没有网络时可直接浏览和规划。", flush=True)
    if open_browser:
        try:
            if webbrowser.open_new_tab(url):
                return
        except (OSError, webbrowser.Error):
            pass
        print("请手动在浏览器中打开上方地址。", flush=True)


async def serve(sock, port, open_browser, env):
    app = create_app(overrides=env)
    cfg = uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        access_log=False,
        log_level="warning",
        server_header=False,
        timeout_graceful_shutdown=5,
    )
    server = uvicorn.Server(cfg)
    task = asyncio.create_task(server.serve(sockets=[sock]))
    while not server.started and not task.done():
        await asyncio.sleep(0.04)
    if server.started:
        await asyncio.to_thread(announce, port, open_browser)
    await task


def main(args=None):
    parser = argparse.ArgumentParser(description="启动行遇本机网站")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器")
    parser.add_argument("--port", type=int, help="指定本机端口，默认 4396")
    opt = parser.parse_args(args)
    if (ROOT / "行遇版本.json").is_file() and read_json(ROOT / "行遇版本.json").get("kind") == "backup":
        raise RuntimeError("这是私有备份。请先在原目录使用 restore 还原到新的文件夹。")
    env = configuration()
    port = opt.port
    if port is None:
        value = env.get("XY_PORT") or "4396"
        port = int(value) if value.isdecimal() else 0
    if not 1024 <= port <= 65535:
        raise RuntimeError("请设置 1024 至 65535 之间的本机端口。")
    dist = ROOT / "dist"
    if not all(
        (dist / f).is_file()
        for f in ("index.html", "assets/site.js", "assets/catalog.js", "assets/styles.css")
    ):
        raise RuntimeError("前端文件不完整。请完整解压本机包，或在源码目录执行 pnpm build。")
    if (dist / "assets/catalog.js").read_text("utf8") != catalog_js(read_catalog(ROOT)):
        raise RuntimeError("网页资料和服务端版本不一致。请重新构建或还原同一版资料。")
    with socket.socket() as sock:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            if existing(port, installation(env.get("XY_DATA_DIR") or ROOT / ".local")):
                announce(port, not opt.no_browser, True)
                return
            raise RuntimeError(
                f"端口 {port} 暂时不可用。请先关闭其他版本，或在命令行运行 run.cmd start --port 4496。"
            ) from None
        # Windows Chrome 取消读取图片时可能重置连接，选择器循环可正常回收。
        asyncio.run(serve(sock, port, not opt.no_browser, env), loop_factory=asyncio.SelectorEventLoop)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except RuntimeError as exc:
        print(exc)
        raise SystemExit(1) from None
