# 环境准备 · Setup

本文件只做一件事：把你机器上的环境准备好，让 `npm ci` → `npm run build` → `npm run preview` 能跑起来。
装好之后请转到 **[docs/USAGE.md](USAGE.md)** 看完整使用教程。

> 只需要 Node.js 与 npm。没有数据库、没有后端服务、没有环境变量要配、不需要联网账号。

---

## 一、需要什么

| 软件 | 要求 | 是否必须 | 说明 |
| --- | --- | --- | --- |
| **Node.js** | **≥ 18**（推荐 LTS，实测 22.x） | ✅ 必须 | Vite 5 要求 Node ≥ 18；低于 18 会直接启动失败 |
| **npm** | 随 Node 一起安装（实测 10.x） | ✅ 必须 | 仓库提供 `package-lock.json`，推荐用 `npm ci` |
| **Git** | 任意较新版本 | ✅ 必须 | 拉取代码、提交 PR |
| **Chromium 内核浏览器** | Chrome / Edge / QQ 浏览器等 | ⭕ 采集数据时需要 | 仅用来装浏览器扩展；只浏览站点用任意现代浏览器 |
| **Python 3** | 任意 3.x | ⭕ 可选 | **只有**重新打包 `bili-insight-extension.zip` 时才用到 |
| 本地服务脚本 | `local-service.bat` | ⭕ 可选 | Windows 上双击一键启停静态预览服务；其它系统用 `npm run preview` |

> `package.json` 里已声明 `"engines": { "node": ">=18" }`，npm 会在 Node 版本过低时给出提示。

---

## 二、安装 Node.js

1. 打开 Node.js 官网下载页，选择 **LTS** 版本（当前应是 20.x 或 22.x，任意 ≥ 18 的版本都可以）。
2. 一路默认安装即可（Windows 安装包会同时装好 npm）。
3. **重新打开**一个终端窗口（让 PATH 生效），执行下面的自检。

macOS / Linux 也可以用版本管理器（nvm / fnm / volta）安装；Windows 也可以用 nvm-windows。用版本管理器时记得 `nvm use <版本>` 切到 ≥ 18 的版本。

> 不需要全局安装 vite、typescript、vitest —— 它们都在 `devDependencies` 里，通过 `npx` 或 `npm run` 使用。

---

## 三、验证环境是否就绪

在终端（Windows 用 CMD / PowerShell / Git Bash 均可）执行：

```bash
node -v          # 期望 v22.x（只要是 v18 及以上都行）
npm -v           # 期望 10.x 或更高
git --version    # 期望 git version 2.x
```

再确认 Node 版本满足要求（Node ≥ 18）：

```bash
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]>=18?0:1)" && echo "Node OK"
```

可选（只在要重打包扩展时需要）：

```bash
python --version     # 或 python3 --version；期望 Python 3.x
```

Chromium 浏览器：打开 Chrome / Edge，在地址栏输入 `chrome://extensions`（Edge 可用 `edge://extensions`），能看到扩展管理页且有「开发者模式」开关即可。

### 进到项目目录后自检

```bash
cd bili-insight            # 换成你的实际目录名
ls package.json            # 确认在项目根目录（有 package.json / vite.config.ts）
npm ci                     # 按 package-lock.json 精确安装依赖
npm run typecheck          # TypeScript 类型检查，期望无输出、退出码 0
npm test                   # 期望 84 条用例全部通过（6 个测试文件）
npm run build              # 期望生成 dist/，无报错
```

四条命令都通过 = 环境完全就绪。接着看 [USAGE.md](USAGE.md) 启动站点并采集数据。

---

## 四、安装依赖：`npm ci` 还是 `npm install`？

| 命令 | 什么时候用 | 行为 |
| --- | --- | --- |
| `npm ci` | **推荐**，首次安装 / CI / 想完全复现别人的环境 | 严格按 `package-lock.json` 安装，会先删掉 `node_modules`，不会修改 lock |
| `npm install` | 开发时要新增依赖（`npm install <包名>`） | 可能更新 `package-lock.json`，按 `package.json` 的版本范围解析 |

装完之后 `node_modules/` 目录（已被 `.gitignore` 忽略）出现即成功；目录体积大概几百 MB，属正常。

---

## 五、常见安装问题

