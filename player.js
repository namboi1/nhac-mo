// Trình phát: hàng đợi bài hát phát qua một thẻ <audio> tại mỗi thời điểm.
// iOS chỉ cho tự chuyển bài khi khóa máy nếu dùng lại đúng thẻ đã được người dùng bấm phát,
// nên địa chỉ của mọi bài phải có sẵn trong hàng đợi trước khi bài hiện tại kết thúc.
import { shuffled, markIndexAt } from './lib.js';

const SKIP = 15;

export function createPlayer(element, {
  onChange, onError, getUrl = (t) => t.url, getCover, getMarks = () => [], onStart, onTime, onQueue,
  mode = { shuffle: false, repeat: 'off' },
}) {
  let audio;
  const wired = new Set();
  let original = []; // thứ tự gốc của danh sách
  let queue = []; // thứ tự phát, khác thứ tự gốc khi đang trộn bài
  let index = -1;
  let failures = 0;
  let pending = null; // { time, duration }: vị trí cần tới khi bài tải xong

  const current = () => queue[index];
  const nextIndex = () => (index + 1 < queue.length ? index + 1 : mode.repeat === 'all' && queue.length ? 0 : -1);
  const hasNext = () => nextIndex() >= 0;

  let shownMark = -1;
  const marks = () => (current() ? getMarks(current()) : []);
  const markIndex = () => markIndexAt(marks(), api.time());
  const nextMark = () => marks().find((m) => m.time > api.time() + 0.5);

  function load(i, time = 0) {
    const duration = i === index ? api.duration() : 0;
    index = i;
    pending = time > 0 ? { time, duration } : null;
    const track = current();
    const url = getUrl(track);
    if (!url) { fail(); return; }
    audio.src = url;
    start();
    shownMark = markIndex();
    showMetadata();
    onQueue?.();
    onChange();
  }

  function showMetadata() {
    if (!('mediaSession' in navigator)) return;
    const track = current();
    const mark = marks()[markIndex()];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: mark?.title ?? track.title, artist: track.artist, album: mark ? track.title : track.album,
      artwork: getCover ? [{ src: getCover(track) }] : [],
    });
    // Màn hình khóa iPhone chỉ hiện một cặp nút: nghe một bài không có mốc
    // thì tua 15 giây, còn lại thì chuyển bài hoặc chuyển mốc.
    const single = queue.length === 1 && !marks().length;
    setAction('previoustrack', single ? null : api.prev);
    setAction('nexttrack', single ? null : api.next);
    setAction('seekbackward', single ? () => api.skip(-SKIP) : null);
    setAction('seekforward', single ? () => api.skip(SKIP) : null);
  }
  function setAction(name, fn) {
    try { navigator.mediaSession.setActionHandler(name, fn); } catch { /* máy không hỗ trợ nút này */ }
  }

  function start() {
    onStart?.();
    // Lỗi tải bài đã được sự kiện "error" xử lý; ở đây chỉ báo khi trình duyệt chặn phát.
    audio.play().catch((e) => { if (e.name === 'NotAllowedError') onError('Bấm nút phát để nghe tiếp'); });
  }

  function fail() {
    failures += 1;
    // Dừng sau 3 lỗi liên tiếp để không chạy hết danh sách khi mất mạng.
    if (hasNext() && failures < 3) { onError('Không phát được bài này, chuyển sang bài tiếp'); load(nextIndex()); }
    else { audio.pause(); onError('Không phát được. Kiểm tra mạng hoặc file rồi thử lại.'); onChange(); }
  }

  function ended() {
    if (mode.repeat === 'one' || (mode.repeat === 'all' && queue.length === 1)) { audio.currentTime = 0; start(); }
    else if (hasNext()) load(nextIndex());
    else onChange();
  }

  const api = {
    current,
    hasNext: () => Boolean(nextMark()) || hasNext(),
    mark: () => marks()[markIndex()],
    /** Gọi sau khi người dùng thêm, sửa hoặc xóa mốc của bài đang phát. */
    marksChanged() { shownMark = markIndex(); showMetadata(); onChange(); },
    playing: () => !audio.paused,
    time: () => pending?.time ?? audio.currentTime,
    duration: () => (Number.isFinite(audio.duration) ? audio.duration : pending?.duration || current()?.length || 0),
    play(tracks, i) {
      original = [...tracks];
      queue = mode.shuffle ? [tracks[i], ...shuffled(original.filter((_, n) => n !== i))] : [...original];
      failures = 0;
      load(mode.shuffle ? 0 : i);
    },
    playAll(tracks) { api.play(tracks, mode.shuffle ? Math.floor(Math.random() * tracks.length) : 0); },

    /** Dữ liệu để lần sau mở app nghe tiếp. */
    snapshot: () => ({ tracks: original, order: queue.map((t) => original.indexOf(t)), index }),
    /** Đưa lại hàng đợi cũ ở trạng thái tạm dừng. Chỉ tải nhạc khi người dùng bấm phát. */
    restore({ tracks, order, index: i, time, duration }) {
      original = [...tracks];
      queue = order.map((n) => original[n]);
      index = i;
      pending = { time, duration };
      onChange();
    },
    setShuffle(on) {
      mode.shuffle = on;
      const track = current();
      if (track) {
        queue = on ? [track, ...shuffled(original.filter((t) => t !== track))] : [...original];
        index = queue.indexOf(track);
        onQueue?.();
      }
      onChange();
    },
    setRepeat(repeat) { mode.repeat = repeat; onChange(); },
    mode: () => ({ ...mode }),

    /** Cập nhật tên, ảnh của một bài trong hàng đợi mà không ngắt nhạc. */
    update(track) {
      const swap = (t) => (t.key === track.key ? track : t);
      original = original.map(swap);
      queue = queue.map(swap);
      onQueue?.();
      if (current()?.key === track.key) { showMetadata(); onChange(); }
    },
    /** Chuyển sang thẻ <audio> khác, giữ nguyên bài và vị trí đang nghe. */
    switchTo(el) {
      if (el === audio) return;
      const old = audio;
      wire(el);
      if (!old?.src) { audio = el; return; }
      const { src, paused } = old;
      pending = { time: api.time(), duration: api.duration() };
      old.pause();
      audio = el;
      el.src = src;
      old.removeAttribute('src');
      old.load();
      if (!paused) start();
      onChange();
    },
    toggle() {
      if (!current()) return;
      if (!audio.paused) audio.pause();
      else if (audio.error || !audio.src) { failures = 0; load(index, api.time()); }
      else start();
    },
    next() {
      const mark = nextMark();
      if (mark) api.seek(mark.time);
      else if (hasNext()) load(nextIndex());
    },
    /** Về đầu mốc (hoặc đầu bài) đang nghe; bấm khi vừa bắt đầu thì lùi thêm một mốc hoặc một bài. */
    prev() {
      const list = marks();
      const i = markIndex();
      const time = api.time();
      if (i >= 0 && time - list[i].time > 3) api.seek(list[i].time);
      else if (i > 0) api.seek(list[i - 1].time);
      else if (time > 3 || index <= 0) api.seek(0);
      else load(index - 1);
    },
    skip(seconds) { api.seek(api.time() + seconds); },
    seek(t) {
      const total = api.duration();
      if (!total) return;
      const time = Math.min(Math.max(t, 0), total);
      if (pending) pending.time = time;
      if (Number.isFinite(audio.duration)) audio.currentTime = time;
      onChange();
    },
  };

  function wire(el) {
    if (wired.has(el)) return;
    wired.add(el);
    // Bỏ qua sự kiện của thẻ không còn dùng.
    const on = (name, fn) => el.addEventListener(name, () => { if (el === audio) fn(); });
    on('loadedmetadata', () => { if (pending) audio.currentTime = pending.time; onChange(); });
    on('playing', () => {
      failures = 0;
      // iOS đôi khi bỏ qua lệnh tua đặt quá sớm, nên kiểm tra lại khi nhạc thật sự chạy.
      if (pending && Math.abs(audio.currentTime - pending.time) > 2) audio.currentTime = pending.time;
      pending = null;
      onChange();
    });
    on('ended', ended);
    on('error', () => { if (current()) fail(); });
    on('timeupdate', () => {
      if (markIndex() !== shownMark) { shownMark = markIndex(); showMetadata(); onChange(); }
      onTime?.();
    });
    for (const name of ['play', 'pause']) on(name, onChange);
  }
  api.switchTo(element);

  if ('mediaSession' in navigator) {
    setAction('play', () => { if (audio.paused) api.toggle(); });
    setAction('pause', () => audio.pause());
    setAction('seekto', (d) => api.seek(d.seekTime));
  }
  return api;
}
