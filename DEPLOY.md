# 免费部署：Neon 数据库 + Render API（可选 GitHub Pages 网页）

我无法代替你登录各平台账号，下面按顺序做即可完成部署。

## 更简单（推荐）：Neon + Render，不用 GitHub Pages

**Neon 不能托管网页**，它只有数据库。若不想折腾「GitHub Pages 再填 API 地址」，可以：

1. 按下面 **§1 Neon**、**§2 Render** 做完（Root Directory 仍为 **`server`**；Render 会克隆**整个仓库**，上一级目录里的 `*.html` 仍在磁盘上）。
2. **不要**配置 GitHub Pages；`relilearn_c_teaching_system.html` 里 **`API_BASE_CONFIG` 保持 `''`**。
3. 浏览器直接打开：  
   `https://<你的服务名>.onrender.com/relilearn_c_teaching_system.html`  

网页与 `/api/*` 同域，无需 CORS 或单独填 API 根地址。GitHub 只当代码仓库即可。

---

## 1. Neon（PostgreSQL）

1. 打开 [https://neon.tech](https://neon.tech) 注册并新建 Project。
2. 复制 **Connection string**（含 `postgresql://…`，保留 `?sslmode=require` 若存在）。
3. 在**本机**（或 Render 的 Shell，见下文）进入 `server` 目录，创建 `.env`：
   - `DATABASE_URL=` 粘贴 Neon 连接串  
   - `JWT_SECRET=` 随机长字符串（至少 32 字符）
4. 执行建表（Neon 不能 `CREATE DATABASE`，用此命令即可）：
   ```bash
   cd server
   npm install
   npm run db:schema
   ```
5. 若成功，Neon 控制台里应能看到 `users`、`questions` 等表。

## 2. Render（托管 Node API）

1. 打开 [https://render.com](https://render.com) 用 GitHub 登录。
2. **New → Blueprint**，连接包含本仓库的 GitHub repo，选择含有 `render.yaml` 的分支并 Apply；或 **New → Web Service**，手动设置：
   - **Root Directory**：`server`
   - **Build Command**：`npm install`
   - **Start Command**：`npm start`
3. 在 **Environment** 添加变量（与 Neon 一致）：
   - `DATABASE_URL` = Neon 连接串  
   - `JWT_SECRET` = 与本地相同（否则已签发 Token 会失效）
4. 部署完成后记下公网 URL，例如 `https://relilearn-api.onrender.com`。
5. 免费实例会休眠，首次访问可能多等几十秒。

**可选**：在 Render Shell（实例 → Shell）里执行 `npm run db:schema`（需已配置 `DATABASE_URL`），效果与本地执行相同。

## 3. GitHub Pages（网页，可选）

若已采用上面的「更简单」方案，可**跳过本节**。

1. 仓库 **Settings → Pages**：**Source** 选 **GitHub Actions**（不要选 Deploy from branch，否则会上传整仓）。
2. 把 `relilearn_c_teaching_system.html` 里的 **`API_BASE_CONFIG`** 改成 Render 的地址，例如：
   ```js
   const API_BASE_CONFIG = 'https://relilearn-api.onrender.com';
   ```
   不要末尾斜杠 `/`。
3. 推送到 `main` 或 `master`，Actions 跑完后，在 **Settings → Pages** 查看站点 URL（一般为 `https://<用户>.github.io/<仓库名>/`）。
4. 打开 `…/relilearn_c_teaching_system.html` 测试注册与题库。

## 4. 备选：Railway 托管 API

1. [https://railway.app](https://railway.app) → New Project → Deploy from GitHub。
2. 选中仓库后，在 Service **Settings** 里设 **Root Directory** 为 `server`。
3. **Variables** 添加 `DATABASE_URL`、`JWT_SECRET`（Render 上可删掉以免重复扣费，二选一即可）。

## 安全提示

- 切勿把 `.env` 或含密码的连接串提交到 Git。
- `JWT_SECRET` 在生产环境务必足够长且随机。
