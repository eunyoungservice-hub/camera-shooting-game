// 이 폰에 저장되는 누적 랭킹
const KEY = 'chalkak-rank-v1';
export function readRank() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
export function saveMatch(rows) { // [{name, outcome:'win'|'lose'|'draw', hits}]
  const all = readRank();
  for (const { name, outcome, hits } of rows) {
    const key = '_' + name;
    const r = all[key] ?? { name, win: 0, lose: 0, draw: 0, hits: 0 };
    r[outcome]++; r.hits += hits;
    all[key] = r;
  }
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* 저장 불가 모드 */ }
}
export const sortedRank = () => Object.values(readRank()).sort((a, b) => b.win - a.win || a.lose - b.lose || b.hits - a.hits);
