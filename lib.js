// Xử lý dữ liệu thuần: không đụng tới giao diện nên kiểm thử được bằng Node.

const ARCHIVE = 'https://archive.org';
export const PAGE_SIZE = 24;

const first = (v) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Bỏ các ký tự có nghĩa đặc biệt trong cú pháp tìm kiếm của Internet Archive. */
export function cleanQuery(text) {
  return text
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\b(AND|OR|NOT|TO)\b/g, (w) => w.toLowerCase())
    .trim()
    .replace(/\s+/g, ' ');
}

/** Tìm trong tên, nghệ sĩ và thể loại; byArtist: chỉ tìm đúng tên nghệ sĩ. */
export function buildSearchUrl(text, page = 1, { byArtist = false } = {}) {
  const words = cleanQuery(text);
  let q = 'collection:netlabels AND mediatype:audio AND licenseurl:*creativecommons*';
  if (words && byArtist) q += ` AND creator:"${words}"`;
  else if (words) q += ` AND (title:(${words}) OR creator:(${words}) OR subject:(${words}))`;
  const params = new URLSearchParams({ q, rows: PAGE_SIZE, page, output: 'json' });
  for (const field of ['identifier', 'title', 'creator', 'licenseurl']) params.append('fl[]', field);
  params.append('sort[]', 'downloads desc');
  return `${ARCHIVE}/advancedsearch.php?${params}`;
}

/** Đổi địa chỉ giấy phép thành tên dễ đọc. Trả về null nếu không phải Creative Commons. */
export function parseLicense(value) {
  const match = String(first(value)).match(
    /^https?:\/\/(?:www\.)?creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)(?:\/(\d\.\d))?/i);
  if (!match) return null;
  const [, kind, rawCode, version] = match;
  const code = rawCode.toLowerCase();
  const url = String(first(value)).replace(/^http:/i, 'https:');
  if (kind.toLowerCase() === 'publicdomain') {
    return { name: code === 'zero' ? 'CC0' : 'Phạm vi công cộng', url };
  }
  return { name: `CC ${code.toUpperCase()}${version ? ` ${version}` : ''}`, url };
}

export const coverUrl = (id) => `${ARCHIVE}/services/img/${encodeURIComponent(id)}`;
export const pageUrl = (id) => `${ARCHIVE}/details/${encodeURIComponent(id)}`;

export function parseSearch(json) {
  const docs = json?.response?.docs;
  if (!Array.isArray(docs)) throw new Error('Kết quả tìm kiếm không đúng định dạng');
  return {
    total: json.response.numFound ?? docs.length,
    albums: docs
      .map((d) => ({
        id: d.identifier,
        title: String(first(d.title) || d.identifier),
        artist: String(first(d.creator) || 'Không rõ tác giả'),
        license: parseLicense(d.licenseurl),
      }))
      .filter((a) => a.id && a.license),
  };
}

