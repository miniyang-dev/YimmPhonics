// 前端（src/）和存檔伺服器（server/saves.ts）共用的格式，改這裡兩邊一起變。
// 兩邊都用相對路徑 import：Vite 打包前端、載入 vite.config.ts 時都認得。

const ID_CHARS = '[A-Za-z0-9_-]{22}';
/** 家庭代碼：128 位元隨機數的 base64url，固定 22 個字 */
export const ID_RE = new RegExp(`^${ID_CHARS}$`);
/** 邀請連結裡的家庭代碼（https://網站/#f=<代碼>） */
export const INVITE_RE = new RegExp(`#f=(${ID_CHARS})`);

/** 名冊裡的一個家庭（<dir>/families.json 的值） */
export type Family = { name: string; createdAt: string; disabled?: boolean };

/** 管理頁的家庭列表一列（GET /__admin/families） */
export type FamilyRow = Family & { id: string; savedAt?: string; kids: string[] };

/** 配對碼（POST /__pair、POST /__admin/pair） */
export type PairCode = { code: string; expiresAt: number };

/** 新裝置用配對碼換到的家庭（POST /__pair/claim） */
export type PairClaim = { id: string; name: string };
