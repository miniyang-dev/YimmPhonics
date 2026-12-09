// App 的畫面（App.tsx 依 name 決定顯示哪一個）
import type { Level } from '../data';
import type { Pattern, SentenceQuestion } from '../lib/sentences';
import type { VocabMode } from '../lib/storage';
import type { Theme, VocabItem, VocabWord } from '../lib/vocab';
import type { VocabTab } from './VocabSets';

export type Screen =
  | { name: 'profiles' }
  | { name: 'hub' }
  | { name: 'phonics'; unit?: number }
  | { name: 'level'; level: Level; run: number }
  | { name: 'vocabSets'; mode: VocabMode; tab?: VocabTab }
  | { name: 'vocabRun'; mode: VocabMode; set: number; run: number }
  | { name: 'themeRun'; mode: VocabMode; themes: Theme[]; at: number; run: number }
  | { name: 'review'; items: VocabItem[]; run: number }
  | { name: 'special'; learn: VocabWord[]; items: VocabItem[]; known: Set<string>; run: number }
  | { name: 'sentenceSets' }
  | { name: 'sentenceRun'; patterns: Pattern[]; at: number; questions: SentenceQuestion[]; run: number }
  | { name: 'sentenceReview'; questions: SentenceQuestion[]; run: number }
  | { name: 'shop' }
  | { name: 'result'; stars: number; coins: number; back: Screen; replay?: () => void; next?: () => void };
