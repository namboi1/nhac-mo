// Nhạc của tôi: lưu file người dùng chọn vào IndexedDB, không gửi đi đâu.
// Danh sách được giữ sẵn trong bộ nhớ (Blob chỉ là tham chiếu tới file trên đĩa)
// để trình phát lấy được bài tiếp theo ngay lập tức, kể cả khi đang khóa máy.
import { readTags } from './tags.js';
import { LOCAL_PREFIX, isAudioFile, audioType, parseFileName } from './lib.js';

let items = [];
let dbPromise;
let lastUrl;
const coverUrls = new Map();

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function open() {
  if (!dbPromise) {
    const request = indexedDB.open('nhac-mo', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'key' });
    dbPromise = done(request);
    dbPromise.catch(() => { dbPromise = undefined; });
  }
  return dbPromise;
}

/** Chờ cả giao dịch hoàn tất: chỉ khi đó dữ liệu mới thật sự nằm trên đĩa. */
async function write(action) {
  const tx = (await open()).transaction('files', 'readwrite');
  const finished = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
  action(tx.objectStore('files'));
  return finished;
}

const toTrack = ({ key, title, artist, album, length = 0, added = 0 }) => ({ key, title, artist, album: album || 'Nhạc của tôi', length, added });
export const localTracks = () => items.map(toTrack);

export async function loadLocal() {
  const all = await done((await open()).transaction('files').objectStore('files').getAll());
  items = all;
  sortItems();
}
const sortItems = () => items.sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }));

/** Thêm từng file. Trả về số bài đã thêm, trùng, sai loại và lỗi nếu phải dừng giữa chừng. */
export async function addFiles(files, onProgress) {
  const result = { added: 0, duplicate: 0, unsupported: 0, error: null };
  for (const [n, file] of [...files].entries()) {
    onProgress?.(n + 1, files.length);
    if (!isAudioFile(file)) { result.unsupported += 1; continue; }
    if (items.some((i) => i.fileName === file.name && i.size === file.size)) { result.duplicate += 1; continue; }
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const blob = new Blob([file], { type: audioType(file) });
    const item = {
      key: LOCAL_PREFIX + id, ...fromTags(parseFileName(file.name), await readTags(blob)),
      fileName: file.name, size: file.size, blob, added: Date.now(), scanned: true,
    };
    try { await write((store) => store.put(item)); } catch (e) { result.error = e; break; }
    items.push(item);
    result.added += 1;
  }
  // Đọc lại để dùng bản nằm trên đĩa thay vì bản người dùng vừa chọn.
  if (result.added) {
    await loadLocal();
    navigator.storage?.persist?.().catch(() => {});
  }
  return result;
}

/** Ghép tên lấy từ tên file với thông tin trong file; thông tin trong file được ưu tiên. */
const fromTags = (named, tags) => ({
  title: tags.title || named.title, artist: tags.artist || named.artist, album: tags.album, length: tags.length, cover: tags.cover,
});

/** Số bài thêm từ trước khi app biết đọc thông tin trong file. */
export const unscanned = () => items.filter((i) => !i.scanned).length;
/** Đọc thông tin cho các bài cũ. Tên, ca sĩ, ảnh người dùng đã sửa thì giữ nguyên. Trả về các bài sau khi đọc. */
export async function scanOld(onProgress) {
  const old = items.filter((i) => !i.scanned);
  const out = [];
  for (const [n, { key, fileName, blob }] of old.entries()) {
    onProgress?.(n + 1, old.length);
    const named = parseFileName(fileName);
    const best = fromTags(named, await readTags(blob));
    const item = items.find((i) => i.key === key); // có thể vừa bị sửa hoặc xóa trong lúc đọc
    if (!item) continue;
    const fresh = {
      ...item, scanned: true, album: best.album, length: best.length, cover: item.cover ?? best.cover,
      title: item.title === named.title ? best.title : item.title, artist: item.artist === named.artist ? best.artist : item.artist,
    };
    await write((store) => store.put(fresh));
    items = items.map((i) => (i.key === item.key ? fresh : i));
    forgetCover(item.key);
    out.push(toTrack(fresh));
  }
  sortItems();
  return out;
}

export async function removeLocal(key) {
  await write((store) => store.delete(key));
  items = items.filter((i) => i.key !== key);
  forgetCover(key);
}

/** Đổi tên bài, nghệ sĩ hoặc ảnh. cover: Blob là ảnh mới, null là bỏ ảnh. Trả về bài sau khi sửa. */
export async function updateLocal(key, { title, artist, cover }) {
  const old = items.find((i) => i.key === key);
  if (!old) throw new Error('Bài này không còn trên máy');
  const item = { ...old, title, artist, cover };
  await write((store) => store.put(item));
  items = items.map((i) => (i.key === key ? item : i));
  sortItems();
  forgetCover(key);
  return toTrack(item);
}

export const localCover = (key) => items.find((i) => i.key === key)?.cover ?? null;

function forgetCover(key) {
  if (coverUrls.has(key)) URL.revokeObjectURL(coverUrls.get(key));
  coverUrls.delete(key);
}

/** Địa chỉ ảnh đại diện, hoặc null nếu bài chưa có ảnh riêng. */
export function localCoverUrl(key) {
  const blob = localCover(key);
  if (!blob) return null;
  if (!coverUrls.has(key)) coverUrls.set(key, URL.createObjectURL(blob));
  return coverUrls.get(key);
}

/** Địa chỉ để phát. Trả về null nếu file không còn trên máy. */
export function localUrl(key) {
  const item = items.find((i) => i.key === key);
  if (!item) return null;
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(item.blob);
  return lastUrl;
}
