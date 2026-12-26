// Lịch sử nghe và nghệ sĩ trong kho nhạc. Xử lý dữ liệu thuần, chỉ lưu trên máy.
import { isTrack } from './lib.js';

const UNKNOWN = /^(nhạc của tôi|không rõ|unknown( artist)?|various( artists)?|va|v\/a|v\.a\.?)$/i;
export const isArtist = (name) => typeof name === 'string' && name.trim() !== '' && !UNKNOWN.test(name.trim());
const id = (name) => name.trim().toLowerCase();

/** Mỗi mục: { track, count, first, last }, mốc thời gian tính bằng mili giây. */
export function parseHistory(text) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  return Array.isArray(data) ? data.filter((h) => isTrack(h?.track) && [h.count, h.first, h.last].every(Number.isFinite)) : [];
}
const MAX = 500;
export function addPlay(history, track, now) {
  const old = history.find((h) => h.track.key === track.key);
  const entry = { track, count: (old?.count ?? 0) + 1, first: old?.first ?? now, last: now };
  return [entry, ...history.filter((h) => h !== old)].slice(0, MAX); // quá dài thì bỏ bài lâu nhất không nghe
}
const byCount = (a, b) => b.count - a.count || b.last - a.last;
export const mostPlayed = (history) => [...history].sort(byCount).map((h) => h.track);

/** Gộp lịch sử theo nghệ sĩ: { name, track, count, first, last }, nghe nhiều đứng trước. */
export function artistStats(history) {
  const found = new Map();
  for (const { track, count, first, last } of history) {
    if (!isArtist(track.artist)) continue;
    const old = found.get(id(track.artist));
    if (!old) found.set(id(track.artist), { name: track.artist, track, count, first, last });
    else Object.assign(old, { count: old.count + count, first: Math.min(old.first, first), last: Math.max(old.last, last) });
  }
  return [...found.values()].sort(byCount);
}
/** Nghệ sĩ nghe lần đầu trong tháng của ngày đã cho. */
export function newThisMonth(stats, date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  return stats.filter((s) => s.first >= start);
}

/** Nghệ sĩ có trong kho: { name, tracks }, nhiều bài đứng trước. Bài trùng chỉ tính một lần. */
export function artistsOf(tracks) {
  const found = new Map();
  for (const track of new Map(tracks.map((t) => [t.key, t])).values()) {
    if (!isArtist(track.artist)) continue;
    if (!found.has(id(track.artist))) found.set(id(track.artist), { name: track.artist, tracks: [] });
    found.get(id(track.artist)).tracks.push(track);
  }
  return [...found.values()].sort((a, b) => b.tracks.length - a.tracks.length || a.name.localeCompare(b.name, 'vi'));
}
export const tracksOf = (tracks, name) => artistsOf(tracks).find((a) => id(a.name) === id(name))?.tracks ?? [];
