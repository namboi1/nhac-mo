// Chọn 30 bài mỗi ngày từ kho nhạc của người dùng.
import { shuffled } from './lib.js';

export const DAILY_SIZE = 30;

/** Ngày theo giờ trên máy, dạng "2026-12-26". */
export const dayKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** Số ngẫu nhiên lặp lại được: cùng một chuỗi thì ra cùng một dãy (FNV-1a rồi mulberry32). */
export function seededRandom(text) {
  let state = 2166136261;
  for (const c of text) state = Math.imul(state ^ c.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cùng seed và cùng kho nhạc thì ra cùng một bộ, dù kho được xếp theo thứ tự nào. */
export const pickSome = (tracks, seed, size = DAILY_SIZE) =>
  shuffled([...tracks].sort((a, b) => (a.key < b.key ? -1 : 1)), seededRandom(seed)).slice(0, size);
