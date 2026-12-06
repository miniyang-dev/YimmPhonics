import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base 用相對路徑，GitHub Pages 子路徑與 Cloudflare Pages 根路徑都能直接放
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5183 },
});
