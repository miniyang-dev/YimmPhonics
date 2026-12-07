import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 進度存檔：在這台電腦上用 `pnpm dev`／`pnpm preview` 開遊戲時，
 * 小朋友的進度除了存在瀏覽器裡，也會寫進 saves/progress.json（瀏覽器的資料被清掉時可以從檔案讀回來）。
 *   GET /__progress → 存檔的內容（還沒有存檔是 204）
 *   PUT /__progress → 寫入存檔，回傳 { rev }。
 *     存檔有版號 rev，每寫一次加 1。送來的資料要帶「根據第幾版改的」（rev），
 *     跟目前的版號不同（別的裝置先寫了）就回 409 加上目前的存檔，讓那邊合併後再送（見 src/lib/sync.ts）。
 *     每天第一次寫入前，先把原本的內容另存成 saves/progress-日期.json（那天開始前的樣子）。
 * 放到靜態主機（GitHub Pages 等）上沒有這個功能，遊戲會自己偵測，改提醒家長下載備份檔。
 */
const MAX_BODY = 5_000_000;
function progressFile(): Plugin {
  // 測試時可以用環境變數換到別的資料夾，才不會動到小朋友真的存檔
  const dir = process.env.YIMM_SAVES ?? join(import.meta.dirname, 'saves');
  const file = join(dir, 'progress.json');
  const currentRev = (): number => {
    try {
      const rev = (JSON.parse(readFileSync(file, 'utf8')) as { rev?: unknown }).rev;
      return typeof rev === 'number' ? rev : 0;
    } catch {
      return 0; // 還沒有存檔（或壞掉）
    }
  };
  const writeAtomic = (text: string) => {
    // 先寫暫存檔再改名，寫到一半當機也不會留下壞掉的存檔
    const tmp = file + '.tmp';
    writeFileSync(tmp, text);
    try {
      renameSync(tmp, file);
    } catch {
      // Windows 上存檔剛好被防毒或索引程式開著時改名會失敗：改用複製
      copyFileSync(tmp, file);
      rmSync(tmp, { force: true });
    }
  };
  const sendJson = (res: ServerResponse, status: number, body: string) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(body);
  };
  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = req.url?.split('?')[0] ?? '';
    // 存檔資料夾在專案裡，dev 伺服器預設會把它當靜態檔案送出去：擋掉
    if (path.startsWith('/saves/')) {
      res.statusCode = 404;
      return res.end();
    }
    if (path !== '/__progress') return next();
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
      if (!existsSync(file)) {
        res.statusCode = 204;
        return res.end();
      }
      return sendJson(res, 200, readFileSync(file, 'utf8'));
    }
    if (req.method !== 'PUT') {
      res.statusCode = 405;
      return res.end();
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        res.statusCode = 413;
        res.end();
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return;
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { profiles?: unknown; rev?: unknown };
        const p = data.profiles;
        if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('not a progress file');
        const cur = currentRev();
        if (existsSync(file) && (typeof data.rev === 'number' ? data.rev : 0) !== cur) {
          return sendJson(res, 409, readFileSync(file, 'utf8'));
        }
        mkdirSync(dir, { recursive: true });
        if (existsSync(file)) {
          const d = new Date();
          const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const daily = join(dir, `progress-${day}.json`);
          if (!existsSync(daily)) copyFileSync(file, daily);
        }
        data.rev = cur + 1;
        writeAtomic(JSON.stringify(data));
        sendJson(res, 200, JSON.stringify({ rev: data.rev }));
      } catch {
        res.statusCode = 400;
        res.end();
      }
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
  // 對外網站（phonics.yimmhub.com）：WSL 裡用 vite preview 跑、cloudflared 轉進來（見 deploy/wsl-setup.sh）。
  // Vite 預設會擋掉不認識的網域（回 403），所以要把 yimmhub.com 的子網域加進來。
  preview: { host: true, allowedHosts: ['.yimmhub.com'] },
});
