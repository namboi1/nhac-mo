// Tìm nhạc trên YouTube bằng YouTube Data API v3, dùng khóa API của chính người dùng.
// Mỗi ngày Google cho khoảng 100 lần tìm miễn phí, nên kết quả được lưu tạm để đỡ tốn lượt.
const API = 'https://www.googleapis.com/youtube/v3';
const PREFIX = 'yt:';
const MUSIC = '10'; // mã thể loại Âm nhạc của YouTube
const CACHE_TIME = 12 * 3600 * 1000;
const CACHE_SIZE = 20;
/** YouTube không cho giữ thông tin video quá 30 ngày mà không cập nhật lại. */
export const REFRESH_AFTER = 25 * 24 * 3600 * 1000;
export const UNTITLED = 'Video YouTube';

export const isYoutube = (track) => /^yt:[\w-]{11}$/.test(track?.key ?? '');
export const videoId = (track) => track.key.slice(PREFIX.length);
export const youtubeCover = (track) => `https://i.ytimg.com/vi/${videoId(track)}/mqdefault.jpg`;
export const youtubePage = (track) => `https://www.youtube.com/watch?v=${videoId(track)}`;

/** Lấy mã video từ liên kết YouTube. Trả về null nếu không phải. */
export function parseVideoId(text) {
  let url;
  try { url = new URL(text.trim()); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1)
    : host === 'youtube.com' ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] : null;
  return /^[\w-]{11}$/.test(id ?? '') ? id : null;
}

/** "PT1H2M3S" thành giây. */
export function parseIsoDuration(text) {
  const m = String(text ?? '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? m.slice(1).reduce((sum, n, i) => sum + Number(n ?? 0) * [86400, 3600, 60, 1][i], 0) : 0;
}

export const youtubeTrack = (id, { title, artist, length = 0, saved = 0 } = {}) =>
  ({ key: PREFIX + id, title: title || UNTITLED, artist: (artist || 'YouTube').replace(/ - Topic$/, ''), album: 'YouTube', length, saved });

const parseVideos = (json, now) => (json.items ?? []).filter((v) => v.status?.embeddable !== false && v.snippet?.liveBroadcastContent !== 'live')
  .map((v) => youtubeTrack(v.id, {
    title: v.snippet?.title, artist: v.snippet?.channelTitle, length: parseIsoDuration(v.contentDetails?.duration), saved: now,
  })).filter(isYoutube);

function explainError(status, json) {
  const reasons = [...(json?.error?.errors ?? []), ...(json?.error?.details ?? [])].map((e) => e.reason).join(' ');
  if (/quota|rateLimit/i.test(reasons)) return 'Hôm nay đã hết lượt tìm YouTube, mai dùng lại được';
  if (/REFERRER|ipRefererBlocked/i.test(reasons)) return 'Khóa API chưa cho phép địa chỉ của app này';
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reasons)) return 'Khóa này chưa bật YouTube Data API v3';
  if (/keyInvalid|API_KEY_INVALID/i.test(reasons)) return 'Khóa API không đúng';
  return `YouTube báo lỗi ${status}`;
}

/** storage: { read(), write(value) } để lưu tạm kết quả giữa các lần mở app. */
export function createYoutubeApi({ getKey, fetch = (...a) => globalThis.fetch(...a), storage, now = Date.now }) {
  async function call(path, params, key = getKey()) {
    const res = await fetch(`${API}/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(20000) });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) throw new Error(explainError(res.status, json));
    return json;
  }
  async function cached(name, make) {
    const entries = (storage?.read() ?? []).filter((e) => now() - e.at < CACHE_TIME);
    const hit = entries.find((e) => e.name === name);
    if (hit) return hit.tracks.filter(isYoutube);
    const tracks = await make();
    storage?.write([{ name, at: now(), tracks }, ...entries].slice(0, CACHE_SIZE));
    return tracks;
  }
  const videos = async (ids) => (ids.length
    ? parseVideos(await call('videos', { part: 'snippet,contentDetails,status', id: ids.slice(0, 50).join(','), maxResults: 50 }), now()) : []);
  const popular = async (key) => parseVideos(await call('videos', {
    part: 'snippet,contentDetails,status', chart: 'mostPopular', regionCode: 'VN', videoCategoryId: MUSIC, maxResults: 30,
  }, key), now());
  return {
    videos,
    popular: () => cached('popular', () => popular()),
    /** Thử một khóa mới. Lỗi nếu khóa không dùng được. */
    check: (key) => popular(key),
    search: (text) => cached(`search ${text.trim().toLowerCase()}`, async () => {
      const found = await call('search', {
        part: 'id', type: 'video', q: text, videoCategoryId: MUSIC, videoEmbeddable: 'true', regionCode: 'VN', relevanceLanguage: 'vi', maxResults: 25,
      });
      const ids = (found.items ?? []).map((i) => i.id?.videoId).filter(Boolean);
      const tracks = await videos(ids);
      return ids.map((id) => tracks.find((t) => videoId(t) === id)).filter(Boolean); // giữ thứ tự của kết quả tìm
    }),
  };
}
