# 拾光记 · 个人博客

基于 Astro + Decap CMS 的图文个人博客，支持网页后台写作、拖拽传图、自动目录、全文搜索、深浅色主题与 RSS。

## 本地运行

```bash
npm install
npm run dev          # 网站 http://localhost:4321
npm run cms:local    # 内容服务（本地写作后台）
```

访问 `http://localhost:4321/admin/` 登录即可写作发布，文章保存在 `src/content/posts/`。

## 构建

```bash
npm run build        # 输出 dist/
```

`prebuild` 会自动从 `node_modules/decap-cms/dist` 同步后台静态资源到 `public/admin/vendor/`；在 CI / Cloudflare Pages 环境下会自动切换 `public/admin/config.yml` 为线上 GitHub 后台配置。

## 线上部署

Cloudflare Pages 连接本仓库，构建命令 `npm run build`，输出目录 `dist`。部署完成后访问 `https://<你的站点>/admin/`，用 GitHub 账号授权登录即可在线写作发布。
