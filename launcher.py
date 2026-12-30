"""行遇本地便携入口。建议从 run.cmd 启动。"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))


def launch():
    from app.__main__ import main

    command = sys.argv[1] if len(sys.argv) > 1 else "start"
    if command == "start":
        main(sys.argv[2:])
    elif command in ("grant", "revoke"):
        from app.manage import main as manage

        manage()
    else:
        from app.maintenance import main as maintain

        maintain()


if __name__ == "__main__":
    try:
        launch()
    except KeyboardInterrupt:
        print("\n本机服务已停止。")
    except ImportError:
        print("未找到完整运行环境。请先完整解压便携包，或在源码目录执行 uv sync --frozen。")
        raise SystemExit(1) from None
    except (OSError, RuntimeError, ValueError) as exc:
        if isinstance(exc, RuntimeError):
            print(str(exc))
        else:
            print("本机文件或设置不完整，请核对目录、可写权限和版本。")
        print("若急需使用，请双击同一文件夹中的行遇-离线体验.html。")
        raise SystemExit(1) from None
    except Exception:  # noqa: BLE001 - 控制台不回显配置或上游信息
        print("行遇无法继续。请保留原文件，检查磁盘状态或在新目录恢复备份。")
        raise SystemExit(1) from None
