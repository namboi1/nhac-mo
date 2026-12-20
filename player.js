// Trình phát: một thẻ <audio> duy nhất cùng hàng đợi bài hát.
// iOS chỉ cho tự chuyển bài khi khóa máy nếu dùng lại đúng thẻ đã được người dùng bấm phát,
// nên địa chỉ của mọi bài phải có sẵn trong hàng đợi trước khi bài hiện tại kết thúc.

export function createPlayer(audio, { onChange, onError, getUrl = (t) => t.url, getCover }) {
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
    duration: () => (Number.isFinite(audio.duration) ? audio.duration : current()?.length || 0),
    play(tracks, i) { queue = [...tracks]; failures = 0; load(i); },
    /** Cập nhật tên, ảnh của một bài trong hàng đợi mà không ngắt nhạc. */
    update(track) {
      queue = queue.map((t) => (t.key === track.key ? track : t));
      if (current()?.key === track.key) { showMetadata(); onChange(); }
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

  audio.addEventListener('ended', api.next);
  audio.addEventListener('playing', () => { failures = 0; onChange(); });
  audio.addEventListener('error', () => { if (current()) fail(); });
  for (const name of ['play', 'pause', 'loadedmetadata']) audio.addEventListener(name, onChange);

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
