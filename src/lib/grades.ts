// 分級：家長在家長設定裡幫每個小朋友選年級，決定出題範圍。
// 分級是「累計」的：3-4 年級也看得到 1-2 年級的內容（當複習），只是更高年級的不顯示。
// 換級不會動到任何進度，星星、金幣、錯字本都留著。

/** 1＝1-2 年級、2＝3-4 年級、3＝5-6 年級 */
export type Grade = 1 | 2 | 3;
export const GRADES: { grade: Grade; label: string }[] = [
  { grade: 1, label: '1-2 年級' },
  { grade: 2, label: '3-4 年級' },
  { grade: 3, label: '5-6 年級' },
];
export const DEFAULT_GRADE: Grade = 1;
export const isGrade = (v: unknown): v is Grade => v === 1 || v === 2 || v === 3;

/**
 * 發音單元屬於哪一級（單元見 src/data/phonics.json）：
 *   1-2 年級：1～7  26 個字母的音、短母音、拼 CVC 字
 *   3-4 年級：8～10 sh／ch／th／ng、magic e（a_e…）、ai／ee／oa 等母音組合
 *   5-6 年級：11～12 ar／ur／or／er、ow／oi、air／ear
 */
export function unitGrade(unit: number): Grade {
  if (unit <= 7) return 1;
  if (unit <= 10) return 2;
  return 3;
}

/**
 * 單字主題包屬於哪一級（主題包見 scripts/vocab-themes.txt，用代號對）：
 *   1-2 年級：看得到、摸得到的東西和最基本的動作、心情（約 220 字）
 *   3-4 年級：補齊教育部「國小先學的 600 字」裡比較生活化的部分
 *   5-6 年級：抽象的字、虛詞（a、the、of…），加上第二級 600 字的 65 包（補齊教育部基本 1200 字）
 * 沒列到的新主題包當作 5-6 年級，免得太難的字跑到低年級。
 */
const THEME_GRADE: Record<string, Grade> = {
  numbers: 1, colors: 1, family: 1, body: 1, farm: 1, zoo: 1, fruit: 1, food: 1,
  stationery: 1, home: 1, clothes: 1, weather: 1, school: 1, 'small-animals': 1,
  drinks: 1, toys: 1, nature: 1, transport: 1, feelings: 1, 'big-small': 1, moves: 1, hello: 1,

  meals: 2, body2: 2, week: 2, teens: 2, seasons: 2, places: 2, sports: 2, jobs: 2,
  rooms: 2, things: 2, time: 2, months1: 2, months2: 2, 'big-numbers': 2, people: 2,
  senses: 2, hands: 2, opposites: 2, nice: 2, 'you-me': 2, questions: 2, where: 2,
  shopping: 2, thinking: 2, school2: 2,

  city: 3, doing: 3, doing2: 3, things2: 3, things3: 3, 'how-many': 3, sure: 3,
  'small-words': 3, 'small-words2': 3, 'small-words3': 3, living: 3, more1: 3, more2: 3, more3: 3,
};
export function themeGrade(id: string): Grade {
  return THEME_GRADE[id] ?? 3;
}
/** 這個年級看得到的主題包（含更低年級的），順序不變 */
export function themesFor<T extends { id: string }>(themes: T[], grade: Grade): T[] {
  return themes.filter((t) => themeGrade(t.id) <= grade);
}
/** 「全部」（5000 字依常用度排的編號組）有很多國中以上的字：只在 5-6 年級打開 */
export const showAllWords = (grade: Grade) => grade >= 3;
