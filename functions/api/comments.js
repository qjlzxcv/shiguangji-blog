/**
 * 匿名评论接口（Cloudflare Pages Function）：/api/comments
 *
 * - GET  /api/comments?post=<slug>  读取某篇文章的留言（按时间正序）
 * - POST /api/comments              发表留言，JSON：{ post, nickname?, content, website? }
 *
 * 需要在 Cloudflare Pages 项目中绑定 D1 数据库，变量名为 COMMENTS_DB。
 * 数据表会在第一次请求时自动创建，无需手动执行 SQL。
 */
import { handleCommentsRequest, jsonResponse } from '../_lib/comments-core.mjs';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_slug TEXT NOT NULL,
    nickname TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    ip_hash TEXT NOT NULL DEFAULT ''
  )`,
  'CREATE INDEX IF NOT EXISTS idx_comments_post ON comments (post_slug, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_comments_ip ON comments (ip_hash, created_at)',
];

function createD1Store(db) {
  let schemaReady = null;

  function ensureSchema() {
    if (!schemaReady) {
      schemaReady = db
        .batch(SCHEMA.map((sql) => db.prepare(sql)))
        .catch((error) => {
          schemaReady = null;
          throw error;
        });
    }
    return schemaReady;
  }

  return {
    async list(slug) {
      await ensureSchema();
      const result = await db
        .prepare(
          'SELECT id, nickname, content, created_at FROM comments WHERE post_slug = ? ORDER BY created_at ASC, id ASC LIMIT 500',
        )
        .bind(slug)
        .all();
      return result.results || [];
    },

    async countRecent(ipHash, sinceIso) {
      await ensureSchema();
      const row = await db
        .prepare('SELECT COUNT(*) AS total FROM comments WHERE ip_hash = ? AND created_at >= ?')
        .bind(ipHash, sinceIso)
        .first();
      return Number(row?.total || 0);
    },

    async insert({ slug, nickname, content, ipHash, createdAt }) {
      await ensureSchema();
      const result = await db
        .prepare('INSERT INTO comments (post_slug, nickname, content, created_at, ip_hash) VALUES (?, ?, ?, ?, ?)')
        .bind(slug, nickname, content, createdAt, ipHash)
        .run();
      return {
        id: result?.meta?.last_row_id ?? 0,
        nickname,
        content,
        created_at: createdAt,
      };
    },
  };
}

export async function onRequest({ request, env }) {
  const db = env?.COMMENTS_DB;
  if (!db) {
    console.error('[comments] 未绑定 D1 数据库：请在 Cloudflare Pages 项目中添加变量名为 COMMENTS_DB 的 D1 绑定');
    return jsonResponse({ error: 'comments_not_configured', message: '评论服务尚未配置' }, 503);
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';

  return handleCommentsRequest(request, {
    store: createD1Store(db),
    clientIp,
    now: () => new Date(),
  });
}
