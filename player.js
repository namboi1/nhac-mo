// Trình phát: hàng đợi bài hát phát qua một thẻ <audio> tại mỗi thời điểm.
// iOS chỉ cho tự chuyển bài khi khóa máy nếu dùng lại đúng thẻ đã được người dùng bấm phát,
// nên địa chỉ của mọi bài phải có sẵn trong hàng đợi trước khi bài hiện tại kết thúc.

export function createPlayer(element, { onChange, onError, getUrl = (t) => t.url, getCover, onStart, onTime }) {
  let audio;
  const wired = new Set();
  let queue = [];
  let index = -1;
  let failures = 0;

  const current = () => queue[index];
  const hasNext = () => index + 1 < queue.length;

  function load(i) {
    index = i;
    const track = current();
    const url = getUrl(track);
    if (!url) { fail(); return; }
    audio.src = url;
    start();
    showMetadata();
    onChange();
  }

  function showMetadata() {
    if (!('mediaSession' in navigator)) return;
    const track = current();
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title, artist: track.artist, album: track.album,
      artwork: getCover ? [{ src: getCover(track) }] : [],
    });
  }

  function start() {
    onStart?.();
    // Lỗi tải bài đã được sự kiện "error" xử lý; ở đây chỉ báo khi trình duyệt chặn phát.
    audio.play().catch((e) => { if (e.name === 'NotAllowedError') onError('Bấm nút phát để nghe tiếp'); });
  }

  function fail() {
    failures += 1;
    // Dừng sau 3 lỗi liên tiếp để không chạy hết danh sách khi mất mạng.
    if (hasNext() && failures < 3) { onError('Không phát được bài này, chuyển sang bài tiếp'); load(index + 1); }
    else { audio.pause(); onError('Không phát được. Kiểm tra mạng hoặc file rồi thử lại.'); onChange(); }
  }

  const api = {
    current, hasNext,
    playing: () => !audio.paused,
    time: () => audio.currentTime,
    duration: () => (Number.isFinite(audio.duration) ? audio.duration : current()?.length || 0),
    play(tracks, i) { queue = [...tracks]; failures = 0; load(i); },
    /** Cập nhật tên, ảnh của một bài trong hàng đợi mà không ngắt nhạc. */
    update(track) {
      queue = queue.map((t) => (t.key === track.key ? track : t));
      if (current()?.key === track.key) { showMetadata(); onChange(); }
    },
    /** Chuyển sang thẻ <audio> khác, giữ nguyên bài và vị trí đang nghe. */
    switchTo(el) {
      if (el === audio) return;
      const old = audio;
      wire(el);
      audio = el;
      if (!old?.src) return;
      const { src, currentTime, paused } = old;
      old.pause();
      el.src = src;
      el.addEventListener('loadedmetadata', () => { if (audio === el && el.src === src) el.currentTime = currentTime; }, { once: true });
      old.removeAttribute('src');
      old.load();
      if (!paused) start();
      onChange();
    },
    toggle() {
      if (!current()) return;
      if (!audio.paused) audio.pause();
      else if (audio.error) load(index);
      else start();
    },
    next() { if (hasNext()) load(index + 1); },
    prev() { if (audio.currentTime > 3 || index <= 0) audio.currentTime = 0; else load(index - 1); },
    seek(t) { if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(Math.max(t, 0), audio.duration); },
  };

  function wire(el) {
    if (wired.has(el)) return;
    wired.add(el);
    // Bỏ qua sự kiện của thẻ không còn dùng.
    const on = (name, fn) => el.addEventListener(name, () => { if (el === audio) fn(); });
    on('ended', api.next);
    on('playing', () => { failures = 0; onChange(); });
    on('error', () => { if (current()) fail(); });
    if (onTime) on('timeupdate', onTime);
    for (const name of ['play', 'pause', 'loadedmetadata']) on(name, onChange);
  }
  api.switchTo(element);

  if ('mediaSession' in navigator) {
    const handlers = {
      play: start, pause: () => audio.pause(),
      previoustrack: api.prev, nexttrack: api.next,
      seekto: (d) => api.seek(d.seekTime),
    };
    for (const [name, fn] of Object.entries(handlers)) {
      try { navigator.mediaSession.setActionHandler(name, fn); } catch { /* máy không hỗ trợ nút này */ }
    }
  }
  return api;
}
