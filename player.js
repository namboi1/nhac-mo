// Trình phát: hàng đợi bài hát phát qua một thẻ <audio> tại mỗi thời điểm.
// iOS chỉ cho tự chuyển bài khi khóa máy nếu dùng lại đúng thẻ đã được người dùng bấm phát,
// nên địa chỉ của mọi bài phải có sẵn trong hàng đợi trước khi bài hiện tại kết thúc.
import { shuffled, markIndexAt, isLocal } from './lib.js';

const SKIP = 15;
const DECODE_ERROR = 3; // MediaError.MEDIA_ERR_DECODE: file hỏng, thử lại cũng vô ích

export function createPlayer(element, {
  onChange, onError, getUrl = (t) => t.url, getElement = () => null, getCover, getMarks = () => [], onStart, onTime, onQueue,
  mode = { shuffle: false, repeat: 'off' },
}) {
  let audio; // thẻ đang phát
  let base; // thẻ dùng cho bài thường; bài YouTube dùng thẻ riêng do getElement trả về
  const wired = new Set();
  let original = []; // thứ tự gốc của danh sách
  let queue = []; // thứ tự phát, khác thứ tự gốc khi đang trộn bài
  let index = -1;
  let failures = 0;
  let firstFailed = null; // bài đầu tiên trong chuỗi lỗi liên tiếp
  let stopped = false; // thẻ audio không còn giữ đúng bài hiện tại: bấm phát phải tải lại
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
    stopped = false;
    pending = time > 0 ? { time, duration } : null;
    const track = current();
    const url = getUrl(track);
    use(getElement(track) ?? base);
    if (!url) { unload(); fail(); return; }
    audio.src = url;
    start();
    shownMark = markIndex();
    showMetadata();
    onQueue?.();
    onChange();
  }

  function use(el) {
    if (el === audio) return;
    const old = audio;
    wire(el);
    audio = el; // đổi trước, để sự kiện của thẻ cũ bị bỏ qua
    if (old?.src) { old.pause(); old.removeAttribute('src'); old.load(); }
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

  /** Gỡ bài cũ khỏi thẻ audio, để không phát tiếng bài này dưới tên bài khác. */
  function unload() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    pending = { time: 0, duration: 0 };
    stopped = true;
  }

  function clearFailures() { failures = 0; firstFailed = null; }

  function fail() {
    const track = current();
    const time = api.time();
    // Đang nghe dở mà rớt mạng: đứng yên tại chỗ, bấm phát là tải lại đúng vị trí.
    if (!isLocal(track) && audio.error?.code !== DECODE_ERROR && (time > 0 || navigator.onLine === false)) {
      pending = { time, duration: api.duration() };
      stopped = true;
      audio.pause();
      onError('Mất kết nối. Bấm phát để nghe tiếp từ chỗ này.');
      onChange();
      return;
    }
    failures += 1;
    firstFailed ??= track.key;
    // Dừng sau 3 lỗi liên tiếp để không chạy hết danh sách khi mất mạng.
    if (hasNext() && failures < 3) { onError('Không phát được bài này, chuyển sang bài tiếp'); load(nextIndex()); return; }
    // Về lại bài lỗi đầu tiên, để thử lại không bị mất các bài đã nhảy qua.
    index = Math.max(queue.findIndex((t) => t.key === firstFailed), 0);
    unload();
    clearFailures();
    onError('Không phát được. Kiểm tra mạng hoặc file rồi thử lại.');
    onQueue?.();
    onChange();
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
      clearFailures();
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
    /** Bỏ một bài vừa bị xóa khỏi hàng đợi. Nếu đang phát bài đó thì sang bài kế. */
    remove(key) {
      const at = queue.findIndex((t) => t.key === key);
      if (at < 0) return;
      const playing = !audio.paused;
      original = original.filter((t) => t.key !== key);
      queue = queue.filter((t) => t.key !== key);
      if (at < index) index -= 1;
      else if (at === index) {
        unload();
        if (playing && at < queue.length) { load(at); return; }
        index = Math.min(at, queue.length - 1);
      }
      if ('mediaSession' in navigator) { if (current()) showMetadata(); else navigator.mediaSession.metadata = null; }
      onQueue?.();
      onChange();
    },
    /** Chuyển sang thẻ <audio> khác, giữ nguyên bài và vị trí đang nghe. */
    switchTo(el) {
      base = el;
      if (el === audio || (current() && getElement(current()))) return;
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
      else if (stopped || audio.error || !audio.src) { clearFailures(); load(index, api.time()); }
      else start();
    },
    next() {
      clearFailures();
      const mark = nextMark();
      if (mark) api.seek(mark.time);
      else if (hasNext()) load(nextIndex());
    },
    /** Về đầu mốc (hoặc đầu bài) đang nghe; bấm khi vừa bắt đầu thì lùi thêm một mốc hoặc một bài. */
    prev() {
      clearFailures();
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
      clearFailures();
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
