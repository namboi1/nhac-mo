// Nghệ sĩ: danh sách theo dõi, lịch sử nghe và xếp hạng. Xử lý dữ liệu thuần, chỉ lưu trên máy.
const UNKNOWN = /^(không rõ tác giả|unknown( artist)?|various( artists)?|va|v\/a|v\.a\.?)$/i;
export const isArtist = (name) => typeof name === 'string' && name.trim() !== '' && !UNKNOWN.test(name.trim());
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const read = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** Đọc danh sách nghệ sĩ đang theo dõi. albumId dùng để lấy ảnh. */
export function parseArtists(text) {
  const data = read(text);
  return Array.isArray(data) ? data.filter((a) => isArtist(a?.name) && typeof a.albumId === 'string') : [];
}
export const isFollowed = (list, name) => list.some((a) => same(a.name, name));
export const toggleArtist = (list, artist) =>
  (isFollowed(list, artist.name) ? list.filter((a) => !same(a.name, artist.name)) : [artist, ...list]);

/** Lịch sử nghe theo nghệ sĩ: { name, albumId, count, first, last }, mốc thời gian tính bằng mili giây. */
export function parsePlays(text) {
  const data = read(text);
  return Array.isArray(data) ? data.filter((p) => isArtist(p?.name) && typeof p.albumId === 'string'
    && [p.count, p.first, p.last].every(Number.isFinite)) : [];
}
const MAX_PLAYS = 300;
export function addPlay(plays, track, now) {
  if (!isArtist(track.artist) || !track.albumId) return plays;
  const old = plays.find((p) => same(p.name, track.artist));
  const entry = { name: track.artist, albumId: track.albumId, count: (old?.count ?? 0) + 1, first: old?.first ?? now, last: now };
  return [entry, ...plays.filter((p) => p !== old)].slice(0, MAX_PLAYS); // mới nghe đứng trước, quá dài thì bỏ người lâu nhất
}
export const mostPlayed = (plays) => [...plays].sort((a, b) => b.count - a.count || b.last - a.last);
/** Nghệ sĩ nghe lần đầu trong tháng của ngày đã cho. */
export function newThisMonth(plays, date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  return plays.filter((p) => p.first >= start);
}

/** Danh sách nghệ sĩ từ kết quả tìm album, giữ thứ tự và bỏ trùng. */
export function artistsOf(albums) {
  const out = [];
  for (const { artist, id } of albums) if (isArtist(artist) && !isFollowed(out, artist)) out.push({ name: artist, albumId: id });
  return out;
}