/** Độ dài có thể là "233.43" giây hoặc "3:53". */
export function parseLength(value) {
  const parts = String(value ?? '').split(':').map(Number);
  if (!value || parts.some(Number.isNaN)) return 0;
  return parts.reduce((sum, n) => sum * 60 + n, 0);
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const quality = (format) => (/64Kbps/i.test(format) ? 1 : /VBR/i.test(format) ? 3 : 2);

export function parseAlbum(json) {
  const meta = json?.metadata;
  if (!meta) throw new Error('Không tìm thấy album này');
  const id = String(first(meta.identifier));
  const license = parseLicense(meta.licenseurl);
  if (!license) throw new Error('Album này không có giấy phép Creative Commons rõ ràng');
  const artist = String(first(meta.creator) || 'Không rõ tác giả');
  const title = String(first(meta.title) || id);

  // Cùng một bài thường có nhiều bản MP3, chỉ giữ bản tốt nhất.
  const best = new Map();
  for (const file of json.files ?? []) {
    if (!/mp3$/i.test(file.name ?? '') || !/mp3/i.test(file.format ?? '')) continue;
    if (String(file.private) === 'true') continue;
    const key = file.name.replace(/(_64kb|_vbr)?\.mp3$/i, '');
    const current = best.get(key);
    if (!current || quality(file.format) > quality(current.format)) best.set(key, file);
  }

  const tracks = [...best.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([key, file]) => ({
      key: `${id}/${file.name}`,
      url: `${ARCHIVE}/download/${encodeURIComponent(id)}/${file.name.split('/').map(encodeURIComponent).join('/')}`,
      title: String(first(file.title) || key.split('/').pop().replace(/_/g, ' ')),
      artist: String(first(file.artist) || first(file.creator) || artist),
      length: parseLength(file.length),
      albumId: id,
      album: title,
      license,
    }));
  // Album không ghi tác giả: dùng tên nghệ sĩ nếu mọi bài đều cùng một người.
  const names = new Set(tracks.map((t) => t.artist));
  const albumArtist = !first(meta.creator) && names.size === 1 ? [...names][0] : artist;
  return { id, title, artist: albumArtist, license, tracks };
}

// ---------- Chỉnh âm ----------
export const EQ_BANDS = ['bass', 'mid', 'treble'];
export const EQ_MAX = 12;
export const EQ_PRESETS = [
  ['Gốc', { bass: 0, mid: 0, treble: 0 }],
  ['Nhiều bass', { bass: 6, mid: 0, treble: 0 }],
  ['Rõ giọng hát', { bass: -2, mid: 4, treble: 1 }],
  ['Nghe đêm', { bass: -6, mid: 0, treble: -3 }],
];

/** Đọc thiết lập đã lưu; giá trị hỏng trở về mức gốc và tắt. */
export function parseEq(text) {
  let data;
  try { data = JSON.parse(text); } catch { /* dùng mặc định */ }
  const eq = { on: data?.on === true };
  for (const band of EQ_BANDS) {
    const value = Number(data?.[band]);
    eq[band] = Number.isFinite(value) ? Math.min(Math.max(value, -EQ_MAX), EQ_MAX) : 0;
  }
  return eq;
}

/** Mức giảm âm lượng (dB) bù cho dải được tăng nhiều nhất, để không vỡ tiếng. */
export const eqPreamp = (eq) => 0 - Math.max(0, ...EQ_BANDS.map((band) => eq[band]));

// ---------- File nhạc trên máy ----------
export const LOCAL_PREFIX = 'local:';
export const isLocal = (track) => Boolean(track?.key?.startsWith(LOCAL_PREFIX));

const AUDIO_TYPES = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac',
};
const extension = (name) => name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() ?? '';
export const isAudioFile = (file) => extension(file.name) in AUDIO_TYPES || /^audio\//.test(file.type ?? '');
export const audioType = (file) => AUDIO_TYPES[extension(file.name)] ?? file.type;

/** "01. Ca sĩ - Tên bài.mp3" thành nghệ sĩ và tên bài. */
export function parseFileName(name) {
  const base = name.normalize('NFC').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').trim();
  const clean = base.replace(/^\d{1,3}(?:\s*[.)-]\s*|\s+)(?=\S)/, '') || base;
  const [artist, ...rest] = clean.split(/\s+[-–]\s+/);
  return rest.length
    ? { artist: artist.trim(), title: rest.join(' - ').trim() }
    : { artist: 'Nhạc của tôi', title: clean || 'Không tên' };
}

// ---------- Mốc trong bài ----------
/** Xếp theo thời gian; hai mốc cùng một giây thì giữ mốc thêm sau. */
export function mergeMarks(...lists) {
  const bySecond = new Map();
  for (const mark of lists.flat()) bySecond.set(Math.floor(mark.time), mark);
  return [...bySecond.values()].sort((a, b) => a.time - b.time);
}

/** Đọc "1:02:03" hoặc "12:30" thành giây. Trả về null nếu sai. */
export function parseClock(text) {
  const match = text.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/);
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

