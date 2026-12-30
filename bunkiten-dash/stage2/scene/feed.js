// 表示ページから受け取った問題を、3Dと文字の部品へ渡す（問題と答えはこのファイルに入っていない）
const cur = window.S2_Q || { q: '', a: '', b: '', ans: 'a' };
export const SET2 = [cur, cur, cur, cur, cur];   // どの番号で読んでも、いまの問題になる
export function resolvePick(q, pick) {           // PICK：A＝左 -1、B＝右 +1
  const PICK = pick === 'b' ? 1 : -1;
  return { PICK, OK: PICK === (q.ans === 'b' ? 1 : -1) };
}
export function pointsFromMarks(marks) { let p = 0; for (const m of marks) p = m === 'o' ? p + 2 : Math.round(p / 2); return p; }
