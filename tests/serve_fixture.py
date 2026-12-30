"""独立回归服务。临时数据目录由测试程序创建，禁用真实外部渠道。"""

import asyncio
import os
import socket
import sys
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.api import create_app


async def run():
    folder = Path(os.environ["XY_DATA_DIR"])
    if not folder.name.startswith("xy-test-") or any(folder.iterdir()):
        raise ValueError("浏览器测试需要独立的空目录")
    app = create_app(folder, {})
    server = uvicorn.Server(
        uvicorn.Config(
            app, access_log=False, log_level="warning", server_header=False, timeout_graceful_shutdown=3
        )
    )
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        task = asyncio.create_task(server.serve(sockets=[s]))
        for _ in range(150):
            if server.started:
                break
            if task.done():
                await task
            await asyncio.sleep(0.1)
        if not server.started:
            raise RuntimeError("启动超时")
        print(f"http://127.0.0.1:{s.getsockname()[1]}", flush=True)
        await asyncio.to_thread(sys.stdin.readline)
        server.should_exit = True
        await task


if __name__ == "__main__":
    asyncio.run(run(), loop_factory=asyncio.SelectorEventLoop)
