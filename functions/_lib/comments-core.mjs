/**
 * 匿名评论共享逻辑：参数校验、防刷限流、蜜罐与响应格式。
 *
 * 同时被两处使用：
 * - Cloudflare Pages Function：functions/api/comments.js（线上，D1 存储）
 * - 本地开发中间件：scripts/dev-comments.mjs（仅 `astro dev`，JSON 文件存储）
 *
 * 注意：此文件运行在 Workers 运行时，只能使用标准 Web API（fetch / crypto / Request / Response）。
 */

export const DEFAULT_NICKNAME = '匿名访客';
export const NICKNAME_MAX = 20;
export const CONTENT_MAX = 800;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX = 5;
export const MAX_BODY_BYTES = 16 * 1024;

// 文章 slug 不只英文：Decap 新建文章会生成「202612-测试-1」这类含中文的 slug，
// 所以不做 ASCII 限制，只拦截空白、控制字符与路径/URL 保留字符。
const SLUG_FORBIDDEN = /[\s\u0000-\u001f\u007f/\\?#]/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const INVISIBLE_CHARS = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g;

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function normalizeSlug(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isValidSlug(slug) {
  if (typeof slug !== 'string') return false;
  const length = Array.from(slug).length;
  if (length === 0 || length > 80) return false;
  if (slug === '.' || slug === '..') return false;
  return !SLUG_FORBIDDEN.test(slug);
}

/** 清理留言正文：统一换行、去掉控制字符与不可见字符、压缩过多空行，不做截断（超长由校验报错）。 */
export function cleanContent(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(INVISIBLE_CHARS, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

/** 清理昵称：控制字符与连续空白折叠为单个空格。 */
export function cleanNickname(value) {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS, ' ').replace(INVISIBLE_CHARS, '').replace(/\s+/g, ' ').trim();
}

function charLength(text) {
  return Array.from(text).length;
}

/**
 * 校验提交的留言。
 * @returns {{ ok: true, value: { slug: string, nickname: string, content: string, isBot: boolean } }
 *          | { ok: false, status: number, error: string, message: string }}
 */
export function validateCommentPayload(payload) {
  const body = payload && typeof payload === 'object' ? payload : {};
  const slug = normalizeSlug(body.post);
  if (!isValidSlug(slug)) {
    return { ok: false, status: 400, error: 'invalid_post', message: '文章标识不正确' };
  }

  const nickname = cleanNickname(body.nickname);
  if (charLength(nickname) > NICKNAME_MAX) {
    return { ok: false, status: 400, error: 'nickname_too_long', message: `昵称最多 ${NICKNAME_MAX} 个字` };
  }

  const content = cleanContent(body.content);
  if (!content) {
    return { ok: false, status: 400, error: 'content_required', message: '留言内容不能为空' };
  }
  if (charLength(content) > CONTENT_MAX) {
    return { ok: false, status: 400, error: 'content_too_long', message: `留言最多 ${CONTENT_MAX} 个字` };
  }

  // 蜜罐字段：正常访客看不到也不会填写，填了就当机器人处理（接口仍返回成功，避免被试探）
  const honeypot = typeof body.website === 'string' ? body.website.trim() : '';

  return {
    ok: true,
    value: {
      slug,
      nickname: nickname || DEFAULT_NICKNAME,
      content,
      isBot: honeypot.length > 0,
    },
  };
}

export function toPublicComment(row) {
  return {
    id: Number(row.id),
    nickname: row.nickname,
    content: row.content,
    createdAt: row.created_at,
  };
}

/** 对 IP 做不可逆摘要，只用于限流计数，不保存原始 IP。 */
export async function hashClientIp(ip) {
  const input = new TextEncoder().encode(`blog-comment:${ip || 'unknown'}`);
  const digest = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * 评论接口主处理函数。
 * @param {Request} request
 * @param {{ store: { list(slug: string): Promise<any[]>, countRecent(ipHash: string, sinceIso: string): Promise<number>, insert(row: any): Promise<any> }, clientIp?: string, now?: () => Date }} options
 */
export async function handleCommentsRequest(request, options) {
  const { store, clientIp = '', now = () => new Date() } = options || {};
  if (!store) {
    return jsonResponse({ error: 'comments_not_configured', message: '评论服务尚未配置' }, 503);
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return jsonResponse({ error: 'bad_request', message: '请求地址不正确' }, 400);
  }

  try {
    if (request.method === 'GET') {
      const slug = normalizeSlug(url.searchParams.get('post'));
      if (!isValidSlug(slug)) {
        return jsonResponse({ error: 'invalid_post', message: '文章标识不正确' }, 400);
      }
      const rows = await store.list(slug);
      const comments = (rows || []).map(toPublicComment);
      return jsonResponse({ comments, count: comments.length });
    }

    if (request.method === 'POST') {
      const declaredLength = Number(request.headers.get('content-length') || 0);
      if (declaredLength > MAX_BODY_BYTES) {
        return jsonResponse({ error: 'payload_too_large', message: '留言内容太长了' }, 413);
      }

      let payload;
      try {
        const raw = await request.text();
        if (raw.length > MAX_BODY_BYTES) {
          return jsonResponse({ error: 'payload_too_large', message: '留言内容太长了' }, 413);
        }
        payload = JSON.parse(raw);
      } catch {
        return jsonResponse({ error: 'invalid_json', message: '请求格式不正确' }, 400);
      }

      const result = validateCommentPayload(payload);
      if (!result.ok) {
        return jsonResponse({ error: result.error, message: result.message }, result.status);
      }

      const { slug, nickname, content, isBot } = result.value;
      if (isBot) {
        // 对机器人假装成功，但不入库
        return jsonResponse({ ok: true, comment: null }, 201);
      }

      const ipHash = await hashClientIp(clientIp);
      const sinceIso = new Date(now().getTime() - RATE_LIMIT_WINDOW_MS).toISOString();
      const recent = await store.countRecent(ipHash, sinceIso);
      if (recent >= RATE_LIMIT_MAX) {
        const minutes = Math.round(RATE_LIMIT_WINDOW_MS / 60000);
        return jsonResponse(
          {
            error: 'rate_limited',
            message: `留言太快啦，${minutes} 分钟内最多发 ${RATE_LIMIT_MAX} 条，休息一下再来吧～`,
          },
          429,
        );
      }

      const saved = await store.insert({
        slug,
        nickname,
        content,
        ipHash,
        createdAt: now().toISOString(),
      });
      return jsonResponse({ ok: true, comment: toPublicComment(saved) }, 201);
    }

    return jsonResponse({ error: 'method_not_allowed', message: '不支持的请求方式' }, 405);
  } catch (error) {
    console.error('[comments] request failed:', error);
    return jsonResponse({ error: 'server_error', message: '评论服务开小差了，请稍后再试' }, 500);
  }
}
