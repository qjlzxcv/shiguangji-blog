import { cpSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/decap-cms/dist');
const dest = resolve(root, 'public/admin/vendor');

if (!existsSync(src)) {
  throw new Error('decap-cms 未安装，请先运行 npm install');
}

mkdirSync(dirname(dest), { recursive: true });
cpSync(src, dest, { recursive: true, force: true });
console.log('[sync-cms] public/admin/vendor 已同步');

// CI / Cloudflare Pages 构建时切换为线上 GitHub 后台配置，本地开发保持 local_backend 模式
if (process.env.CI === 'true' || process.env.CF_PAGES === '1') {
  copyFileSync(
    resolve(root, 'public/admin/config.github.yml'),
    resolve(root, 'public/admin/config.yml'),
  );
  console.log('[sync-cms] 已启用线上后台配置');
}
