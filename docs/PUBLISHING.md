# 发布到 GitHub · Publishing

仓库已开源发布到 **<https://github.com/YiMiaoSL/bili-insight>**（Public，MIT）。
本文件保留为**后续维护与再次发布**的操作参考：仓库设置、Pages 部署、发 Release 等；首次推送的完整流程也一并留档。

> 约定：文中的 `<your-username>` 是**占位符，请替换成你的实际 GitHub 用户名**（例如 `https://github.com/alice/bili-insight` → 用户名是 `alice`）。
> 同理 `package.json` 里的 `repository` / `bugs` / `homepage`、`README.md`、`CHANGELOG.md` 里的仓库地址都是占位形式，推到自己的账号前请一并替换。

---

## 一、先看看本地仓库里有什么

```bash
git status          # 期望 working tree clean（或仅剩被忽略文件）
git log --oneline   # 应有首次提交
git ls-files        # 看看已跟踪的文件清单
git ls-files | wc -l   # 文件数量
```

**必须包含**（抽查清单）：

- [ ] `README.md`、`LICENSE`、`CONTRIBUTING.md`、`CHANGELOG.md`
- [ ] `docs/SETUP.md`、`docs/USAGE.md`、`docs/PUBLISHING.md`、`docs/REFACTOR-v2.md`
- [ ] `docs/PRD.md`、`docs/ARCHITECTURE.md`、两份 `.mermaid`（v1 历史存档，保留）
- [ ] `src/`（全部源码与测试）、`index.html`
- [ ] `package.json`、`package-lock.json`、`vite.config.ts`、`tsconfig.json`、`tailwind.config.js`、`postcss.config.js`
- [ ] `browser-extension/`（含 `manifest.json`、`README.md`、`icons/`）
- [ ] **`bili-insight-extension.zip`**（必须提交，否则 clone 后构建产物里没有可下载的扩展包）
- [ ] `local-service.bat`、`scripts/local-service.mjs`、`LOCAL_SERVICE.md`

**必须不包含**：

- [ ] `node_modules/`、`dist/`、`.runtime/`、`.workbuddy/`
- [ ] `.env`、`.env.*`（以及任何真实 Cookie / `SESSDATA` 文件）
- [ ] 任何个人导出的 B 站数据 JSON（含个人观看偏好）
- [ ] 任何本机绝对路径、个人用户名（`README` 等文档统一使用 `<your-username>` 占位符）

> 说明：`.workbuddy/` 是本地工具数据目录，**既不要提交，也不要删除**，`.gitignore` 已忽略它。

---

## 二、把首次提交推到 GitHub

### 2.1 在 GitHub 上创建空仓库

1. 登录 GitHub → 右上角 `+` → **New repository**。
2. Repository name：`bili-insight`（或你喜欢的名字，之后把命令里的仓库名一起换掉）。
3. **不要勾选** `Add a README file`、**不要选** `.gitignore` 模板、**不要选** `license` 模板——本地已经有这些文件了，勾了会与首次提交冲突（push 会被拒并要求先 pull）。
4. 可见性按你的意愿选 Public（开源）或 Private。
5. 点 **Create repository**，停在创建成功后的页面（不要点它给的 "…or push an existing repository" 里的复制代码，用下面的命令即可）。

### 2.2 关联远端并推送

在本地项目根目录执行（**把 `<your-username>` 换成你的用户名**）：

```bash
git remote add origin https://github.com/<your-username>/bili-insight.git
git branch -M main
git push -u origin main
```

- `git remote add origin ...`：添加远端（只做一次）。
- `git branch -M main`：把当前分支重命名为 `main`（如果已经是 `main` 也没问题）。
- `git push -u origin main`：首次推送并设置上游分支，之后直接 `git push` 即可。

如果提示需要认证：

- **HTTPS**：GitHub 已不支持账号密码，请用 **Personal Access Token** 当作密码，或使用 Git Credential Manager。
- **SSH**（已配好 SSH key 的话更省事）：把远端地址换成 `git@github.com:<your-username>/bili-insight.git`。

如果 push 被拒（`rejected / fetch first`）：说明远端不是空仓库（很可能你在创建时勾了 README 或 license）。最省事的做法是删掉 GitHub 上那个空仓库重新建一个空的；不建议直接 `push --force`。

### 2.3 推送前/后的本地自查

```bash
git status                    # 干净
git remote -v                 # origin 指向你的仓库
git log --oneline -1          # 首次提交
```

---

## 三、替换仓库地址占位符

推到自己的账号后，建议把占位符换成真实地址：

| 位置 | 占位内容 |
| --- | --- |
| `package.json` | `repository.url`、`bugs.url`、`homepage` 里的 `<your-username>` |
| `README.md` | 文档里出现的 `<your-username>` |
| `CHANGELOG.md` | 末尾的比较链接里的 `<your-username>` |
| `CONTRIBUTING.md` | `git clone` 命令里的 `<your-username>` |
| `docs/PUBLISHING.md` | 本文件里的 `<your-username>` |

替换后按规范提交一次，例如：

```bash
git switch -c chore/replace-placeholders
# 编辑上述文件
git add -A && git commit -m "chore: 替换仓库地址占位符为实际仓库"
git switch main && git merge chore/replace-placeholders
git push
```

> 注意：改 `package.json` 的元数据（`repository` / `bugs` / `homepage` / `description` / `license` 等）**不会**影响 `package-lock.json` 的依赖解析，不需要重新生成 lock；但请不要改 `name`、`version`、依赖项区间或脚本，否则 lock 与 manifest 会不一致，`npm ci` 会报 out of sync。

---

## 四、推荐的仓库设置

