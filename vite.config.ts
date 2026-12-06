import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 進度存檔：在這台電腦上用 `pnpm dev`／`pnpm preview` 開遊戲時，
 * 小朋友的進度除了存在瀏覽器裡，也會寫進 saves/progress.json（瀏覽器的資料被清掉時可以從檔案讀回來）。
 *   GET /__progress → 存檔的內容（還沒有存檔是 204）
 *   PUT /__progress → 寫入存檔。每天第一次寫入前，先把原本的內容另存成 saves/progress-日期.json。
 * 放到靜態主機（GitHub Pages 等）上沒有這個功能，遊戲會自己偵測，改提醒家長下載備份檔。
 */
function progressFile(): Plugin {
  // 測試時可以用環境變數換到別的資料夾，才不會動到小朋友真的存檔
  const dir = process.env.YIMM_SAVES ?? join(import.meta.dirname, "saves");
  const file = join(dir, 'progress.json');
  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?')[0] !== '/__progress') return next();
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      if (!existsSync(file)) {
        res.statusCode = 204;
        return res.end();
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(readFileSync(file));
    }
    if (req.method !== 'PUT') {
      res.statusCode = 405;
      return res.end();
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size <= 5_000_000) chunks.push(c);
    });
    req.on('end', () => {
      try {
        if (size > 5_000_000) throw new Error('too large');
        const text = Buffer.concat(chunks).toString('utf8');
        const data = JSON.parse(text) as { profiles?: unknown };
        if (!data.profiles || typeof data.profiles !== 'object') throw new Error('not a progress file');
        mkdirSync(dir, { recursive: true });
        if (existsSync(file)) {
          const d = new Date();
          const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const daily = join(dir, `progress-${day}.json`);
          if (!existsSync(daily)) copyFileSync(file, daily);
        }
        // 先寫暫存檔再改名，寫到一半當機也不會留下壞掉的存檔
        writeFileSync(file + '.tmp', text);
        renameSync(file + '.tmp', file);
        res.statusCode = 204;
      } catch {
        res.statusCode = 400;
      }
      res.end();
    });
  };
  return {
    name: 'yimm-progress-file',
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}

// base 用相對路徑，GitHub Pages 子路徑與 Cloudflare Pages 根路徑都能直接放
export default defineConfig({
  base: './',
  plugins: [react(), progressFile()],
  // host: true 讓同一個 Wi-Fi 的平板、手機也連得到這台電腦（http://這台電腦的IP:5183）
  server: { port: 5183, host: true },
  preview: { host: true },
});
