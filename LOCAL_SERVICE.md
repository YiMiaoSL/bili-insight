# 本地服务启停说明

本工具用于在本地启动/停止面板预览服务，方便在「数据导入」页测试浏览器扩展导出的 JSON 数据。仅使用 Node.js 内置模块，不新增任何依赖。

## 双击启动（最简单）

双击项目根目录下的 `local-service.bat`，默认执行 `start`。启动成功后窗口会显示：

- 面板地址：`http://127.0.0.1:4173/`
- 数据导入页：`http://127.0.0.1:4173/#/import`

浏览器打开数据导入页即可粘贴/上传扩展导出的 JSON 进行测试。按任意键可关闭提示窗口，服务会在后台继续运行。

## 命令行操作

在项目根目录打开 CMD 或 PowerShell：

```bat
local-service.bat start      :: 启动服务（后台运行）
local-service.bat stop       :: 停止服务
local-service.bat restart    :: 重启服务
local-service.bat status     :: 查看运行状态、PID 与端口探测结果
local-service.bat -h         :: 查看帮助
```

> Node 脚本也可直接调用：`node scripts/local-service.mjs [start|stop|restart|status|-h]`

## 运行时文件

| 文件 | 说明 |
| --- | --- |
| `.runtime/local-service.pid` | 记录本工具启动的服务进程 PID（JSON 格式） |
| `.runtime/local-service.log` | 服务进程 stdout / stderr 日志，排查启动失败时查看 |

这两个文件已加入 `.gitignore`，不会提交到版本库。

## 安全与自愈行为

- **严格端口**：服务以 `--strictPort` 启动；若 `127.0.0.1:4173` 被其他程序占用，工具会明确报错并给出排查命令，不会静默换端口，也不会误杀未知进程。
- **精确停止**：`stop` 只终止 PID 文件中记录的进程及其子进程树（Windows 使用 `taskkill /PID <pid> /T /F`），绝不按端口或模糊进程名批量杀 `node` 进程。
- **自动自愈**：`stop` / `start` 遇到 PID 文件损坏或记录的进程已退出时，会提示并清理失效记录（`status` 为只读诊断，只提示不清理文件）；重复执行 `start` 不会启动多个实例。
- **启动确认**：`start` 启动后会通过 HTTP 探测确认服务可用，再输出访问地址；若超时失败会自动清理刚启动的进程和 PID 文件。

## 常见问题

1. **提示端口被占用**：按提示执行 `netstat -ano | findstr :4173` 找到占用进程，确认不是本工具启动的服务后手动关闭，再执行 `local-service.bat start`。
2. **服务起不来**：查看 `.runtime/local-service.log`，通常是 `dist/` 未构建或 `npm` 不可用。可先执行 `npm run build` 生成 `dist/`。
3. **中文显示乱码**：批处理入口已执行 `chcp 65001` 切换到 UTF-8 代码页；若在旧版终端仍有乱码，建议使用 Windows Terminal 或 PowerShell。
