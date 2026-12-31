/**
 * 本地开发评论模拟（仅 `astro dev` 生效）：
 * 把 /api/comments 用本地 JSON 文件（.data/dev-comments.json）跑通，
 * 校验、限流、蜜罐逻辑与线上 Pages Function 共用 functions/_lib/comments-core.mjs。
 * 线上环境由 functions/api/comments.js + Cloudflare D1 接管，此文件不参与构建。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { handleCommentsRequest } from '../functions/_lib/comments-core.mjs';

const STORE_FILE = resolve(process.cwd(), '.data', 'dev-comments.json');

let writeQueue = Promise.resolve();

async function readRows() {
  try {
    const raw = await readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeRows(rows) {
  await mkdir(dirname(STORE_FILE), { recursive: true });
  await writeFile(STORE_FILE, JSON.stringify(rows, null, 2), 'utf8');
}

function withWriteLock(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const devStore = {
  async list(slug) {
    const rows = await readRows();
    return rows
      .filter((row) => row.post_slug === slug)
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id - b.id);
  },

  async countRecent(ipHash, sinceIso) {
    const rows = await readRows();
    return rows.filter((row) => row.ip_hash === ipHash && row.created_at >= sinceIso).length;
  },

  async insert(row) {
    return withWriteLock(async () => {
      const rows = await readRows();
      const nextId = rows.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
      const saved = {
        id: nextId,
        post_slug: row.slug,
        nickname: row.nickname,
        content: row.content,
        created_at: row.createdAt,
        ip_hash: row.ipHash,
      };
      rows.push(saved);
      await writeRows(rows);
      return saved;
    });
  },
};

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

async function handleNodeRequest(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(', '));
  }

  const hasBody = method !== 'GET' && method !== 'HEAD';
  const request = new Request(new URL(req.url || '/', 'http://localhost'), {
    method,
    headers,
    body: hasBody ? await readRequestBody(req) : undefined,
  });

  const response = await handleCommentsRequest(request, {
    store: devStore,
    clientIp: req.socket?.remoteAddress || '127.0.0.1',
    now: () => new Date(),
  });

  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(await response.text());
}

export function devCommentsPlugin() {
  return {
    name: 'blog-dev-comments',
    // 必须在 Astro 自带的 trailingSlash 处理之前拿到 /api/comments 请求
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || '';
        const pathname = url.split('?')[0].replace(/\/+$/, '') || '/';
        if (pathname !== '/api/comments') return next();

        handleNodeRequest(req, res).catch((error) => {
          console.error('[dev-comments] failed:', error);
          if (!res.headersSent) res.statusCode = 500;
          res.setHeader('content-type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'server_error', message: '评论服务开小差了，请稍后再试' }));
        });
      });
    },
  };
}
