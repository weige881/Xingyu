"""本机操作者入口。管理员身份不会通过浏览器自行注册或由请求参数授予。"""

import argparse
import unicodedata

from .core import ROOT, Store, audit, configuration


def set_admin(db, name, enabled):
    canonical = unicodedata.normalize("NFKC", name).casefold().strip()
    with db.connect(True) as c:
        user = c.execute("SELECT id,admin,active FROM users WHERE canonical=?", (canonical,)).fetchone()
        if not user or not user["active"]:
            raise ValueError("未找到可用账号，请先在本机网站注册。")
        if bool(user["admin"]) == enabled:
            return False
        c.execute("UPDATE users SET admin=? WHERE id=?", (int(enabled), user["id"]))
        audit(c, "operator", "role.grant" if enabled else "role.revoke", user["id"], not enabled, enabled)
        return True


def main():
    parser = argparse.ArgumentParser(description="指定本机已注册账号的平台权限")
    parser.add_argument("action", choices=["grant", "revoke"])
    parser.add_argument("name", nargs="?")
    a = parser.parse_args()
    e = configuration()
    db = Store(e.get("XY_DATA_DIR") or ROOT / ".local", e)
    name = a.name or input("请输入已注册的本机用户名（不输入密码）\n> ").strip()
    try:
        changed = set_admin(db, name, a.action == "grant")
    except ValueError as e:
        print(e)
        raise SystemExit(1) from None
    print("已更新权限，刷新管理页即可。" if changed else "当前权限与所选操作相同。")


if __name__ == "__main__":
    main()