### 5.1 安装依赖很慢 / 卡住 / `ETIMEDOUT`、`ECONNRESET`

默认从 npm 官方源拉包，网络不稳时可临时切到镜像源（**只影响本机，不要改仓库里的任何文件**）：

```bash
# 只对这一次命令生效，不写入全局配置
npm ci --registry=https://registry.npmmirror.com
```

如需长期使用镜像：

```bash
npm config set registry https://registry.npmmirror.com
npm config get registry        # 确认已生效
```

装完想切回官方源：`npm config set registry https://registry.npmjs.org`。

### 5.2 `EACCES` / `EPERM` 权限错误

- **Windows**：不要用需要管理员权限的目录（比如 `C:\Program Files`）存放项目；把仓库放在你用户目录下的普通文件夹里。如果在 OneDrive 同步目录里经常报 `EPERM`，建议换一个不同步的位置。
- **macOS / Linux**：不要用 `sudo npm install`。正确做法是把 npm 全局目录改到用户目录，或用版本管理器（nvm / fnm）安装 Node。

### 5.3 Node 版本过低（`Unsupported engine` / 启动报语法错误 / Vite 报 `Node.js version 18+`）

Vite 5 要求 Node ≥ 18。确认 `node -v` 输出版本；低于 v18 时升级 Node 到 LTS，然后**删除 `node_modules` 与 `package-lock.json` 的影响**——只需要删 `node_modules` 后重新 `npm ci`（不要删 `package-lock.json`）。

### 5.4 `npm ci` 报 `package.json and package-lock.json are not in sync`

说明有人改了 `package.json` 的依赖但没更新 lock。处理方式：执行一次 `npm install`（会重新同步 lock），确认无意外后把两个文件一起提交。**不要删掉 `package-lock.json` 了事。**

### 5.5 改了 `package.json`、`node_modules` 里却没有新包

`npm ci` 不会读你的手改，永远按 lock 来。新增依赖请用 `npm install <包名>`。

### 5.6 端口 4173 / 5173 已被占用

- 5173：`npm run dev` 的**默认**端口
- 4173：`npm run preview` 与 `local-service.bat` 的**默认**端口

行为不一样，别混：

| 命令 | 端口被占用时 |
| --- | --- |
| `npm run dev` / `npm run preview` | **不报错**，Vite 自动改用下一个可用端口（终端会打印 `Port 4173 is in use, trying another one...`），**请以终端实际输出的地址为准** |
| `local-service.bat start` | 带 `--strictPort`，**直接报错退出**，不会静默换端口 |

想要「被占用即报错、端口固定」，就用 `local-service.bat start`。

处理方式：

```bash
# Windows：看谁占了端口
netstat -ano | findstr :4173
# 停掉本项目启动的服务
local-service.bat stop
```

更多见 [USAGE.md](USAGE.md) 的「六、常见问题」。

### 5.7 `local-service.bat` 双击没反应 / 闪退

1. 用 CMD 在里面手动执行 `local-service.bat status` 看看报错。
2. 查看日志 `.runtime/local-service.log`。
3. 确认 `node -v` 可用（脚本依赖 Node，且只用 Node 内置模块，不需要额外依赖）。
4. 该脚本是 Windows 批处理，macOS / Linux 请直接用 `npm run preview`。详见 [LOCAL_SERVICE.md](../LOCAL_SERVICE.md)。

### 5.8 浏览器扩展加载失败（`Manifest file is missing or unreadable`）

- 你选的目录不对：必须选**包含 `manifest.json` 的那个文件夹**，即 `browser-extension/`（或从 `bili-insight-extension.zip` 解压出来的 `browser-extension/` 文件夹）。
- 不要直接选 zip 文件，zip 要先解压。
- 浏览器不是 Chromium 内核（Firefox / Safari）不支持本项目扩展。

---

## 六、下一步

- 想把站点跑起来并导入自己的数据 → **[docs/USAGE.md](USAGE.md)**
- 想把它发布到 GitHub → **[docs/PUBLISHING.md](PUBLISHING.md)**
- 想改代码 / 提 PR → **[CONTRIBUTING.md](../CONTRIBUTING.md)**
- 本地服务脚本的细节 → **[LOCAL_SERVICE.md](../LOCAL_SERVICE.md)**
- 扩展的安装与排错 → **[browser-extension/README.md](../browser-extension/README.md)**
