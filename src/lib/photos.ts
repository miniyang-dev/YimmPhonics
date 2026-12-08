import list from '../data/photo-list.json';

// 有真實照片的單字（scripts/fetch-photos.mjs 下載的，圖檔在 public/images/words/）。
const has = new Set<string>(list as string[]);

/** 這個字的照片網址；沒有照片回傳 undefined（畫面改用 emoji） */
export function photoOf(word: string): string | undefined {
  return has.has(word) ? `./images/words/${encodeURIComponent(word)}.jpg` : undefined;
}
export const photoCount = has.size;

export type PhotoCredit = { file: string; author: string; license: string; page: string };
/** 每張照片的作者與授權（清單比較大，家長頁要看時才載入） */
export function loadPhotoCredits(): Promise<Record<string, PhotoCredit>> {
  return import('../data/photo-credits.json').then((m) => m.default as Record<string, PhotoCredit>);
}
