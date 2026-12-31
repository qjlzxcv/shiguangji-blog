# LIN · 个人博客

基于 Astro + Decap CMS 的图文个人博客，顶部背景横幅与导航 + 左侧个人信息栏 + 右侧内容区布局，支持网页后台写作、拖拽传图、自动目录、全文搜索、深浅色主题，以及文章底部无需登录的匿名评论区。

## 本地运行

```bash
npm install
npm run dev -- --background   # 推荐：Astro 守护进程常驻，http://localhost:4321/
npm run cms:local             # 内容服务（本地写作后台，仅监听 127.0.0.1:8081）
```

> 若使用普通 `npm run dev` 且终端被回收导致端口无响应，先执行 `npx astro dev stop` 清理残留守护进程，再重新启动；可用 `npx astro dev status` 查看状态、`npx astro dev logs` 查看日志。

## 写作后台与访问控制

规范入口：**http://localhost:4321/admin/**

- 后台入口有作者通行码门禁，默认通行码 `winter2026`；在同一浏览器验证一次后会记住解锁状态
- 修改通行码：设置环境变量 `PUBLIC_ADMIN_PASSCODE=你的通行码` 后重启 `npm run dev`（线上则在构建环境配置并重新部署）
- 解锁后默认进入「文章管理」面板：
  - 列出全部文章，可勾选多篇后点「删除所选」批量删除（带二次确认）
  - 在文章上点右键可快速「修改文章 / 查看文章 / 删除文章」，每行也有对应的「查看 / 修改 / 删除」按钮
  - 点「写新文章」或「修改」会进入 Decap CMS 编辑器；编辑器右下角常驻「文章管理」「返回主页」两个快捷按钮，可随时回到面板或网站首页
  - 首页左侧「写文章」按钮仍直达 `/admin/#/collections/posts/new`
- 文章保存在 `src/content/posts/`，每篇一个 `.md` 文件
- 删除的实现：本地 `npm run dev` 由 `scripts/dev-admin.mjs`（仅开发环境生效的中间件接口 `/api/admin/posts/`）直接读写 `src/content/posts/`；线上为纯静态托管，管理面板会调用 GitHub API（仓库 `qjlzxcv/shiguangji-blog`、分支 `main`），首次需先点「写新文章 / 修改」完成一次 GitHub 授权，之后回到 `/admin/` 即可多选或右键删除
- 门禁只防止他人随意打开后台；真正的写入权限由本地 `decap-server` 仅监听 `127.0.0.1`，以及线上 GitHub OAuth 仅允许仓库 `qjlzxcv/shiguangji-blog` 的协作者登录来保证

## 路由一览

| 路径 | 说明 |
|---|---|
| `/` | 首页（最新 / 精选 / 逛逛） |
| `/articles/`、`/articles/N/` | 全部文章与分页 |
| `/archives/` | 时间归档 |
| `/about/` | 关于我 |
| `/search/`（支持 `?q=`） | 站内搜索 |
| `/posts/<slug>/` | 文章详情（底部为评论区） |
| `/categories/<分类>/`、`/tags/<标签>/` | 分类与标签筛选 |
| `/api/comments` | 评论区接口（Pages Function：`GET ?post=<slug>` 读取、`POST` 发表；仅本地 `npm run dev` 由脚本模拟） |
| `/admin/`、`/admin/index.html` | 写作后台（文章管理面板 + Decap CMS 编辑器，均需通行码） |

## 匿名评论区

文章页底部的评论区对访客**完全开放，无需注册或登录**：填写昵称（可留空，默认显示「匿名访客」）和留言即可发表，留言实时保存并公开展示。

- 前端组件：`src/components/CommentSection.astro`（样式在 `src/styles/global.css` 的「评论区」段落）
- 线上接口：`functions/api/comments.js`（Cloudflare Pages Function），数据存 Cloudflare D1
- 校验、限流与蜜罐逻辑：`functions/_lib/comments-core.mjs`
- 本地开发模拟：`scripts/dev-comments.mjs`（仅 `astro dev` 生效），留言写入 `.data/dev-comments.json`（已加入 `.gitignore`，可随时删除重置）

当前规则：昵称最多 20 字、留言最多 800 字；同一 IP 10 分钟内最多发 5 条；隐藏蜜罐字段拦截简单机器人；留言按纯文本渲染（不解析 HTML，避免 XSS）；只保存 IP 的不可逆摘要用于限流，不保存原始 IP；文章标识（slug）支持中文与常见字符，例如后台新建文章生成的 `202612-测试-1`。

### 首次启用（Cloudflare 线上必做一次）

文中接口依赖一个 D1 数据库；未配置时评论区会显示「评论服务尚未启用」，其余页面不受影响。

1. 打开 Cloudflare 控制台 → **Storage & Databases → D1 SQL database → Create**，名称例如 `blog-comments`
2. 打开你的 Pages 项目 → **Settings → Bindings → Add → D1 database**
   - Variable name 填 `COMMENTS_DB`（必须完全一致）
   - D1 database 选择刚创建的库
   - 保存后建议 Production 与 Preview 环境都添加
3. 重新部署一次（Deployments 里 Retry deployment，或推送一次提交触发构建）

数据表会在第一次请求时自动创建，无需手动建表。本地验证构建产物可用 `npm run build` 后执行 `npx wrangler pages dev dist --d1 COMMENTS_DB`。

### 管理 / 删除留言

进入 Cloudflare 控制台 → **D1 → `blog-comments` → Console** 执行 SQL：

```sql
-- 查看最新留言
SELECT id, post_slug, nickname, content, created_at FROM comments ORDER BY id DESC LIMIT 50;
-- 删除某一条
DELETE FROM comments WHERE id = 12;
-- 删除某篇文章的全部留言
DELETE FROM comments WHERE post_slug = 'welcome-to-my-blog';
```

想调整字数上限、限流阈值或提示文案，改 `functions/_lib/comments-core.mjs` 顶部的常量即可；改前端文案或样式则在 `CommentSection.astro` 与 `global.css`。

## 构建

```bash
npm run build        # 输出 dist/
```

`prebuild` 会自动从 `node_modules/decap-cms/dist` 同步后台静态资源到 `public/admin/vendor/`；在 CI / Cloudflare Pages 环境下会自动切换 `public/admin/config.yml` 为线上 GitHub 后台配置。

## 线上部署

Cloudflare Pages 连接本仓库，构建命令 `npm run build`，输出目录 `dist`（`functions/` 目录会作为 Pages Functions 一并部署，需按上文绑定 `COMMENTS_DB`）。部署完成后访问 `https://<你的站点>/admin/`，输入通行码后用 GitHub 账号授权登录即可在线写作发布。
