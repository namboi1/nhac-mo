// Giữ lại giao diện để app mở được khi mất mạng. Nhạc trên máy nghe được, YouTube cần mạng.
const CACHE = 'nhac-mo-v13';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'player.js', 'lib.js', 'discover.js', 'history.js', 'tags.js', 'youtube.js', 'youtube-player.js', 'vendor/music-metadata.js', 'local.js', 'image.js', 'gestures.js', 'equalizer.js', 'manifest.webmanifest', 'sky.svg', 'dial.svg', 'frame.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('nhac-mo-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));
// Mạng chập chờn có thể treo rất lâu mà không báo lỗi, nên chỉ chờ chừng này nếu đã có bản lưu.
const WAIT = 3000;
const offlinePages = new Set(); // trang mở bằng bản lưu thì các file đi kèm cũng lấy bản lưu, cho khớp phiên bản

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(answer(e));
});

async function answer(e) {
  const saved = await caches.match(e.request, { ignoreSearch: true });
  if (saved && offlinePages.has(e.clientId)) return saved;
  // Hỏi máy chủ bản mới trước để các file không bị lệch phiên bản.
  const abort = new AbortController();
  const timer = saved && setTimeout(() => abort.abort(), WAIT);
  try {
    const res = await fetch(e.request, { cache: 'no-cache', signal: abort.signal });
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  } catch {
    if (saved && e.resultingClientId) offlinePages.add(e.resultingClientId);
    return saved ?? Response.error();
  } finally { clearTimeout(timer); }
}
