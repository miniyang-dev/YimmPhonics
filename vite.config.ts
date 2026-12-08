import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { savesMiddleware } from './server/saves.ts';

/**
 * 進度存檔（細節見 server/saves.ts）：
 *   家裡用 `pnpm dev`／`pnpm preview` 開遊戲時，小朋友的進度除了存在瀏覽器裡，也會寫進 saves/progress.json。
 *   對外網站設 YIMM_FAMILIES=1：每個家庭一份存檔，用家長發的邀請連結進來（見 deploy/wsl-setup.sh）。
 * 放到靜態主機（GitHub Pages 等）上沒有這個功能，遊戲會自己偵測，改提醒家長下載備份檔。
 */
function progressFile(): Plugin {
  // 測試時可以用環境變數換到別的資料夾，才不會動到小朋友真的存檔
  const dir = process.env.YIMM_SAVES ?? join(import.meta.dirname, 'saves');
  const families = process.env.YIMM_FAMILIES === '1';
  return {
    name: 'yimm-progress-file',
    configureServer(server) {
      server.middlewares.use(savesMiddleware(dir, families));
    },
    configurePreviewServer(server) {
      server.middlewares.use(savesMiddleware(dir, families));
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
