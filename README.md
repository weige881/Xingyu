# 行遇 · Where To Travel

可以从一句话、一张照片或一条已有行程开始。普通用户在首页直接聊，想出门时再看地点、地图、依据与备选。北京、成都、上海有细化内容，共 382 个可搜目的地，41 城有 233 处随包地点与区域图。其余目的地可在获准联网的本机版查询，结果取决于数据服务。

**从 GitHub 克隆后**，请先按[源码构建说明](#开发与验证)安装依赖并生成网页。仓库不含私有配置、用户数据库、Windows 便携运行环境或编译产物。没有密钥也能使用本地模式。计划放到服务器时，先看[配置、带宽估算和上线前检查](docs/服务器容量.md)。

## 直接使用

- **本机完整版**　解压 Windows x64 便携包，双击「一键启动.cmd」，保持窗口打开。默认地址为 [行遇首页](http://127.0.0.1:4396/)。无须安装开发工具。重复启动会尝试返回同一网站。停服按 Ctrl+C。
- **完全断网**　双击「行遇-离线体验.html」。单文件不依赖后端，能浏览、聊天、调整行程和导出。暂存内容会在刷新后清空，无法注册、分享链接或访问后台。
- **账号与后台**　先注册个人账号。需要时从本机双击「设置管理员.cmd」指定已注册用户，刷新 [平台管理](http://127.0.0.1:4396/admin)。机构以另一账号从 [文旅机构工作台](http://127.0.0.1:4396/staff) 申请。两名用户应分开浏览器配置文件。

默认仅访问本机。右上角可切换本地、联网、演示。固定演示使用样例日期和模拟机构。联网模型、天气、路线等只在配置完整且允许时调用，启动不探测外部服务。没有真实机构的雇佣或合作关系。本机分享链接仅在访问同一服务时有效。详见[使用说明](使用说明.txt)。

## 查看和调整行程

清单上方的时间条按当天的先后顺序展示游览、站间交通和休息。展开可查三项各自用时，往返首末站和跨城部分要另算。说「第二站临时关闭了，有室内备选吗」后先看变化，也可以展开「对比时间分配」。只有采用建议才会更新原行程。

## 人工验收

[复核说明](docs/验收/复核说明.md) · [打开逐项清单](docs/验收/人工测试.html) · [空白 CSV](docs/验收/人工测试.csv) · [地点核验表](docs/验收/地点核验.csv) · [八组匿名盲评](docs/验收/对话盲评.html) · [对话策略的筛选与局限](docs/验收/策略/筛选记录.md)

双击 HTML 即可开始。清单保留 332 个原编号，另有 68 项新检查。桌面、手机结果分开保存，7 条仅适用于旧版的对照不计入进度。测试时只使用合成输入和单独的测试身份。自动检查不会代填人工结论。清单可备份进度至 JSON，管理端的策略评估页可在浏览器内汇总自愿交回的匿名盲评 JSON。

## 开发与验证

开发环境使用 Python 3.13、uv、Node.js 24 和 pnpm。须在项目根目录执行。源代码首次安装需要联网或本机依赖缓存。Windows 可直接用 `run.cmd` 尝试安装缺少的环境和启动。命令行示例如下。

```powershell
uv sync --frozen
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
.\run.cmd start --no-browser
```

`pnpm build` 生成服务端静态网页和「行遇-离线体验.html」。开发时 `node scripts/build.mjs --quick` 只更新静态网页，发布前应执行完整构建。项目中的 `.runtime` 优先于开发用的 `.venv`，如只想使用开发环境可执行 `uv run --frozen python -m app`。

```powershell
uv run --frozen python scripts/check_scope.py
uv run --frozen python scripts/check_data.py
uv run --frozen ruff check app scripts tests launcher.py
uv run --frozen pytest -q
node --test tests/*.test.mjs
node scripts/blind.mjs
uv run --frozen python scripts/checklist.py
node tests/tools.mjs
node tests/browser.mjs
uv run --frozen python scripts/package.py --check
```

浏览器回归使用本机 Chrome 或 Edge，可通过 `CHROME_PATH` 指定。测试创建临时服务，不读开发账号，拦截外部网络。临时输出仅在 `.reports`。FastAPI 和原生 JS 共用已核验资料，自动化用例与[十域规格](docs/specs/README.md)按 P 编号对应。普通浏览器回归不调用付费或真实服务。

## 可选的在线能力

在本机根目录把 `.env.example` 复制成 `.env`，只填写已获授权的服务。不要覆盖现有的私有配置。更新后重启。北邮模型为主要选择，智谱 GLM-4-Flash 可作为备用。高德 Web 服务和 JS API 各有独立配置。Tavily 仅按需检索。日上限是本机的调用次数限制，费用及权益以提供商实际记录为准。

登录账号记录位于 `.local`，游客原文只保留在当前页面。模型可能接收当前问题、上次必要的追问与本轮条件。开启网页地图会在浏览器载入高德 SDK，所需 JS Key 可由浏览器使用。其余密钥与安全码只在服务端使用。机构代问有独立的接收方、问题预览与单次确认。样例机构不外发。保持本机部署，切勿直接开放到公网。

## 打包、资料更新与回退

1. 在 Windows 上通过 uv 安装的独立 64 位 CPython 3.13 创建环境。首次打包前运行 `uv run --frozen python scripts/runtime.py` 准备随包运行的解释器和生产依赖，运行 `uv run --frozen python scripts/package.py` 生成全新 ZIP。可指定新文件名，不覆盖已有包。
2. `uv run --frozen python scripts/rehearse.py "releases/行遇-1.0.0-Windows-x64.zip"` 在独立临时目录验证自己刚生成的包。演练包括启动、账号、备份、更新、重复安装、坏资料、恢复原程序、恢复原数据与重新登录。请只执行自己信任的程序包。
3. `.\run.cmd backup` 创建带版本、运行环境与 SQLite 一致性副本的**本机私有**备份。切换版本前先备份并暂停编辑，保留原程序和单独保管的 `.env`。例如 `.\run.cmd restore ".snapshots\备份时间" "D:\Xingyu-restored"` 恢复至新目录。新版本不含上一个版本的密钥，默认本地运行。
4. `.\run.cmd export "D:\xy-data"` 导出城市、地点和坐标三份 JSON。编辑副本后执行 `.\run.cmd prepare "D:\xy-data" "D:\xy-pack"` 生成带校验清单的新包。`.\run.cmd install "D:\xy-pack" "D:\xy-next"` 在新目录装配新版本并复制原账号数据。只接受与当前底图、照片和交通兼容的资料，禁止重新使用已有地点标识表示其他地点。整批失败不切换，重复版本不增加记录。
5. 只有 `scripts/package.py` 生成的干净 ZIP 可用于同组转移。勿发送已启动过的完整目录、备份、日志或私有配置。发布前核对[素材与许可](provenance/README.md)，并对照[验收登记](docs/specs/验收登记.csv)检查仍待人工确认的内容。旧北京版独立保留，不同步账号、数据和端口。
