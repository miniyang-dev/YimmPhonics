// 單字類的三種練習（聽音選字、單字、補字母）：名稱、圖示、規則都在這張表。
// 要加一種新的單字練習：在 VocabMode 加名字、這裡加一列，再做它的出題畫面。
import type { QuestKind, VocabMode } from './storage';

export type VocabModeInfo = {
  icon: string;
  zh: string;
  zhuyin: string;
  /** 算今日任務的哪一關；沒有就是加強練習，不算任務 */
  quest?: QuestKind;
  /** 題庫照年級分（補字母有自己的題庫，不分年級，也沒有「全部」） */
  byGrade: boolean;
  /** 家長頁的量詞：練過幾「組」或幾「包」 */
  unit: string;
};

export const VOCAB_MODES: Record<VocabMode, VocabModeInfo> = {
  listen: { icon: '👂', zh: '聽音選字', zhuyin: 'ㄊㄧㄥ ㄧㄣ ㄒㄩㄢˇ ㄗˋ', quest: 'listen', byGrade: true, unit: '組' },
  cards: { icon: '📖', zh: '單字', zhuyin: 'ㄉㄢ ㄗˋ', quest: 'cards', byGrade: true, unit: '組' },
  spell: { icon: '🔡', zh: '補字母', zhuyin: 'ㄅㄨˇ ㄗˋ ㄇㄨˇ', byGrade: false, unit: '包' },
};
export const VOCAB_MODE_IDS = Object.keys(VOCAB_MODES) as VocabMode[];
