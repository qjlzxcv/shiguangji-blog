import { defineConfig } from 'astro/config';
import { devCommentsPlugin } from './scripts/dev-comments.mjs';
import { devAdminPlugin } from './scripts/dev-admin.mjs';

export default defineConfig({
  site: 'https://example.pages.dev',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  vite: {
    build: {
      cssCodeSplit: false,
    },
    plugins: [devCommentsPlugin(), devAdminPlugin()],
  },
});
