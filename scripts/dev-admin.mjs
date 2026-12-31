/**
 * 本地开发专用的文章管理接口（仅 `astro dev` 生效）：
 * - GET  /api/admin/posts/         读取 src/content/posts/*.md 列表（标题/日期/分类/草稿等）
 * - POST /api/admin/posts/delete/  删除指定 slug 对应的文章文件
 *
 * 用于 /admin/ 的文章管理面板：在线（Cloudflare Pages 静态托管）没有可写文件系统，
 * 线上模式由管理面板直接调用 GitHub API 完成同样的列表与删除。
 * 请求需带 `x-admin-key` 请求头（后台通行码的 SHA-256 摘要，与门禁页 data-hash 一致）。
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { readdir, readFile, stat, unlink } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import matter from 'gray-matter';

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('payload_too_large'), { code: 'TOO_LARGE' });
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('invalid_json'), { code: 'BAD_JSON' });
  }
}

function normalizeDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'string') return value.trim().slice(0, 10);
  return '';
}

function normalizePost(slug, data = {}, mtimeMs = 0) {
  const tags = Array.isArray(data.tags) ? data.tags.map((tag) => String(tag).trim()).filter(Boolean) : [];
  return {
    slug,
    file: `${slug}.md`,
    title: String(data.title || slug),
    date: normalizeDate(data.date),
    category: String(data.category || '未分类'),
    tags,
    draft: data.draft === true,
    featured: data.featured === true,
    updatedAt: new Date(mtimeMs || Date.now()).toISOString(),
  };
}

function isValidFileSlug(slug) {
  if (typeof slug !== 'string') return false;
  const value = slug.trim();
  if (!value || value.length > 200) return false;
  if (value === '.' || value === '..') return false;
  // 只允许当前目录下的单个文件名，杜绝路径穿越
  return !/[\\/\0]/.test(value) && !value.includes('..');
}

export function devAdminPlugin() {
  const postsDir = resolve(process.cwd(), 'src', 'content', 'posts');
  const expectedKey = createHash('sha256')
    .update(process.env.PUBLIC_ADMIN_PASSCODE || 'winter2026')
    .digest('hex');

  function isAuthorized(req) {
    const provided = req.headers['x-admin-key'];
    if (typeof provided !== 'string') return false;
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expectedKey, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async function listPosts() {
    const names = await readdir(postsDir);
    const posts = [];
    for (const name of names) {
      if (!name.toLowerCase().endsWith('.md') || name.startsWith('.')) continue;
      const slug = name.replace(/\.md$/i, '');
      try {
        const fullPath = join(postsDir, name);
        const [raw, info] = await Promise.all([readFile(fullPath, 'utf8'), stat(fullPath)]);
        let data = {};
        try {
          data = matter(raw).data || {};
        } catch {
          data = {};
        }
        posts.push(normalizePost(slug, data, info.mtimeMs));
      } catch (error) {
        console.error('[dev-admin] 读取文章失败:', name, error);
      }
    }
    posts.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
    return posts;
  }

  async function deletePosts(slugs) {
    const deleted = [];
    const failed = [];
    for (const item of slugs) {
      if (!isValidFileSlug(item)) {
        failed.push({ slug: String(item), reason: 'invalid_slug' });
        continue;
      }
      const slug = item.trim();
      const target = resolve(postsDir, `${slug}.md`);
      if (!target.startsWith(postsDir + sep)) {
        failed.push({ slug, reason: 'invalid_slug' });
        continue;
      }
      try {
        await unlink(target);
        deleted.push(slug);
      } catch (error) {
        failed.push({ slug, reason: error?.code === 'ENOENT' ? 'not_found' : 'delete_failed' });
      }
    }
    return { deleted, failed };
  }

  async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname.replace(/\/+$/, '');
    const method = (req.method || 'GET').toUpperCase();

    if (!isAuthorized(req)) {
      sendJson(res, 403, { error: 'forbidden', message: '没有权限执行该操作' });
      return;
    }

    if (pathname === '/api/admin/posts') {
      if (method !== 'GET') {
        sendJson(res, 405, { error: 'method_not_allowed', message: '不支持的请求方式' });
        return;
      }
      sendJson(res, 200, { posts: await listPosts() });
      return;
    }

    if (pathname === '/api/admin/posts/delete') {
      if (method !== 'POST') {
        sendJson(res, 405, { error: 'method_not_allowed', message: '不支持的请求方式' });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        if (error?.code === 'TOO_LARGE') sendJson(res, 413, { error: 'payload_too_large', message: '一次删除的文章太多了' });
        else sendJson(res, 400, { error: 'invalid_json', message: '请求格式不正确' });
        return;
      }
      const slugs = Array.isArray(body?.slugs) ? body.slugs.filter((s) => typeof s === 'string') : [];
      if (slugs.length === 0) {
        sendJson(res, 400, { error: 'no_slugs', message: '没有指定要删除的文章' });
        return;
      }
      const result = await deletePosts(slugs.slice(0, 200));
      sendJson(res, 200, { ok: result.failed.length === 0, ...result });
      return;
    }

    sendJson(res, 404, { error: 'not_found', message: '接口不存在' });
  }

  return {
    name: 'blog-dev-admin',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '';
        const pathname = rawUrl.split('?')[0].replace(/\/+$/, '');
        if (pathname !== '/api/admin/posts' && pathname !== '/api/admin/posts/delete') return next();
        handle(req, res).catch((error) => {
          console.error('[dev-admin] request failed:', error);
          if (!res.headersSent) sendJson(res, 500, { error: 'server_error', message: '文章管理接口开小差了' });
          else res.end();
        });
      });
    },
  };
}
