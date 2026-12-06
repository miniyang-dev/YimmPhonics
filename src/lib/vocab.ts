// 5000 個基礎單字（scripts/build-vocab.mjs 從 ECDICT 產生）。資料約 190KB，用到單字模式時才載入。

export type VocabWord = { word: string; ipa: string; zh: string; zhuyin: string };

/** 一組幾個字 */
export const SET_SIZE = 10;

let cache: Promise<VocabWord[]> | null = null;
export function loadVocab(): Promise<VocabWord[]> {
  cache ??= import('../data/vocab.json').then((m) =>
    (m.default.words as string[][]).map(([word, ipa, zh, zhuyin]) => ({ word, ipa, zh, zhuyin })),
  );
  return cache;
}

export function setCount(total: number): number {
  return Math.ceil(total / SET_SIZE);
}
export function wordsOfSet(all: VocabWord[], set: number): VocabWord[] {
  return all.slice(set * SET_SIZE, (set + 1) * SET_SIZE);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 每題的三個選項：正確答案＋同一組裡另外兩個（中文意思不能跟答案一樣，免得兩個都對） */
export function optionsFor(target: VocabWord, set: VocabWord[]): VocabWord[] {
  const others = shuffle(set.filter((w) => w.word !== target.word && w.zh !== target.zh));
  const picked: VocabWord[] = [];
  for (const w of others) {
    if (picked.length >= 2) break;
    if (!picked.some((p) => p.zh === w.zh)) picked.push(w);
  }
  return shuffle([target, ...picked]);
}

export function vocabStars(firstTry: number, total: number): number {
  if (firstTry >= total - 1) return 3;
  if (firstTry >= total - 3) return 2;
  return 1;
}
