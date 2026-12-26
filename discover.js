// Chọn nhạc cho màn hình Khám phá: 30 bài đổi mỗi ngày, lấy từ các album được nghe nhiều.
import { buildSearchUrl, parseSearch, parseAlbum, parseTracks, shuffled } from './lib.js';

export const DAILY_SIZE = 30;
const PER_ALBUM = 3; // để một ngày có nhiều nghệ sĩ
const ALBUMS = 14; // dư ra vài album phòng khi có album lỗi
const PAGES = 20; // chọn trong khoảng 480 album được nghe nhiều nhất
const ENOUGH = 15; // ít hơn mức này thì vẫn nghe được nhưng không lưu, để lần sau thử lại

/** Ngày theo giờ trên máy, dạng "2026-12-26". */
export const dayKey = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** Số ngẫu nhiên lặp lại được: cùng một ngày thì ra cùng một bộ (FNV-1a rồi mulberry32). */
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

/** Lấy vài bài mỗi album, ưu tiên bài dài từ 1 đến 15 phút, rồi trộn lên. */
export function pickTracks(albums, random, size = DAILY_SIZE) {
  const songs = albums.flatMap(({ tracks }) => {
    const usual = tracks.filter((t) => t.length >= 60 && t.length <= 900);
    return shuffled(usual.length ? usual : tracks, random).slice(0, PER_ALBUM);
  });
  return shuffled(songs, random).slice(0, size);
}

/** Đọc bộ bài đã lưu. Trả về null nếu hỏng hoặc trống. */
export function parseDaily(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  const tracks = parseTracks(JSON.stringify(data?.tracks ?? null));
  return typeof data?.day === 'string' && tracks.length ? { day: data.day, tracks } : null;
}

/** Tạo bộ bài của một ngày. getJson(url) trả về dữ liệu JSON. */
export async function makeDaily(day, getJson, { albums: count = ALBUMS, size = DAILY_SIZE } = {}) {
  const random = seededRandom(day);
  const { albums } = parseSearch(await getJson(buildSearchUrl('', 1 + Math.floor(random() * PAGES))));
  const chosen = shuffled(albums, random).slice(0, count);
  const results = await Promise.allSettled(chosen.map(async ({ id }) =>
    parseAlbum(await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`))));
  const tracks = pickTracks(results.filter((r) => r.status === 'fulfilled').map((r) => r.value), random, size);
  if (!tracks.length) throw results.find((r) => r.status === 'rejected')?.reason ?? new Error('Hôm nay chưa chọn được bài nào');
  return { day, tracks, complete: tracks.length >= ENOUGH };
}
