# 参与贡献 · Contributing

感谢你愿意改进 Bili Insight！无论是修 typo、补文档、报 bug 还是提新功能，都欢迎。

- [一、行为准则](#一行为准则)
- [二、开发环境搭建](#二开发环境搭建)
- [三、代码规范](#三代码规范)
- [四、提交与 PR 流程](#四提交与-pr-流程)
- [五、测试要求](#五测试要求)
- [六、关于依赖与扩展包](#六关于依赖与扩展包)
- [七、Issue 反馈要点](#七issue-反馈要点)

---

## 一、行为准则

- 尊重他人，对事不对人；技术讨论可以尖锐，但不要人身攻击。
- 不要把他人的个人数据（导出的 JSON、Cookie、`SESSDATA`、截图里的个人信息）贴到 issue / PR / 讨论区。
- 不接受任何以绕过 B 站风控、批量抓取他人数据、破解付费内容为目的的贡献。

---

## 二、开发环境搭建

完整的环境准备（Node 版本要求、自检命令、常见安装问题）见 [docs/SETUP.md](docs/SETUP.md)。最快路径：

```bash
git clone https://github.com/<your-username>/bili-insight.git   # 请替换 <your-username> 为实际用户名
cd bili-insight
npm ci            # 按 package-lock.json 精确安装
npm run dev       # 开发服务器 http://127.0.0.1:5173/
```

要求：

| 项 | 要求 |
| --- | --- |
| Node.js | **≥ 18**（推荐 LTS；本项目实测 Node 22.x） |
| npm | 随 Node 安装即可（实测 npm 10.x） |
| Git | 任意较新版本 |
| 浏览器 | 仅开发站点时任意现代浏览器；改扩展时需 Chromium 内核（Chrome / Edge / QQ 浏览器） |
| Python 3 | **可选**，只在需要重新打包 `bili-insight-extension.zip` 时用到 |

`npm ci` 会清空并重建 `node_modules`，不要把它当成日常安装命令；日常只装新增依赖时用 `npm install <pkg>`。

---

## 三、代码规范

### 3.1 TypeScript

- `tsconfig.json` 已开启 `strict`、`noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`。**不要为了过编译而关掉这些开关**，也不要大面积使用 `any`；确实无法收敛时用 `unknown` + 收窄，并写清原因。
- `tsc --noEmit` 必须零报错：`npm run typecheck`。
- 路径别名用 `@/`（指向 `src/`），不要出现多级相对路径 `../../..`。
- 类型集中定义在 `src/types/index.ts`。**改动 `Dataset` / `RawImportData` / `Video` 等公共类型，必须同步更新 `docs/REFACTOR-v2.md` 的说明并在 CHANGELOG 里写明**。

### 3.2 目录与文件约定

| 位置 | 放什么 | 不放什么 |
| --- | --- | --- |
| `src/pages/` | 路由级页面，一个路由一个文件 | 通用 UI 组件 |
| `src/components/` | 可复用组件（Layout、卡片、图表、筛选面板） | 页面级业务编排 |
| `src/lib/` | 纯函数逻辑：解析、校验、统计、筛选、存储、采集脚本生成 | React 组件、JSX |
| `src/lib/__tests__/` | 与 `src/lib/*.ts` 同名的 `*.test.ts` | 组件测试 |
| `src/store/` | 全局上下文（`DataContext`） | 具体页面状态 |
| `src/types/` | 全部类型定义 | 运行时代码 |
| `browser-extension/` | 扩展源码（原生 JS，MV3） | 构建产物、依赖目录 |

`src/lib/` 里的函数**尽量写成纯函数**（输入 → 输出，不读全局状态），这样才好测、也好复用。统计口径集中在 `src/lib/analytics.ts`，不要散落到各个页面里各算一遍。

### 3.3 命名与注释

- 组件用 `PascalCase.tsx`，工具模块用 `camelCase.ts`，类型用 `PascalCase`。
- 函数 / 变量用英文小驼峰，**注释与用户可见文案用简体中文**（项目一致的语言约定）。
- 每个模块、每个导出函数写一段简短的中文 JSDoc 说明「做什么、参数含义、边界行为」；复杂分支里补行内注释解释**为什么**这么写，而不是复述代码在做什么。
- 用户可见的提示文案要具体：不要写「操作失败」，写「导入失败：缺少 `videos` 字段，请重新采集」。
- **不留占位**：不写 `TODO`、`...`、空实现的 `catch`。所有分支要么处理，要么显式注释为什么不处理。

### 3.4 代码风格

- 参照 Google TypeScript Style Guide：2 空格缩进、单引号、语句末尾分号、文件末尾留一个空行。
- 优先 `const`，避免 `let`；避免嵌套三元；提前 `return` 降低缩进层级。
- 一次性导出写在 `lib/`，不要写副作用型的模块顶层代码（除了必要的常量）。
- 不要引入未使用的 import（`noUnusedLocals` 会直接报错）。
- 存量文件已经有一套风格，改动时**跟着该文件的既有风格走**，不要顺手格式化整个文件。

---

## 四、提交与 PR 流程

1. **先开 issue 再动手**（大改动）：新功能、数据结构变更、依赖升级，建议先开 issue 对齐思路，避免白写。
2. **切分支**：`git switch -c feat/short-desc` 或 `fix/short-desc`。
3. **小步提交**：一个提交只做一件事，提交信息尽量独立可读。
4. **提交信息**：建议用 `type: 中文/英文摘要` 的 Conventional Commits 风格，例如：

   ```text
   feat: 新增按分区筛选的下钻入口
   fix: 修复收藏夹合并时 folder_id 缺失导致重复
   docs: 补充扩展重新打包步骤
   chore: 更新 MIT 许可证
   ```

   常用 type：`feat` / `fix` / `docs` / `style` / `refactor` / `test` / `chore`。
5. **推送前自查**：跑完 `npm run typecheck && npm test && npm run build` 三条命令并确认全部通过。
6. **提 PR**，描述里写清：
   - 改了什么、为什么改（关联 issue 编号）
   - 是否影响数据模型 / storage key / 导入格式（**影响就要写清兼容策略**）
   - 手动验证步骤（点了哪些页面、导入了什么文件）
   - 截图（涉及 UI 时）
7. **Review**：一个 PR 至少一位维护者认可即可合并；评审意见请先回帖再说，不要在评论区吵架。
8. 合并后请顺手更新 [CHANGELOG.md](CHANGELOG.md)。

---

## 五、测试要求

本项目用 **Vitest** 跑单元测试，测试文件位于 `src/lib/__tests__/`，共 6 个文件 / 84 条用例（analytics 31 / collector 12 / import 13 / filter 13 / storage 7 / demoData 8）。

**提交前必须通过三件套**：

```bash
npm run typecheck && npm test && npm run build
```

要求：

- **改 `src/lib/` 必带测试**：新增或修改纯函数逻辑，必须在对应的 `*.test.ts` 里补用例。
- **修 bug 优先先写一个能复现的失败用例**，再改代码让它变绿。
- 测试要断言**行为**而不是实现细节；不要为了通过而删断言或改测试期望（除非确认是测试写错了）。
- 测试里不要依赖真实网络请求，也不要依赖真实时间——涉及时间的逻辑要能注入或使用固定时间戳。
- `npm test` 使用 `vitest run --no-file-parallelism`（顺序执行），不要在提交前改成 watch 模式。
- 不要提交 `test.only` / `skip`。

---

## 六、关于依赖与扩展包

### 6.1 新增依赖

- **能不新增就不新增**。纯前端的分析需求，先看现有依赖（Recharts / dayjs / PapaParse / MUI）能否覆盖。
- 新增运行时依赖前，先在 issue 里说清必要性、体积与维护状态；只接受有明确许可证（MIT / Apache-2.0 / BSD 等）且仍在维护的包。
- 安装请用 `npm install <pkg>`（会自动更新 `package.json` 与 `package-lock.json`），**两个文件要一起提交**。
- 只用于开发和测试的包放 `devDependencies`。
- 新依赖装好后跑一遍 `npm run build` 确认构建体积没炸（`chunkSizeWarningLimit` 目前设为 1500）。

### 6.2 修改扩展（重要！）

`bili-insight-extension.zip` 是 `browser-extension/` 目录的打包产物，页面上的「下载扩展包」按钮直接下载它（`vite.config.ts` 的 `copy-extension-zip` 插件在 **build 时**把它复制到 `dist/`）。

**因此：只要改了 `browser-extension/` 里的任何文件，就必须重新打包根目录的 zip，再执行 `npm run build`，否则站内下载到的还是旧扩展。**

```bash
# 在仓库根目录执行（Python 3 可选依赖）
python -c "import zipfile,pathlib;src=pathlib.Path('browser-extension');z=zipfile.ZipFile('bili-insight-extension.zip','w',zipfile.ZIP_DEFLATED);[z.write(p,p.as_posix()) for p in sorted(src.rglob('*')) if p.is_file()];z.close();print('packed browser-extension/ -> bili-insight-extension.zip')"
npm run build
```

约定：

- 归档内**保留 `browser-extension/` 路径前缀**，用户解压后得到一个可直接「加载已解压的扩展程序」的文件夹。此前的分发包就是这样组织的，请保持一致。
- 不改 `manifest.json` 的 `version` 就不改；改了就同步改 `src/pages/ImportPage.tsx` 里「下载扩展包（vX.Y.Z）」的文案与 [CHANGELOG.md](CHANGELOG.md)。
- zip 只从 `browser-extension/` 单一来源生成，不要手改根目录的 zip，也不要提交第二份副本。
- 只改扩展、不重新打包就直接 build，页面下载按钮会 404；`copy-extension-zip` 插件用 `existsSync` 判断，**不会报错**，很容易漏。
- **根目录的 `bili-insight-extension.zip` 必须提交到仓库**（clone 后构建产物才能提供下载）。

### 6.3 不要碰的东西

- 不要修改 `localStorage` 的 key（`bili_insight_dataset_v2`）或破坏已有导入格式的兼容性。确实必须改时，要写迁移逻辑，并在 PR 与 CHANGELOG 里明确说明。
- 不要引入后端、埋点、第三方上报。
- 不要提交 `node_modules/`、`dist/`、`.runtime/`、`.workbuddy/`、`.env*`。
- 不要在代码或文档里写入本机绝对路径、个人用户名、Cookie / `SESSDATA`。仓库统一使用 `<your-username>` 之类占位符。

---

## 七、Issue 反馈要点

提 bug 时请尽量带上以下信息，能省掉好几轮来回：

1. **环境**：操作系统、浏览器与版本、`node -v` 与 `npm -v`、扩展版本（`chrome://extensions` 上能看到，当前应为 **v1.0.3**）。
2. **复现步骤**：从哪一步开始，点了什么，输入了什么文件（**请脱敏，不要上传原始导出 JSON**）。
3. **期望结果 vs 实际结果**，最好配截图。
4. **控制台报错**：F12 → Console 的报错文本。
5. **如果是本地服务的问题**：附上 `.runtime/local-service.log` 的内容（先去掉任何个人信息）。
6. **导入类问题**：说明文件来源（控制台脚本 / 浏览器扩展 / 手写 CSV）、大致的视频与记录条数、导入预览里显示的「新增 / 更新 / 跳过」。

提功能建议时，请描述**你想解决的问题**，而不只是想要某个按钮——这样更容易找到更合适的做法。

---

再次感谢你的贡献！项目以 [MIT License](LICENSE) 开源，贡献即表示你同意以同一许可证发布你的改动。