/** Đọc danh sách mỗi dòng một mốc, ví dụ "1. 12:30 - Tên bài". Dòng không có thời gian bị bỏ qua. */
export function parseMarkList(text) {
  const clock = /(?<![\d:])(?:\d{1,2}:)?\d{1,3}:[0-5]\d(?![\d:])/g;
  const edges = /^[\s\-–—|.,:;()[\]]+|[\s\-–—|,:;([]+$/g;
  const marks = [];
  for (const line of text.split(/\r?\n/)) {
    const times = line.match(clock);
    if (!times) continue;
    const title = line.replace(clock, ' ').replace(/[([]\s*[-–—]?\s*[)\]]/g, ' ').replace(edges, '')
      .replace(/^\d{1,3}[.)]\s*/, '').replace(edges, '').replace(/\s+/g, ' ');
    marks.push({ time: parseClock(times[0]), title: title.slice(0, 200) || `Mốc ${marks.length + 1}` });
  }
  return mergeMarks(marks);
}

/** Vị trí của mốc đang phát, -1 nếu chưa tới mốc đầu tiên. */
export const markIndexAt = (marks, time) => marks.findLastIndex((m) => m.time <= time + 0.3);

export function parseMarks(text) {
  const out = {};
  let data;
  try { data = JSON.parse(text); } catch { return out; }
  for (const [key, list] of Object.entries(data ?? {})) {
    if (!Array.isArray(list)) continue;
    const marks = list.filter((m) => Number.isFinite(m?.time) && m.time >= 0 && typeof m.title === 'string');
    if (marks.length) out[key] = mergeMarks(marks);
  }
  return out;
}

// ---------- Nghe tiếp, trộn bài, lặp lại ----------
/** Trộn ngẫu nhiên (Fisher-Yates), không đổi danh sách gốc. */
export function shuffled(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const REPEATS = ['off', 'all', 'one'];
export function parseMode(text) {
  let data;
  try { data = JSON.parse(text); } catch { /* dùng mặc định */ }
  return { shuffle: data?.shuffle === true, repeat: REPEATS.includes(data?.repeat) ? data.repeat : 'off' };
}

const isTrack = (t) => Boolean(t?.key && t.title && (isLocal(t) || t.url?.startsWith(`${ARCHIVE}/`)));

/** Đọc một danh sách bài đã lưu, bỏ bài hỏng. */
export function parseTracks(text) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  return Array.isArray(data) ? data.filter(isTrack) : [];
}

/** Ghép hàng đợi và vị trí đã lưu. Trả về null nếu không có gì dùng được. */
export function parseSession(queueText, positionText, exists = () => true) {
  let saved;
  let position;
  try { saved = JSON.parse(queueText); } catch { return null; }
  try { position = JSON.parse(positionText); } catch { /* nghe từ đầu bài */ }
  if (!Array.isArray(saved?.tracks) || !Array.isArray(saved.order)) return null;
  const usable = (t) => isTrack(t) && exists(t);
  const current = saved.tracks[saved.order[saved.index]];
  if (!usable(current)) return null;
  const tracks = saved.tracks.filter(usable);
  // Bỏ bài đã mất và số lặp lại, rồi đổi sang vị trí trong danh sách mới.
  const order = [...new Set(saved.order)].map((n) => tracks.indexOf(saved.tracks[n])).filter((n) => n >= 0);
  const number = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  const same = position?.key === current.key;
  const duration = same ? number(position.duration) : 0;
  const time = same ? number(position.time) : 0;
  return {
    tracks, order, index: order.indexOf(tracks.indexOf(current)), duration,
    time: duration && time > duration - 5 ? 0 : time, // đã nghe hết thì bắt đầu lại
  };
}

/** Đọc danh sách phát đã lưu, bỏ qua dữ liệu hỏng. */
export function parsePlaylists(text) {
  try {
    const data = JSON.parse(text);
    if (!Array.isArray(data)) return [];
    return data
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.tracks))
      .map((p) => ({ ...p, tracks: p.tracks.filter(isTrack) }));
  } catch {
    return [];
  }
}