进 GitHub 仓库 → **Settings** / 主页右侧 **About**：

1. **About** → 右侧齿轮 → 填 **Description**：`哔哩哔哩观看历史与收藏的本地化数据分析看板（纯前端，MIT）`
2. **Topics**：`bilibili`、`analytics`、`react`、`typescript`、`vite`、`dashboard`、`privacy`、`browser-extension`、`local-first`
3. 确认勾选 **Issues**（在 Settings → Features 里），关掉 Wiki / Discussions（除非你要用）。
4. **LICENSE** 会被自动识别为 MIT（因为根目录有 `LICENSE`）。
5. 可选：Settings → Branches → 给 `main` 加一条保护规则（PR + 至少 1 个 approve），团队协作时有用。

### 4.1 可选：GitHub Pages 部署静态站

本项目是纯前端静态站（`npm run build` 产出 `dist/`），可以白嫖 Pages。两条路：

**A. 手动（最简单）**

```bash
npm run build
# 把 dist/ 的内容推到 gh-pages 分支（或另建仓库放 dist/ 内容）
git checkout --orphan gh-pages
# ... 清掉无关文件、放入 dist 内容后提交
git push -u origin gh-pages
```

然后在 Settings → Pages 里把 Source 设为 `gh-pages` 分支根目录。

**B. GitHub Actions（更省事，推荐）**

在仓库里加一个工作流 `.github/workflows/deploy.yml`：`npm ci` → `npm run build` → 用 Pages 的官方 action 上传 `dist/` 并部署。Settings → Pages → Source 选 **GitHub Actions** 即可。

> **部署前注意**：项目用 `HashRouter`（路由都在 `#` 后面），所以 Pages 上不需要额外的 SPA 重写规则；但 `vite.config.ts` 里没有设置 `base`，如果部署到**子路径**（`https://<your-username>.github.io/<repo>/`）需要把 `base` 设为 `/<repo>/`。部署到自定义域名根路径则不用改。

### 4.2 可选：发 Release 并附上扩展包

1. 仓库 → **Releases** → **Draft a new release**。
2. Tag：`v1.0.0`（与 `package.json` 的 `version` 对齐；之后发扩展版本可以用 `ext-v1.0.4` 这类 tag），Title 写清楚；说明可以直接贴 [CHANGELOG.md](../CHANGELOG.md) 对应段落。
3. **把根目录的 `bili-insight-extension.zip` 拖到附件区** —— 这样用户不 clone 仓库也能直接拿扩展包。
4. 发布。

> 建议此后每次改扩展就顺手发一个 Release，并在 tag 上标明扩展版本（例如 `ext-v1.0.3`）。

---

## 五、提交前自查清单（之后再提交也用得上）

每次 `git commit` 前跑一遍：

```bash
git status --short
git diff --cached --stat
```

逐项确认：

- [ ] **没有密钥 / 凭据**：没有 Cookie、`SESSDATA`、token、私钥、`.env` 内容。
- [ ] **没有个人数据**：没有导出的 B 站 JSON、没有含真实观看偏好的文件、截图里没有个人信息。
- [ ] **没有本机路径 / 用户名**：搜索一下 `git diff --cached` 和新增文件里有没有本机盘符开头的绝对路径（形如「盘符 + 冒号 + 斜杠」的写法）、带个人用户名的用户目录路径、个人用户名（账号名、邮箱、真实姓名）、中文工作区目录名。文档里一律写相对路径或 `<your-username>` 占位符。
- [ ] **没有大文件 / 构建产物**：`dist/`、`node_modules/`、`.runtime/`、`.workbuddy/` 不应出现（`git ls-files | grep -E "dist/|node_modules/|\.runtime/|\.workbuddy/"` 应该没有输出）。注意 `bili-insight-extension.zip` 是要提交的，它只有二十多 KB，不是大文件。
- [ ] **改了 `browser-extension/` 就重打包了 `bili-insight-extension.zip`** 并重新 `npm run build`。
- [ ] **三件套通过**：`npm run typecheck && npm test && npm run build`。
- [ ] 提交信息符合 `type: 摘要` 风格，说明清为什么改。

---

## 六、常见发布问题

**`git push` 提示 `failed to push some refs` / `fetch first`**
远端非空（创建仓库时勾了 README/LICENSE）。删掉远端空仓库重建一个全空的，或改用 `git pull --rebase origin main` 再 push（会产生一个有合并的难看的首个提交，不推荐）。

**`git commit` 提示要配置身份（`Author identity unknown`）**
只配本仓库即可（不要改全局）：

```bash
git config user.name "你的名字"
git config user.email "你的 GitHub noreply 邮箱"
```

或者每条命令临时指定：`git -c user.name="..." -c user.email="..." commit -m "..."`。

**文件夹里的中文名 / 路径在别的系统上显示异常**
仓库里所有源码、文档、脚本文件名都用 ASCII，路径不会被编码问题影响；如果 `git status` 里出现乱码文件名，是 Git 的 `core.quotepath` 显示问题，可用 `git status` 的默认输出或 `git -c core.quotepath=false status` 查看。

**想撤销未推送的首次提交**
`git reset --soft HEAD~1`（保留改动在暂存区）然后重新提交；**已推送的提交不要 amend / reset 强推**，改用新提交修正。

**LICENSE 版权人要不要改成我自己**
不用。当前是通用写法 `Copyright (c) 2026 Bili Insight contributors`，代表项目贡献者集体所有；你想加个人也可以，但**不要写邮箱或他人信息**。

---

发布完之后，回到 [README.md](../README.md) 把仓库地址换成真实链接就完事了 🎉
