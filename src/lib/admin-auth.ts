/**
 * 写作后台通行码。
 * 页面只保存 SHA-256 摘要，明文不会出现在网页源码中。
 * 可通过环境变量 PUBLIC_ADMIN_PASSCODE 覆盖默认值（本地开发重启 dev 服务后生效）。
 *
 * 注意：这是防止他人误入后台的第一道门禁，真正的写权限由
 * - 本地：decap-server 仅监听 127.0.0.1
 * - 线上：GitHub OAuth 仅允许本仓库协作者登录
 * 共同保证。
 */
export const ADMIN_PASSCODE = import.meta.env.PUBLIC_ADMIN_PASSCODE || 'winter2026';

/** 后台新建文章的规范入口 */
export const ADMIN_NEW_POST_URL = '/admin/#/collections/posts/new';
