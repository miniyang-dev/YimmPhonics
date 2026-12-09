// 句子練習（資料由 scripts/build-sentences.mjs 從 scripts/sentences.txt 產生）。用到時才載入。
import type { Clip } from './audio';
import type { Grade } from './grades';
import { shuffle } from './random';

export type SentenceItem = {
  en: string;
  zh: string;
  /** 只有國字有注音，一個字一組 */
  zhuyin: string;
  /** 圖（格式見 scripts/sentences.txt 開頭） */
  pic: string;
  audio: string;
  /** 有問有答的句子：問句、回答各一段 */
  q?: string;
  a?: string;
  qAudio?: string;
  aAudio?: string;
  /** 選字填空：text 是挖了空格（___）的那一段，options 第一個是答案 */
  blank?: { answer: string; options: string[]; text: string };
  /** 意思太接近、不能一起當選項的其他句子（用圖表示） */
  apart?: string[];
};
export type Pattern = { id: string; emoji: string; zh: string; zhuyin: string; grade: Grade; items: SentenceItem[] };

/**
 * 四種題型：
 *   listen 聽句選圖：念一句話，從三張圖選
 *   build  句子積木：看圖和中文，把單字照順序排好（有問有答的只排回答）
 *   blank  選字填空：看圖，從幾個字裡選出空格裡的字
 *   qa     看圖選回答：念問句，從幾個回答裡選出跟圖對得上的
 * 1-2 年級的句型平常只有前兩種；有填空的那幾包（小字練習）以選字填空為主。
 */
export type SentenceKind = 'listen' | 'build' | 'blank' | 'qa';
export type SentenceQuestion = { kind: SentenceKind; item: SentenceItem; pattern: Pattern };

/** 一輪最多幾題 */
export const ROUND_SIZE = 8;
export const KIND_ICON: Record<SentenceKind, string> = { listen: '👂', build: '🧱', blank: '✏️', qa: '💬' };

let cache: Promise<Pattern[]> | null = null;
export function loadPatterns(): Promise<Pattern[]> {
  cache ??= import('../data/sentences.json').then((m) => m.default.patterns as Pattern[]);
  return cache;
}
/** 這個年級看得到的句型（含更低年級的） */
export const patternsFor = (all: Pattern[], grade: Grade) => all.filter((p) => p.grade <= grade);
/** 句型的星星存在哪個欄位 */
export const sentenceKey = (id: string) => id;

export function clipOf(file: string, text: string): Clip {
  return { file, text, lang: 'en-US', rate: 0.9 };
}
export const fullClip = (it: SentenceItem) => clipOf(it.audio, it.en);
export const questionClip = (it: SentenceItem) => (it.q && it.qAudio ? clipOf(it.qAudio, it.q) : fullClip(it));
export const answerClip = (it: SentenceItem) => (it.a && it.aAudio ? clipOf(it.aAudio, it.a) : fullClip(it));

/** 可以拿來當錯的選項的其他句子：不是自己，也不是意思太接近的 */
export const distractors = (item: SentenceItem, pattern: Pattern) =>
  pattern.items.filter((x) => x !== item && !item.apart?.includes(x.pic));

/**
 * 回答裡的空格換成選字填空的錯選項：「Yes, I do.」→「Yes, I am.」「Yes, I does.」
 * 只有 Yes／No 兩種回答的句型（你喜歡嗎、你會嗎…）靠這個湊到三個選項，不會變成二選一。
 */
export function wrongAnswers(item: SentenceItem): string[] {
  if (!item.blank || !item.a) return [];
  const part = item.blank.text.slice(item.blank.text.indexOf('?') + 1).trim();
  if (!part.includes('___')) return [];
  return item.blank.options.slice(1).map((o) => part.replace('___', o)).filter((a) => a !== item.a);
}

/** 看圖選回答的選項：答案＋同一包裡其他不一樣的回答，不夠兩個就用文法錯的回答補（共三個） */
export function answerOptions(item: SentenceItem, pattern: Pattern): string[] {
  const others = [...new Set(distractors(item, pattern).map((x) => x.a).filter((a): a is string => !!a && a !== item.a))];
  const picked = shuffle(others).slice(0, 2);
  for (const w of shuffle(wrongAnswers(item))) if (picked.length < 2 && !picked.includes(w)) picked.push(w);
  return shuffle([item.a!, ...picked]);
}
function canDo(kind: SentenceKind, item: SentenceItem, pattern: Pattern): boolean {
  if (kind === 'blank') return !!item.blank;
  if (kind === 'qa') return !!item.a && answerOptions(item, pattern).length >= 2;
  return true;
}

/** 出一輪題目：句子隨機挑，題型輪流出（這一句不能出某種題型就換下一種） */
export function buildRound(pattern: Pattern): SentenceQuestion[] {
  const kinds: SentenceKind[] =
    pattern.grade > 1
      ? ['listen', 'build', 'blank', 'qa']
      : pattern.items.some((it) => it.blank)
        ? ['blank', 'listen', 'blank', 'build'] // 小字練習那幾包：一半以上出填空
        : ['listen', 'build'];
  const start = Math.floor(Math.random() * kinds.length);
  return shuffle(pattern.items)
    .slice(0, ROUND_SIZE)
    .map((item, i) => {
      const order = kinds.map((_, k) => kinds[(start + i + k) % kinds.length]);
      const kind = order.find((k) => canDo(k, item, pattern)) ?? 'listen';
      return { kind, item, pattern };
    });
}

/** 錯句本的代號：音檔路徑（同一句話在題庫裡只有一個） */
export const wrongKey = (it: SentenceItem) => it.audio;
const isKind = (k: string): k is SentenceKind => k in KIND_ICON;

/**
 * 錯句本複習：每句照當初錯的題型出（那種題型現在出不了就改成聽句選圖），最多一輪的題數。
 * 句子可能來自不同句型，選項還是從它自己那一包挑。
 */
export function buildReview(wrong: Record<string, string>, all: Pattern[]): SentenceQuestion[] {
  const where = new Map<string, { item: SentenceItem; pattern: Pattern }>();
  for (const pattern of all) for (const item of pattern.items) where.set(wrongKey(item), { item, pattern });
  const out: SentenceQuestion[] = [];
  for (const key of shuffle(Object.keys(wrong))) {
    const hit = where.get(key);
    if (!hit) continue;
    const k = wrong[key];
    const kind = isKind(k) && canDo(k, hit.item, hit.pattern) ? k : 'listen';
    out.push({ kind, ...hit });
    if (out.length >= ROUND_SIZE) break;
  }
  return out;
}

/** 句子積木要排的單字：有問有答的只排回答，標點跟著前一個字 */
export function wordsToBuild(item: SentenceItem): string[] {
  return (item.a ?? item.en).split(/\s+/).filter(Boolean);
}
