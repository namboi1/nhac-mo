// Nhạc của tôi: lưu file người dùng chọn vào IndexedDB, không gửi đi đâu.
// Danh sách được giữ sẵn trong bộ nhớ (Blob chỉ là tham chiếu tới file trên đĩa)
// để trình phát lấy được bài tiếp theo ngay lập tức, kể cả khi đang khóa máy.
import { LOCAL_PREFIX, isAudioFile, audioType, parseFileName } from './lib.js';

let items = [];
let dbPromise;
let lastUrl;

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

const toTrack = ({ key, title, artist }) => ({ key, title, artist, album: 'Nhạc của tôi', length: 0 });
export const localTracks = () => items.map(toTrack);

export async function loadLocal() {
  const all = await done((await open()).transaction('files').objectStore('files').getAll());
  items = all.sort((a, b) => a.title.localeCompare(b.title, 'vi', { numeric: true }));
}

/** Thêm từng file. Trả về số bài đã thêm, trùng, sai loại và lỗi nếu phải dừng giữa chừng. */
export async function addFiles(files) {
  const result = { added: 0, duplicate: 0, unsupported: 0, error: null };
  for (const file of files) {
    if (!isAudioFile(file)) { result.unsupported += 1; continue; }
    if (items.some((i) => i.fileName === file.name && i.size === file.size)) { result.duplicate += 1; continue; }
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const item = {
      key: LOCAL_PREFIX + id, ...parseFileName(file.name),
      fileName: file.name, size: file.size, blob: new Blob([file], { type: audioType(file) }),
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

export async function removeLocal(key) {
  await write((store) => store.delete(key));
  items = items.filter((i) => i.key !== key);
}

/** Địa chỉ để phát. Trả về null nếu file không còn trên máy. */
export function localUrl(key) {
  const item = items.find((i) => i.key === key);
  if (!item) return null;
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(item.blob);
  return lastUrl;
}
