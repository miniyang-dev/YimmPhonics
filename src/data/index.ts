import unit1 from './unit1.json';
import type { Clip } from '../lib/audio';

export type Letter = { letter: string; ipa: string; audio: string; tts: string; unit: number };
export type Word = {
  word: string;
  sounds: string[];
  kk: string;
  zh: string;
  /** 中文的注音，一個字一組、用空白隔開（聲調放最後，輕聲的 ˙ 放最前） */
  zhuyin: string;
  /** 雛形階段先放 emoji；之後換成圖檔檔名（xxx.png）即可 */
  image: string;
  audio: string;
  unit: number;
};
export type Level = {
  id: string;
  unit: number;
  hero: string;
  known: string[];
  bubbles: number;
  hint: boolean;
};
type Prompt = { audio: string; text: string };
export type PromptKey = keyof typeof unit1.prompts;

export const letters: Letter[] = unit1.letters;
export const words: Word[] = unit1.words;
export const levels: Level[] = unit1.levels;
const prompts: Record<string, Prompt> = unit1.prompts;

const letterMap = new Map(letters.map((l) => [l.letter, l]));

export function letterClip(letter: string): Clip {
  const l = letterMap.get(letter);
  return { file: `letters/${l?.audio ?? letter + '.wav'}`, text: l?.tts ?? letter, lang: 'en-US', rate: 0.8 };
}
export function wordClip(w: Word): Clip {
  return { file: `words/${w.audio}`, text: w.word, lang: 'en-US', rate: 0.8 };
}
export function promptClip(key: PromptKey): Clip {
  const p = prompts[key];
  return { file: `zh/${p.audio}`, text: p.text, lang: 'zh-TW', rate: 1 };
}

const PRAISE: PromptKey[] = ['great', 'praise1', 'praise2', 'praise3', 'praise4'];
let lastPraise = -1;
/** 答對時的鼓勵語音：隨機挑一句，不連續重複 */
export function praiseClip(): Clip {
  let i = Math.floor(Math.random() * PRAISE.length);
  if (i === lastPraise) i = (i + 1) % PRAISE.length;
  lastPraise = i;
  return promptClip(PRAISE[i]);
}
