// 安親班練習：家長自己指定幾個字（學校這週教的、常忘的），只用這幾個字出題。
import type { VocabItem } from '../screens/VocabRun';
import { shuffle, type VocabWord } from './vocab';

/** 一輪最多考幾個字（每個字會出聽音題和看字選中文兩種，太多小朋友坐不住） */
export const SPECIAL_ROUND = 6;
/** 清單最多收幾個字 */
export const SPECIAL_MAX = 60;

export type SpecialEntry = { word: string; zh?: string };

/**
 * 把家長打的文字拆成一個個字。一行一個（也可以用逗號隔開），
 * 想自己指定中文就寫「koala=無尾熊」或「koala 無尾熊」。
 */
export function parseSpecial(text: string): SpecialEntry[] {
  const out: SpecialEntry[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\n,，、;；]+/)) {
    const m = raw.trim().match(/^([A-Za-z][A-Za-z' -]*?)\s*(?:[=:：＝]\s*)?([一-鿿][一-鿿\s]*)?$/);
    if (!m) continue;
    const word = m[1].trim().replace(/\s+/g, ' ');
    const key = word.toLowerCase();
    if (!word || seen.has(key)) continue;
    seen.add(key);
    const zh = m[2]?.replace(/\s+/g, '');
    out.push(zh ? { word, zh } : { word });
    if (out.length >= SPECIAL_MAX) break;
  }
  return out;
}

export type SpecialWord = VocabWord & {
  /** 是不是照 5000 字詞庫的意思在考（詞庫沒有、或家長改了中文都算不是；錯字本只收是的） */
  known: boolean;
};

/** 對照詞庫補上音標、中文、注音、圖。詞庫沒有的字只有家長寫的中文（沒寫就沒有）。 */
export function resolveSpecial(entries: SpecialEntry[], vocab: VocabWord[]): SpecialWord[] {
  const index = new Map(vocab.map((w) => [w.word.toLowerCase(), w]));
  return entries.map((e) => {
    const v = index.get(e.word.toLowerCase());
    if (!v) return { word: e.word, ipa: '', zh: e.zh ?? '', zhuyin: '', known: false };
    // 家長另外寫了中文就用家長的（注音和圖可能對不上，所以都不顯示）
    if (e.zh && e.zh !== v.zh) return { ...v, zh: e.zh, zhuyin: '', emoji: undefined, plain: true, known: false };
    return { ...v, known: true };
  });
}

/**
 * 出一輪題目：從清單隨機挑幾個字，每個字一題「聽音選字」，有中文的再加一題「看字選中文」。
 * 選項不夠三個時，拿詞庫前面的常用字來湊。
 */
export function buildSpecialRound(words: SpecialWord[], vocab: VocabWord[]): { learn: VocabWord[]; items: VocabItem[] } {
  const chosen = shuffle(words).slice(0, SPECIAL_ROUND);
  const mine = new Set(words.map((w) => w.word.toLowerCase()));
  const common = vocab.slice(0, 600).filter((w) => !mine.has(w.word.toLowerCase()));
  // 聽音題：從清單和常用字裡找長得像的
  const listenPool = [...words, ...common];
  // 中文題：先用清單裡其他的字，不夠再補常用字
  const withZh = words.filter((w) => w.zh);
  const zhPool = new Set(withZh.map((w) => w.zh)).size >= 3 ? withZh : [...withZh, ...shuffle(common).slice(0, 12)];
  const items: VocabItem[] = [];
  for (const target of chosen) {
    items.push({ target, mode: 'listen', pool: listenPool });
    if (target.zh) items.push({ target, mode: 'cards', pool: zhPool });
  }
  return { learn: chosen, items };
}
