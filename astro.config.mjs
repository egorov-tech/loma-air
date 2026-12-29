import { defineConfig } from 'astro/config';
export default defineConfig({
  base: process.env.BASE_URL || '/',
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
