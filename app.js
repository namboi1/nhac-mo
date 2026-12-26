import { parsePlaylists, parseTracks, searchTracks, formatTime, isLocal, parseMarks, parseMarkList, parseClock, mergeMarks, parseMode, parseSession, REPEATS, parseEq, EQ_BANDS, EQ_PRESETS } from './lib.js';
import { createPlayer } from './player.js';
import { loadLocal, localTracks, addFiles, removeLocal, updateLocal, localUrl, localCover, localCoverUrl, unscanned, scanOld } from './local.js';
import { DAILY_SIZE, dayKey, pickSome } from './discover.js';
import { parseHistory, addPlay, mostPlayed, artistStats, newThisMonth, artistsOf, tracksOf, isArtist } from './history.js';
import { createYoutubeApi, isYoutube, parseVideoId, videoId, youtubeCover, youtubePage, youtubeTrack, REFRESH_AFTER, UNTITLED } from './youtube.js';
import { YoutubeElement } from './youtube-player.js';
import { listenGestures } from './gestures.js';
import { createEqualizer } from './equalizer.js';
import { squareImage } from './image.js';

const $ = (id) => document.getElementById(id);
const view = $('view');
const audio = $('audio');
const DEFAULT_COVER = 'icon-192.png';
const EQ_STORE = 'nhac-mo.eq';
const HISTORY_STORE = 'nhac-mo.history';
const YT_KEY_STORE = 'nhac-mo.youtube-key';
const YT_CACHE_STORE = 'nhac-mo.youtube-cache';
const BACKUP_STORE = 'nhac-mo.backup-archive';
const LIKED_STORE = 'nhac-mo.liked';
const HINT_STORE = 'nhac-mo.hint';
const MARK_STORE = 'nhac-mo.marks';
const MODE_STORE = 'nhac-mo.mode';
const QUEUE_STORE = 'nhac-mo.queue';
const POSITION_STORE = 'nhac-mo.position';
const STORE = 'nhac-mo.playlists';
// Từ khóa gửi cho YouTube và tên hiện trên nút.
const GENRES = [['nhạc trẻ', 'Nhạc trẻ'], ['bolero', 'Bolero'], ['nhạc trịnh', 'Nhạc Trịnh'], ['rap việt', 'Rap Việt'],
  ['nhạc remix việt', 'Remix'], ['nhạc đỏ', 'Nhạc đỏ'], ['dân ca', 'Dân ca'], ['nhạc thiếu nhi', 'Thiếu nhi'], ['kpop', 'K-Pop'], ['us uk hits', 'US-UK']];
const MOODS = [['nhạc lofi việt chill', 'Thư giãn'], ['nhạc không lời tập trung', 'Tập trung'], ['acoustic việt cà phê', 'Cà phê'],
  ['nhạc buổi sáng', 'Buổi sáng'], ['nhạc tập gym', 'Vận động'], ['nhạc ngủ ngon', 'Giờ ngủ'], ['nhạc du lịch', 'Du lịch'], ['nhạc phim việt', 'Nhạc phim']];

/** Tạo phần tử. Chữ luôn được gán dạng văn bản, không bao giờ là HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k in node) node[k] = v; else node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

const ICONS = {
  heart: 'M12 20.5 4.200 12.800a5 5 0 0 1 7.100-7.100l.7.8.7-.8a5 5 0 0 1 7.100 7.100z',
  library: 'M3 5h10v2H3zM3 10.500h7v2H3zM3 16h5v2H3zM15 4h6v3h-4v10a3 3 0 1 1-2-2.830z',
  search: 'M10 3a7 7 0 1 0 4.200 12.600l5.100 5.100 1.400-1.400-5.100-5.100A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
  user: 'M12 3a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM4 21a8 8 0 0 1 16 0z',
  play: 'M7 4v16l13-8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  next: 'M5 4v16l11-8zM17 4h3v16h-3z', prev: 'M19 4v16L8 12zM4 4h3v16H4z',
  down: 'M5.6 8 12 14.4 18.4 8l1.6 1.6-8 8-8-8z',
  eq: 'M6 3h2v6H6zM4 10h6v2H4zM6 13h2v8H6zM16 3h2v10h-2zM14 14h6v2h-6zM16 17h2v4h-2z',
  shuffle: 'M3 6h3.6l9 10H18v-3l4 4-4 4v-3h-3.3l-9-10H3zM18 3l4 4-4 4V8h-2.4l-2.2 2.5-1.4-1.5L14.7 6H18zM3 16h2.7l2.2-2.5 1.4 1.500L6.600 18H3z',
  repeat: 'M7 5h10V2l4 4-4 4V7H7v4H5V7a2 2 0 0 1 2-2zM17 19H7v3l-4-4 4-4v3h10v-4h2v4a2 2 0 0 1-2 2z',
  back15: 'M12 4a8.5 8.5 0 1 1-8.5 8.5M12 1 8.5 4 12 7',
  skip15: 'M12 4a8.5 8.5 0 1 0 8.5 8.5M12 1l3.5 3-3.5 3',
  flag: 'M5 3h2v1h11l-2.5 4.5L18 13H7v8H5z',
  edit: 'M4 16.5V20h3.5L18 9.5 14.5 6zM15.9 4.6l1.5-1.5 3.5 3.5-1.5 1.5z',
  add: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', remove: 'M5 11h14v2H5z',
};
function setIcon(button, name) {
  if (button.dataset.icon === name) return;
  button.dataset.icon = name;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  if (name.endsWith('15')) {
    svg.setAttribute('class', 'line');
    const label = document.createElementNS(svg.namespaceURI, 'text');
    label.setAttribute('x', '12');
    label.setAttribute('y', '15.2');
    label.textContent = '15';
    svg.append(label);
  }
  button.replaceChildren(svg);
}
function iconButton(name, label, onclick) {
  const b = el('button', { className: 'icon', 'aria-label': label, onclick });
  setIcon(b, name);
  return b;
}

let toastTimer;
function toast(message) {
  // Hộp thoại đang mở nằm trên mọi thứ, nên đưa thông báo vào trong nó.
  const host = [...document.querySelectorAll('dialog:modal')].pop() ?? document.body;
  if ($('toast').parentNode !== host) host.append($('toast'));
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

// ---------- Danh sách phát ----------
function readSaved(key) { try { return localStorage.getItem(key); } catch { return null; } }
/** App từng dùng nhạc của Internet Archive. Giữ một bản các danh sách cũ trước khi những bài đó bị bỏ. */
function backupOldLists() {
  const lists = readSaved(STORE);
  const likes = readSaved(LIKED_STORE);
  if (readSaved(BACKUP_STORE) || !`${lists}${likes}`.includes('archive.org')) return;
  try { localStorage.setItem(BACKUP_STORE, JSON.stringify({ lists, likes })); } catch { /* bộ nhớ đầy: đành bỏ qua */ }
}
backupOldLists();
let playlists = parsePlaylists(readSaved(STORE));
function savePlaylists() {
  try { localStorage.setItem(STORE, JSON.stringify(playlists)); return true; }
  catch { toast('Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn'); return false; }
}

function openPicker(track) {
  const add = (list) => {
    if (list.tracks.some((t) => t.key === track.key)) toast(`Bài này đã có trong “${list.name}”`);
    else { list.tracks.push(track); if (savePlaylists()) toast(`Đã thêm vào “${list.name}”`); }
  };
  $('picker-lists').replaceChildren(...playlists.map((list) =>
    el('button', { className: 'pick', onclick: () => { $('picker').close(); add(list); } }, `${list.name} (${list.tracks.length})`)));
  $('picker-name').value = '';
  $('picker-form').onsubmit = (e) => {
    e.preventDefault();
    const name = $('picker-name').value.trim();
    if (!name) return;
    const list = { id: `${Date.now()}`, name, tracks: [] };
    playlists.push(list);
    $('picker').close();
    add(list);
  };
  $('picker').showModal();
}
$('picker-close').onclick = () => $('picker').close();
$('picker').addEventListener('close', () => { if (location.hash.startsWith('#/list')) route(); });

// ---------- Bài yêu thích ----------
let liked = parseTracks(readSaved(LIKED_STORE));
const isLiked = (track) => liked.some((t) => t.key === track.key);
function saveLiked() {
  try { localStorage.setItem(LIKED_STORE, JSON.stringify(liked)); return true; }
  catch { toast('Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn'); return false; }
}
function toggleLike(track) {
  const on = !isLiked(track);
  liked = on ? [track, ...liked] : liked.filter((t) => t.key !== track.key);
  if (saveLiked()) toast(on ? 'Đã thêm vào Yêu thích' : 'Đã bỏ khỏi Yêu thích');
  if (/^(#\/(liked)?)?$/.test(location.hash)) route();
  renderPlayer();
}

// ---------- Trình phát ----------
let allMarks = parseMarks(readSaved(MARK_STORE));
const marksOf = (track) => allMarks[track?.key] ?? [];
let eq = parseEq(readSaved(EQ_STORE));
const video = new YoutubeElement($('video-frame'), () => toast('Chạm vào video để phát'));
const player = createPlayer(audio, {
  onChange: () => { renderPlayer(); savePosition(); }, onError: toast,
  onTime: () => { renderTime(); countPlay(); if (Math.abs(player.time() - savedTime) >= 5) savePosition(); },
  onQueue: saveQueue, mode: parseMode(readSaved(MODE_STORE)),
  onStart: () => { if (eq.on) resumeEq(); },
  getUrl: (t) => (isLocal(t) ? localUrl(t.key) : videoId(t)),
  getElement: (t) => (isYoutube(t) ? video : null),
  getCover: trackCover, getMarks: marksOf,
});
let seeking = false;

// ---------- Nhớ chỗ đang nghe ----------
let savedTime = 0;
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* vẫn nghe được, chỉ không nhớ cho lần sau */ }
}
function saveQueue() { store(QUEUE_STORE, player.snapshot()); }
function savePosition() {
  const track = player.current();
  if (!track) return;
  savedTime = player.time();
  store(POSITION_STORE, { key: track.key, time: savedTime, duration: player.duration() });
}
addEventListener('pagehide', savePosition);
document.addEventListener('visibilitychange', () => { if (document.hidden) savePosition(); });
function restoreSession() {
  if (player.current()) return; // người dùng đã bấm phát bài khác
  const mine = new Set(localTracks().map((t) => t.key));
  const session = parseSession(readSaved(QUEUE_STORE), readSaved(POSITION_STORE), (t) => !isLocal(t) || mine.has(t.key));
  if (session) player.restore(session);
}

function trackCover(track) { return isLocal(track) ? localCoverUrl(track.key) ?? DEFAULT_COVER : youtubeCover(track); }

/** Đặt ô video vào chỗ ảnh bìa khi mở trình phát, còn lại thì nằm trên thanh phát nhỏ. */
function placeVideo() {
  const box = $('video');
  box.hidden = !isYoutube(player.current()) || !video.src;
  document.body.classList.toggle('has-video', !box.hidden);
  if (box.hidden) return;
  if (!$('player').open) { box.removeAttribute('style'); return; }
  // Đo bằng offset vì trình phát có thể đang trượt lên; offset không tính phần đang chuyển động.
  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = $('art');
  const art = { left: offsetLeft, top: offsetTop - $('player').scrollTop, width: offsetWidth, height: offsetHeight };
  const width = Math.min(art.width, (art.height * 16) / 9);
  const height = Math.max((width * 9) / 16, 200); // YouTube yêu cầu ít nhất 200 x 200
  Object.assign(box.style, {
    left: `${art.left + (art.width - width) / 2}px`, top: `${art.top + (art.height - height) / 2}px`,
    width: `${width}px`, height: `${height}px`, bottom: 'auto', transform: 'none',
  });
}
addEventListener('resize', placeVideo);
$('player').addEventListener('scroll', placeVideo);
/** Video dán từ liên kết chưa có tên: lấy tên từ trình phát khi đã chạy. */
function nameVideo(track) {
  if (!isYoutube(track) || track.title !== UNTITLED) return;
  const info = video.info();
  if (info?.title) updateTrack(youtubeTrack(videoId(track), { title: info.title, artist: info.author, length: player.duration(), saved: Date.now() }));
}

const REPEAT_NAMES = { off: 'Lặp lại: tắt', all: 'Lặp tất cả', one: 'Lặp một bài' };
function renderPlayer() {
  const track = player.current();
  $('mini').hidden = !track;
  placeVideo();
  if (!track) return;
  nameVideo(track);
  for (const where of ['mini', 'player']) {
    $(`${where}-title`).textContent = track.title;
    $(`${where}-artist`).textContent = track.artist;
    const src = trackCover(track);
    if ($(`${where}-cover`).getAttribute('src') !== src) $(`${where}-cover`).src = src;
  }
  const art = trackCover(track);
  if ($('player-bg').getAttribute('src') !== art) $('player-bg').src = art;
  $('player-album').textContent = track.album;
  $('player').classList.toggle('paused', !player.playing());
  const mark = player.mark();
  if (mark) $('player-artist').textContent = `${mark.title} · ${track.artist}`;
  renderTicks();
  const { shuffle, repeat } = player.mode();
  $('shuffle').classList.toggle('on', shuffle);
  $('shuffle').setAttribute('aria-pressed', shuffle);
  $('repeat').classList.toggle('on', repeat !== 'off');
  $('repeat').classList.toggle('one', repeat === 'one');
  $('repeat').setAttribute('aria-label', REPEAT_NAMES[repeat]);
  $('player-edit').hidden = !isLocal(track);
  $('player-like').setAttribute('aria-pressed', isLiked(track));
  const online = isYoutube(track);
  $('player').classList.toggle('online', online);
  $('player-eq').hidden = online; // âm thanh của YouTube không đi qua app nên không chỉnh được
  if (online && immersive()) setImmersive(false);
  $('player-credit').hidden = !online;
  if (online) $('player-source').href = youtubePage(track);
  for (const id of ['play', 'mini-play']) {
    setIcon($(id), player.playing() ? 'pause' : 'play');
    $(id).setAttribute('aria-label', player.playing() ? 'Tạm dừng' : 'Phát');
  }
  $('next').disabled = $('mini-next').disabled = !player.hasNext();
  for (const row of view.querySelectorAll('[data-key]')) row.classList.toggle('playing', row.dataset.key === track.key);
  renderTime();
}
function renderTime() {
  const total = player.duration();
  $('time-total').textContent = formatTime(total);
  $('mini-bar').style.transform = `scaleX(${total ? Math.min(player.time() / total, 1) : 0})`;
  if (seeking) return;
  $('seek').max = Math.max(total, 1);
  $('seek').value = player.time();
  $('time-now').textContent = formatTime(player.time());
  paintSeek();
}
function renderTicks() {
  const total = player.duration();
  $('ticks').replaceChildren(...marksOf(player.current()).filter((m) => m.time > 0 && m.time < total).map((m) => {
    const tick = el('i');
    tick.style.setProperty('--at', m.time / total);
    return tick;
  }));
}
function paintSeek() { $('seek').style.setProperty('--at', $('seek').value / $('seek').max); }
$('seek').oninput = () => { seeking = true; paintSeek(); $('time-now').textContent = formatTime(+$('seek').value); };
$('seek').onchange = () => { seeking = false; player.seek(+$('seek').value); renderTime(); };
setIcon($('prev'), 'prev'); setIcon($('next'), 'next'); setIcon($('mini-next'), 'next');
setIcon($('player-close'), 'down'); setIcon($('player-add-icon'), 'add'); setIcon($('player-like'), 'heart'); setIcon($('player-eq-icon'), 'eq'); setIcon($('player-edit-icon'), 'edit');
setIcon($('tab-library'), 'library'); setIcon($('tab-search'), 'search'); setIcon($('tab-mine'), 'user');
$('play').onclick = $('mini-play').onclick = player.toggle;
$('next').onclick = $('mini-next').onclick = player.next;
$('prev').onclick = player.prev;
setIcon($('back15-icon'), 'back15'); setIcon($('skip15-icon'), 'skip15');
setIcon($('shuffle'), 'shuffle'); setIcon($('repeat'), 'repeat');
$('back15').onclick = () => player.skip(-15);
$('skip15').onclick = () => player.skip(15);
$('shuffle').onclick = () => {
  player.setShuffle(!player.mode().shuffle);
  store(MODE_STORE, player.mode());
  toast(player.mode().shuffle ? 'Đang trộn bài' : 'Phát theo thứ tự');
};
$('repeat').onclick = () => {
  player.setRepeat(REPEATS[(REPEATS.indexOf(player.mode().repeat) + 1) % REPEATS.length]);
  store(MODE_STORE, player.mode());
  toast(REPEAT_NAMES[player.mode().repeat]);
};
// Trình phát không mở kiểu showModal(), vì ô video nằm ngoài nó và vẫn phải bấm được.
function openPlayer() {
  $('player').show();
  view.inert = $('dock').inert = true;
  document.body.classList.add('player-open');
  placeVideo();
  $('player-close').focus({ preventScroll: true });
}
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !$('player').open || document.querySelector('dialog:modal')) return;
  if (immersive()) setImmersive(false); else $('player').close(); // thoát màn hình đắm chìm trước
});
$('player-close').onclick = () => $('player').close();
$('mini-open').onclick = () => {
  openPlayer();
  if (readSaved(HINT_STORE)) return;
  store(HINT_STORE, true);
  toast('Chạm ảnh để ẩn nút, vuốt ngang để chuyển bài, chạm đúp để tua');
};

// ---------- Màn hình đắm chìm và thao tác vuốt ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ease = 'cubic-bezier(.2, .8, .2, 1)';
const animate = (node, frames, duration = 300) => node.animate(frames, { duration: calm.matches ? 0 : duration, easing: ease });
const immersive = () => $('player').classList.contains('immersive');

function setImmersive(on) {
  if (on === immersive() || (on && isYoutube(player.current()))) return; // video không được che nút hay ẩn đi
  const before = $('art').getBoundingClientRect();
  $('player').classList.toggle('immersive', on);
  const after = $('art').getBoundingClientRect();
  // Trượt ảnh từ vị trí cũ sang vị trí mới thay vì nhảy cóc.
  const shift = before.top + before.height / 2 - after.top - after.height / 2;
  animate($('art'), [{ transform: `translateY(${shift}px)` }, { transform: 'none' }], 420);
}
function skipBy(seconds) {
  player.skip(seconds);
  const hint = $('skip-hint');
  hint.textContent = `${seconds > 0 ? '+' : '−'}15 giây`;
  hint.classList.toggle('right', seconds > 0);
  hint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], 700);
}
/** Vuốt chưa đủ: trả ảnh hoặc trình phát về chỗ cũ. */
function springBack(axis, dx, dy) {
  $('art').style.transform = $('player').style.transform = $('video').style.transform = '';
  if (axis === 'x') animate($('art'), [{ transform: `translateX(${dx}px)` }, { transform: 'none' }]);
  else if (!immersive() && dy > 0) animate($('player'), [{ transform: `translateY(${dy}px)` }, { transform: 'none' }]);
}
const gestures = listenGestures($('player'), {
  accepts: (target) => immersive() || Boolean(target.closest('#art, .player header p')),
  onTap: () => { if ($('player').open) setImmersive(!immersive()); },
  onDoubleTap: (side) => skipBy(side === 'right' ? 15 : -15),
  onDrag(axis, dx, dy) {
    if (axis === 'x') $('art').style.transform = `translateX(${dx}px)`;
    else if (!immersive()) $('player').style.transform = $('video').style.transform = `translateY(${Math.max(dy, 0)}px)`;
  },
  onRelease: springBack,
  onSwipe(direction, dx, dy) {
    if (direction === 'down') {
      if (immersive()) { setImmersive(false); return; }
      const slide = animate($('player'), [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(100%)' }], 220);
      slide.onfinish = () => { $('player').style.transform = ''; $('player').close(); };
      return;
    }
    if (direction === 'left' && !player.hasNext()) {
      springBack('x', dx, 0);
      toast('Đã tới bài cuối');
      return;
    }
    $('art').style.transform = '';
    // Gọi ngay trong thao tác của người dùng để iOS cho phép phát bài mới.
    if (direction === 'left') player.next(); else player.prev();
    animate($('art'), [{ transform: `translateX(${direction === 'left' ? 60 : -60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 360);
  },
});
$('art').onkeydown = (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  setImmersive(!immersive());
};
$('player').addEventListener('close', () => {
  gestures.cancelTap();
  $('player').classList.remove('immersive');
  view.inert = $('dock').inert = false;
  document.body.classList.remove('player-open');
  placeVideo();
});
$('player-like').onclick = () => toggleLike(player.current());
$('player-add').onclick = () => openPicker(player.current());
$('player-edit').onclick = () => openEditor(player.current());

// ---------- Mốc trong bài ----------
let marking; // bài đang mở màn hình mốc
let markingTotal = 0; // độ dài của bài đó
/** Nhạc có thể tự sang bài khác khi hộp mốc đang mở. */
const markingIsPlaying = () => player.current()?.key === marking.key;
function markLimit() {
  if (markingIsPlaying()) markingTotal = player.duration();
  return markingTotal;
}
const SONG_CHANGED = 'Nhạc đã sang bài khác. Đóng hộp này rồi mở lại để đặt mốc cho bài mới.';
let editingMark = null;
setIcon($('player-marks-icon'), 'flag');

function saveMarks(track, list) {
  if (list.length) allMarks[track.key] = list; else delete allMarks[track.key];
  try { localStorage.setItem(MARK_STORE, JSON.stringify(allMarks)); } catch { toast('Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn'); }
  if (player.current()?.key === track.key) player.marksChanged();
}
function resetMarkForm() {
  editingMark = null;
  $('mark-time').value = markingIsPlaying() ? formatTime(player.time()) : '0:00';
  $('mark-title').value = '';
  $('mark-save').textContent = 'Thêm';
}
function renderMarks() {
  const list = marksOf(marking);
  const playing = markingIsPlaying() ? player.mark() : null;
  $('marks-list').replaceChildren(...(list.length ? list.map((mark) => {
    const row = el('div', { className: `row${mark === playing ? ' playing' : ''}` },
      el('button', { className: 'open', onclick: () => {
        if (!markingIsPlaying()) { toast(SONG_CHANGED); return; }
        player.seek(mark.time);
        if (!player.playing()) player.toggle();
        $('marks').close();
      } }, el('time', {}, formatTime(mark.time)), el('span', { className: 'text' }, el('b', {}, mark.title))),
      iconButton('edit', `Sửa mốc ${mark.title}`, () => {
        editingMark = mark;
        $('mark-time').value = formatTime(mark.time);
        $('mark-title').value = mark.title;
        $('mark-save').textContent = 'Lưu';
        $('mark-title').focus();
      }),
      iconButton('remove', `Xóa mốc ${mark.title}`, () => {
        saveMarks(marking, marksOf(marking).filter((m) => m !== mark));
        if (editingMark === mark) resetMarkForm();
        renderMarks();
      }));
    return row;
  }) : [el('p', { className: 'muted' }, 'Chưa có mốc nào. Khi bản mix sang bài mới, đặt tên rồi bấm Thêm.')]));
}
$('player-marks').onclick = () => {
  marking = player.current();
  markLimit();
  $('mark-paste').value = '';
  $('marks-bulk').open = false;
  resetMarkForm();
  renderMarks();
  $('marks').showModal();
};
$('mark-now').onclick = () => {
  if (!markingIsPlaying()) { toast(SONG_CHANGED); return; }
  $('mark-time').value = formatTime(player.time());
};
$('mark-form').onsubmit = (e) => {
  e.preventDefault();
  const time = parseClock($('mark-time').value);
  if (time === null) { toast('Thời gian cần có dạng 12:30 hoặc 1:02:30'); return; }
  if (markLimit() && time >= markLimit()) { toast('Mốc này nằm ngoài độ dài của bài'); return; }
  const others = marksOf(marking).filter((m) => m !== editingMark);
  const title = $('mark-title').value.trim() || `Mốc ${others.length + 1}`;
  saveMarks(marking, mergeMarks(others, { time, title }));
  resetMarkForm();
  renderMarks();
};
$('mark-import').onclick = () => {
  const found = parseMarkList($('mark-paste').value);
  const total = markLimit();
  const valid = found.filter((m) => !total || m.time < total);
  if (!valid.length) { toast(found.length ? 'Các mốc đều nằm ngoài độ dài của bài' : 'Không thấy mốc nào. Mỗi dòng cần có thời gian, ví dụ 12:30 Tên bài'); return; }
  saveMarks(marking, mergeMarks(marksOf(marking), valid));
  $('mark-paste').value = '';
  $('marks-bulk').open = false;
  resetMarkForm();
  renderMarks();
  toast(`Đã thêm ${valid.length} mốc${found.length > valid.length ? `, bỏ ${found.length - valid.length} mốc ngoài độ dài bài` : ''}`);
};
$('marks-close').onclick = () => $('marks').close();

// ---------- Chỉnh âm ----------
const eqAudio = new Audio();
eqAudio.preload = 'auto';
const equalizer = createEqualizer(eqAudio);

async function resumeEq() {
  try { await equalizer.resume(eq); }
  catch (e) {
    console.warn('Không bật được chỉnh âm', e);
    if (eq.on) { setEq({ on: false }); toast('Máy này không bật được chỉnh âm, đã chuyển về âm gốc'); }
  }
}
function setEq(change) {
  const wasOn = eq.on;
  eq = { ...eq, ...change };
  try { localStorage.setItem(EQ_STORE, JSON.stringify(eq)); } catch { /* vẫn dùng được, chỉ không nhớ cho lần sau */ }
  if (eq.on !== wasOn) {
    if (eq.on) resumeEq();
    player.switchTo(eq.on ? eqAudio : audio);
    if (!eq.on) equalizer.stop()?.catch(() => {});
  } else equalizer.apply(eq);
  renderEq();
}
function renderEq() {
  $('eq-on').checked = eq.on;
  $('eq-controls').disabled = !eq.on;
  $('player-eq-label').textContent = 'Chỉnh âm';
  $('player-eq').classList.toggle('on', eq.on);
  $('player-eq').setAttribute('aria-pressed', eq.on);
  for (const band of EQ_BANDS) {
    $(`eq-${band}`).value = eq[band];
    $(`eq-${band}-value`).textContent = `${eq[band] > 0 ? '+' : ''}${eq[band]} dB`;
  }
  [...$('eq-presets').children].forEach((button, i) =>
    button.setAttribute('aria-pressed', EQ_BANDS.every((band) => EQ_PRESETS[i][1][band] === eq[band])));
}
$('eq-presets').append(...EQ_PRESETS.map(([name, values]) =>
  el('button', { type: 'button', className: 'preset', onclick: () => setEq(values) }, name)));
for (const band of EQ_BANDS) $(`eq-${band}`).oninput = () => setEq({ [band]: +$(`eq-${band}`).value });
$('eq-on').onchange = () => setEq({ on: $('eq-on').checked });
$('player-eq').onclick = () => $('mixer').showModal();
$('eq-close').onclick = () => $('mixer').close();
// Cuộc gọi đến hoặc khóa máy có thể làm bộ xử lý âm thanh tạm dừng.
document.addEventListener('visibilitychange', () => { if (!document.hidden && eq.on && player.playing()) resumeEq(); });
if (eq.on) player.switchTo(eqAudio);
renderEq();

// ---------- Sửa tên và ảnh ----------
let editing; // { key, cover }
let previewUrl;
function showPreview(blob) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = blob ? URL.createObjectURL(blob) : null;
  $('edit-cover').src = previewUrl ?? DEFAULT_COVER;
  $('edit-reset').hidden = !blob;
}
function openEditor(track) {
  editing = { key: track.key, cover: localCover(track.key) };
  $('edit-title').value = track.title;
  $('edit-artist').value = track.artist;
  $('edit-save').disabled = false;
  showPreview(editing.cover);
  $('editor').showModal();
}
$('edit-pick').onclick = () => $('edit-file').click();
$('edit-file').onchange = async () => {
  const file = $('edit-file').files[0];
  $('edit-file').value = ''; // để chọn lại đúng ảnh cũ vẫn nhận
  if (!file) return;
  const target = editing;
  $('edit-save').disabled = true;
  try {
    const cover = await squareImage(file);
    if (target !== editing) return;
    editing.cover = cover;
    showPreview(cover);
  } catch { toast('Không đọc được ảnh này, thử ảnh JPG hoặc PNG'); }
  finally { if (target === editing) $('edit-save').disabled = false; }
};
$('edit-reset').onclick = () => { editing.cover = null; showPreview(null); };
$('edit-form').onsubmit = async (e) => {
  e.preventDefault();
  const title = $('edit-title').value.trim();
  if (!title) { toast('Tên bài không được để trống'); return; }
  $('edit-save').disabled = true;
  let track;
  try {
    track = await updateLocal(editing.key, { title, artist: $('edit-artist').value.trim() || 'Nhạc của tôi', cover: editing.cover });
  } catch (err) {
    $('edit-save').disabled = false;
    toast(err.name === 'QuotaExceededError' ? 'Máy hết chỗ lưu' : 'Không lưu được, thử lại sau');
    return;
  }
  updateTrack(track);
  $('editor').close();
  refreshLocal();
  toast('Đã lưu');
};
$('edit-delete').onclick = async () => {
  const { key } = editing;
  if (!confirm('Xóa bài này khỏi app? File gốc của bạn không bị ảnh hưởng.')) return;
  try { await removeLocal(key); } catch { toast('Không xóa được, thử lại sau'); return; }
  changePlaylists((tracks) => tracks.filter((t) => t.key !== key), key);
  plays = plays.filter((h) => h.track.key !== key);
  store(HISTORY_STORE, plays);
  player.remove(key);
  if (!player.current()) $('player').close();
  saveMarks({ key }, []);
  $('editor').close();
  refreshLocal();
};
$('edit-close').onclick = () => $('editor').close();

/** Áp dụng thay đổi cho mục yêu thích và mọi danh sách phát có chứa bài này. */
function changePlaylists(change, key) {
  if (liked.some((t) => t.key === key)) { liked = change(liked); saveLiked(); }
  if (!playlists.some((p) => p.tracks.some((t) => t.key === key))) return;
  for (const p of playlists) p.tracks = change(p.tracks);
  savePlaylists();
}
/** Cập nhật tên, ca sĩ của một bài ở mọi nơi có nó. */
function updateTrack(track) {
  const swap = (t) => (t.key === track.key ? track : t);
  changePlaylists((tracks) => tracks.map(swap), track.key);
  if (plays.some((h) => h.track.key === track.key)) {
    plays = plays.map((h) => (h.track.key === track.key ? { ...h, track } : h));
    store(HISTORY_STORE, plays);
  }
  player.update(track);
}
function refreshLocal() {
  if (!/^#\/search/.test(location.hash) || !document.activeElement?.matches('input')) route();
  renderPlayer();
}

// ---------- Lịch sử nghe ----------
let plays = parseHistory(readSaved(HISTORY_STORE));
let countedKey = null; // bài đang phát đã được tính vào lịch sử chưa
/** Nghe quá 30 giây (hoặc nửa bài nếu bài ngắn) mới tính là đã nghe. */
function countPlay() {
  const track = player.current();
  if (!track || !player.playing()) return;
  if (player.time() < 2) countedKey = null; // bài mới hoặc nghe lại từ đầu
  if (countedKey === track.key || player.time() < Math.min(30, player.duration() / 2 || 30)) return;
  countedKey = track.key;
  plays = addPlay(plays, track, Date.now());
  store(HISTORY_STORE, plays);
}

// ---------- YouTube ----------
let youtubeKey = readSaved(YT_KEY_STORE) ?? '';
const youtube = createYoutubeApi({
  getKey: () => youtubeKey,
  storage: {
    read() { try { const saved = JSON.parse(readSaved(YT_CACHE_STORE)); return Array.isArray(saved) ? saved : []; } catch { return []; } },
    write: (value) => store(YT_CACHE_STORE, value),
  },
});
function openYoutube() {
  $('youtube-site').textContent = `${location.origin}/*`;
  $('youtube-key').value = youtubeKey;
  $('youtube-remove').hidden = !youtubeKey;
  $('youtube').showModal();
}
$('youtube-close').onclick = () => $('youtube').close();
function setYoutubeKey(key) {
  try { if (key) localStorage.setItem(YT_KEY_STORE, key); else localStorage.removeItem(YT_KEY_STORE); }
  catch { toast('Không lưu được khóa: bộ nhớ trình duyệt đầy hoặc bị chặn'); }
  youtubeKey = key;
  loaded.clear();
  $('youtube').close();
  route();
}
$('youtube-remove').onclick = () => { if (confirm('Xóa khóa API khỏi máy này?')) setYoutubeKey(''); };
$('youtube-form').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('youtube-key').value.trim();
  $('youtube-save').disabled = true;
  try { await youtube.check(key); setYoutubeKey(key); toast('Đã kết nối YouTube'); }
  catch (err) { toast(explain(err)); }
  finally { $('youtube-save').disabled = false; }
};
/** Thông tin video giữ lâu phải được cập nhật lại theo quy định của YouTube. */
async function refreshYoutube() {
  if (!youtubeKey) return;
  const all = [...liked, ...playlists.flatMap((p) => p.tracks), ...plays.map((h) => h.track)];
  const old = [...new Set(all.filter((t) => isYoutube(t) && Date.now() - (t.saved || 0) > REFRESH_AFTER).map(videoId))];
  if (!old.length) return;
  try { for (const track of await youtube.videos(old)) updateTrack(track); }
  catch (e) { console.warn('Chưa cập nhật được thông tin video', e); }
}
const connectPanel = () => el('div', { className: 'panel' }, text('Tìm nhạc trên YouTube', 'Cần một khóa API miễn phí của Google'),
  el('button', { className: 'pill', onclick: openYoutube }, 'Kết nối'));

// ---------- Các màn hình ----------
const show = (...parts) => view.replaceChildren(...parts.filter((p) => p != null));
const text = (title, sub) => el('span', { className: 'text' }, el('b', {}, title), el('small', {}, sub));
const note = (message, retry) => el('div', { className: 'note' }, el('p', {}, message),
  retry ? el('button', { onclick: retry }, 'Thử lại') : null);
const explain = (e) => (e.name === 'TimeoutError' ? 'YouTube phản hồi quá lâu.'
  : e instanceof TypeError ? 'Không kết nối được. Kiểm tra mạng của bạn.' : `${e.message}.`);

function trackRow(track, i, tracks, ...actions) {
  const row = el('li', { className: 'row' },
    el('button', { className: 'open', onclick: () => player.play(tracks, i) },
      el('img', { className: 'cover', alt: '', loading: 'lazy', src: trackCover(track) }),
      text(track.title, track.artist), el('time', {}, track.length ? formatTime(track.length) : '')),
    ...actions);
  row.dataset.key = track.key;
  return row;
}
const addAction = (t) => iconButton('add', `Thêm ${t.title} vào danh sách phát`, () => openPicker(t));
const editAction = (t) => (isLocal(t) ? iconButton('edit', `Sửa ${t.title}`, () => openEditor(t)) : null);
const trackList = (tracks) => el('ul', {}, ...tracks.map((t, i) => trackRow(t, i, tracks, addAction(t), editAction(t))));
const playAllButton = (tracks) => el('div', { className: 'actions' }, el('button', { onclick: () => player.playAll(tracks) }, 'Phát tất cả'));

const LIBRARY = [['#/', 'Khám phá'], ['#/songs', 'Bài hát'], ['#/artists', 'Nghệ sĩ']];
const MINE = [['#/mine', 'Trên máy'], ['#/liked', 'Yêu thích'], ['#/lists', 'Danh sách']];
const tabs = (items, current) => el('div', { className: 'tabs' }, ...items.map(([href, name]) =>
  (name === current ? el('h1', {}, name) : el('a', { href }, name))));
const libraryTabs = (current) => tabs(LIBRARY, current);
const mineTabs = (current) => tabs(MINE, current);

/** Giữ kết quả đã tải để quay lại là thấy ngay; lỗi thì lần sau tải lại. */
const loaded = new Map(); // tên -> { value } hoặc { waiting }
function remember(name, make) {
  const entry = loaded.get(name);
  if (entry) return entry;
  const fresh = {};
  fresh.waiting = make().then((value) => { fresh.value = value; return value; });
  fresh.waiting.catch(() => loaded.delete(name));
  loaded.set(name, fresh);
  return fresh;
}

const card = (src, title, sub, props) => el('button', { className: 'card', ...props },
  el('img', { className: 'cover', alt: '', loading: 'lazy', src }), el('b', {}, title), el('small', {}, sub));
const placeholders = () => Array.from({ length: 4 }, () => el('div', { className: 'card empty', 'aria-hidden': 'true' }, el('div', { className: 'cover' }), el('b'), el('small')));
/** Tiêu đề mục: la bàn nhỏ, thước vàng, và nút hoặc liên kết ở cuối. */
const heading = (title, action) => el('div', { className: 'section' }, el('h2', {}, title), el('span', { className: 'rule', 'aria-hidden': 'true' }), action);
const seeAll = (href) => el('a', { href }, 'Xem tất cả');
const trackCards = (tracks) => tracks.map((t, i) => {
  const item = card(trackCover(t), t.title, t.artist, { onclick: () => player.play(tracks, i) });
  item.dataset.key = t.key;
  return item;
});
/** Hàng ảnh vuốt ngang cho các bài đã có sẵn. */
const shelf = (title, tracks, action) => el('section', {}, heading(title, action), el('div', { className: 'shelf' }, ...trackCards(tracks)));
/** Hàng ảnh vuốt ngang cho dữ liệu đang tải, entry đến từ remember(). */
function onlineShelf(title, entry, signal, action) {
  if (entry.value) return shelf(title, entry.value, action);
  const row = el('div', { className: 'shelf' }, ...placeholders());
  entry.waiting.then((tracks) => { if (!signal.aborted) { row.replaceChildren(...trackCards(tracks)); renderPlayer(); } },
    (e) => { if (!signal.aborted) row.replaceChildren(note(explain(e), route)); });
  return el('section', {}, heading(title, action), row);
}
/** Danh sách dọc cho dữ liệu đang tải. */
function onlineList(entry, signal, empty) {
  const box = el('div');
  const fill = (tracks) => { box.replaceChildren(tracks.length ? trackList(tracks) : note(empty)); };
  if (entry.value) fill(entry.value);
  else {
    box.append(note('Đang tìm trên YouTube…'));
    entry.waiting.then((tracks) => { if (!signal.aborted) { fill(tracks); renderPlayer(); } },
      (e) => { if (!signal.aborted) box.replaceChildren(note(explain(e), route)); });
  }
  return box;
}
const popular = () => remember('popular', () => youtube.popular());

// ---------- Khám phá ----------
/** Mọi bài người dùng đã lưu: trên máy, yêu thích, trong danh sách phát. */
const library = () => [...new Map([...localTracks(), ...liked, ...playlists.flatMap((p) => p.tracks)].map((t) => [t.key, t])).values()];
/** Ưu tiên bài trên máy vì nghe được khi khóa máy; chưa có thì dùng video đã lưu. */
const ownTracks = () => (localTracks().length ? localTracks() : library());
const daily = () => pickSome(ownTracks(), dayKey(new Date()));
const dailyTitle = (tracks) => (tracks.length < DAILY_SIZE ? 'Nhạc hôm nay' : `${DAILY_SIZE} bài mỗi ngày`);

function showHome(signal) {
  const today = daily();
  const recent = localTracks().filter((t) => t.added).sort((a, b) => b.added - a.added).slice(0, 12);
  const mine = localTracks().length;
  show(libraryTabs('Khám phá'),
    el('div', { className: 'panel' }, text('Nghe tiếp bài bạn thích', liked.length ? `${liked.length} bài, hết bài này đến bài khác` : 'Bấm tim ở bài bạn mến để nghe lại ở đây'),
      liked.length ? el('button', { className: 'pill', onclick: () => player.playAll(liked) }, 'Phát') : null),
    today.length
      ? el('div', { className: 'hero' }, el('h2', {}, 'Nhạc Mở đã chọn sẵn cho hôm nay'), el('p', { className: 'muted' }, `${today.length} bài từ kho nhạc của bạn`),
        el('button', { onclick: () => player.playAll(today) }, 'Phát nhạc hôm nay'))
      : el('div', { className: 'hero' }, el('h2', {}, 'Thêm nhạc để bắt đầu'), el('p', { className: 'muted' }, 'Chọn file nhạc có trên máy, hoặc tìm nhạc trên YouTube'),
        el('div', { className: 'choices' }, el('a', { href: '#/mine' }, 'Thêm file nhạc'),
          youtubeKey ? null : el('button', { className: 'second', onclick: openYoutube }, 'Kết nối YouTube'))),
    today.length ? shelf(dailyTitle(today), today, seeAll('#/daily')) : null,
    youtubeKey ? onlineShelf('Thịnh hành', popular(), signal, seeAll('#/popular')) : today.length ? el('div', { className: 'gap' }, connectPanel()) : null,
    recent.length ? shelf('Mới thêm', recent, seeAll('#/mine')) : null,
    el('div', { className: 'duo' },
      el('a', { className: 'panel', href: '#/mine' }, text('Nhạc của tôi', mine ? `${mine} bài trên máy` : 'Thêm file của bạn')),
      el('a', { className: 'panel', href: '#/search' }, text('Tìm nhanh', 'Tên bài, ca sĩ, liên kết'))));
  renderPlayer();
}
function showDaily() {
  const tracks = daily();
  show(el('a', { className: 'back', href: '#/' }, 'Khám phá'), el('h1', {}, dailyTitle(tracks)),
    ...(tracks.length ? [playAllButton(tracks), trackList(tracks)] : [note('Chưa có bài nào. Thêm nhạc trong mục Của tôi.')]));
  renderPlayer();
}
function showPopular(signal) {
  if (!youtubeKey) { location.replace('#/'); return; }
  show(el('a', { className: 'back', href: '#/' }, 'Khám phá'), el('h1', {}, 'Thịnh hành trên YouTube'),
    onlineList(popular(), signal, 'YouTube chưa có danh sách thịnh hành.'));
  renderPlayer();
}

// ---------- Bài hát ----------
let suggestion = 0; // tăng lên mỗi lần bấm Làm mới
const searchForm = (value = '') => {
  const input = el('input', { type: 'search', value, placeholder: 'Tên bài, ca sĩ hoặc liên kết YouTube', 'aria-label': 'Tìm nhạc', enterKeyHint: 'search' });
  const form = el('form', { className: 'find' }, input, el('button', {}, 'Tìm'));
  form.onsubmit = (e) => { e.preventDefault(); input.blur(); location.hash = `#/search/${encodeURIComponent(input.value.trim())}`; };
  return { form, input };
};
const genreTiles = () => GENRES.map(([query, name], i) => {
  const tile = el('a', { className: 'genre', href: `#/search/${encodeURIComponent(query)}` }, name);
  tile.style.setProperty('--hue', (i * 47 + 250) % 360);
  return tile;
});
const moodChips = () => MOODS.map(([query, name]) => el('a', { className: 'chip', href: `#/search/${encodeURIComponent(query)}` }, name));

function showSongs() {
  const own = localTracks();
  const maybe = pickSome(library(), `${dayKey(new Date())} gợi ý ${suggestion}`, 12);
  const top = mostPlayed(plays).slice(0, 12);
  show(libraryTabs('Bài hát'), searchForm().form,
    maybe.length ? shelf('Có thể bạn thích', maybe, el('button', { className: 'quiet', onclick: () => { suggestion += 1; route(); } }, 'Làm mới')) : null,
    top.length ? shelf('Bạn nghe nhiều nhất', top) : null,
    ...(youtubeKey ? [
      el('section', {}, heading('Dạo qua thể loại'), el('div', { className: 'shelf' }, ...genreTiles())),
      el('section', {}, heading('Tâm trạng & khung cảnh'), el('div', { className: 'pills' }, ...moodChips())),
    ] : [el('div', { className: 'gap' }, connectPanel())]),
    el('section', {}, heading('Kho nhạc của bạn'), own.length ? trackList(own) : note('Chưa có file nào trên máy. Thêm nhạc trong mục Của tôi.')));
  renderPlayer();
}

// ---------- Nghệ sĩ ----------
const artistCard = (name, track, sub, rank) => el('a', { className: 'artist', href: `#/artist/${encodeURIComponent(name)}` },
  el('img', { className: 'cover', alt: '', loading: 'lazy', src: trackCover(track) }),
  rank ? el('i', { className: rank <= 3 ? 'rank gold' : 'rank', 'aria-label': `Hạng ${rank}` }, String(rank)) : null,
  el('b', {}, name), sub ? el('small', {}, sub) : null);

function showArtists() {
  const stats = artistStats(plays);
  const fresh = newThisMonth(stats, new Date());
  const owned = artistsOf(library());
  show(libraryTabs('Nghệ sĩ'),
    stats.length ? el('section', {}, heading('Bạn hay nghe'), el('div', { className: 'shelf' }, ...stats.slice(0, 12).map((s, i) => artistCard(s.name, s.track, `Đã nghe ${s.count} lượt`, i + 1)))) : null,
    fresh.length ? el('div', { className: 'panel found' },
      el('span', { className: 'stack' }, ...fresh.slice(0, 3).map((s) => el('img', { className: 'cover', alt: '', src: trackCover(s.track) }))),
      text(`Tháng này bạn đã khám phá ${fresh.length} nghệ sĩ mới`, fresh.slice(0, 4).map((s) => s.name).join(', '))) : null,
    el('section', {}, heading('Trong kho nhạc của bạn'), owned.length
      ? el('div', { className: 'artists' }, ...owned.map((a) => artistCard(a.name, a.tracks[0], `${a.tracks.length} bài`)))
      : note('Thêm nhạc có tên ca sĩ, hoặc bấm tim một bài, ca sĩ sẽ hiện ở đây.')));
  renderPlayer();
}
function goBack(e) { if (history.length > 1) { e.preventDefault(); history.back(); } }
function showArtist(name) {
  const tracks = tracksOf([...library(), ...plays.map((h) => h.track)], name);
  if (!isArtist(name)) { location.replace('#/artists'); return; }
  show(el('a', { className: 'back', href: '#/artists', onclick: goBack }, 'Quay lại'),
    el('div', { className: 'head profile' }, el('img', { className: 'cover', alt: '', src: tracks.length ? trackCover(tracks[0]) : DEFAULT_COVER }),
      el('div', {}, el('h1', {}, name), el('p', { className: 'muted' }, `${tracks.length} bài`))),
    el('div', { className: 'actions' }, tracks.length ? el('button', { onclick: () => player.playAll(tracks) }, 'Phát tất cả') : null,
      youtubeKey ? el('button', { className: 'quiet', onclick: () => { location.hash = `#/search/${encodeURIComponent(name)}`; } }, 'Tìm trên YouTube') : null),
    trackList(tracks));
  renderPlayer();
}

// ---------- Tìm kiếm ----------
function showSearch(query, signal) {
  const { form, input } = searchForm(query);
  const own = el('div');
  /** Kho nhạc trên máy lọc ngay khi gõ; YouTube chỉ tìm khi bấm Tìm, để đỡ tốn lượt. */
  const filter = () => {
    const found = searchTracks(library(), input.value);
    own.replaceChildren(...(found.length ? [heading('Trong kho nhạc của bạn'), trackList(found)] : []));
    renderPlayer();
  };
  input.oninput = filter;
  const link = parseVideoId(query);
  const online = el('section');
  if (link) {
    const make = async () => (youtubeKey ? youtube.videos([link]) : [youtubeTrack(link)]);
    online.append(heading('Từ liên kết'), onlineList(remember(`video ${link}`, make), signal, 'Video này không cho phát ngoài YouTube.'));
  } else if (!youtubeKey) online.append(el('div', { className: 'gap' }, connectPanel()));
  else if (query) online.append(heading('Trên YouTube'), onlineList(remember(`search ${query}`, () => youtube.search(query)), signal, 'YouTube không có kết quả nào.'));
  else {
    online.append(heading('Thể loại'), el('div', { className: 'pills wrap' }, ...GENRES.map(([q, name]) => el('a', { className: 'chip', href: `#/search/${encodeURIComponent(q)}` }, name))),
      heading('Tâm trạng'), el('div', { className: 'pills wrap' }, ...moodChips()),
      el('button', { className: 'quiet', onclick: openYoutube }, 'Cài đặt YouTube'));
  }
  show(el('h1', {}, 'Tìm kiếm'), form, own, online);
  filter();
}

// ---------- Của tôi ----------
function showLiked() {
  show(mineTabs('Yêu thích'), ...(liked.length ? [playAllButton(liked),
    el('ul', {}, ...liked.map((t, i) => {
      const like = iconButton('heart', `Bỏ ${t.title} khỏi Yêu thích`, () => toggleLike(t));
      like.setAttribute('aria-pressed', 'true');
      return trackRow(t, i, liked, like);
    }))] : [note('Chưa có bài nào. Mở trình phát rồi bấm hình trái tim ở bài bạn mến.')]));
  renderPlayer();
}

function showLists() {
  show(mineTabs('Danh sách'),
    playlists.length ? el('ul', {}, ...playlists.map((p) => el('li', { className: 'row' },
      el('a', { href: `#/list/${p.id}` }, text(p.name, `${p.tracks.length} bài`)))))
      : note('Chưa có danh sách nào. Bấm dấu cộng cạnh một bài hát để tạo.'));
}

function showList(id) {
  const list = playlists.find((p) => p.id === id);
  if (!list) { location.replace('#/lists'); return; }
  show(el('a', { className: 'back', href: '#/lists' }, 'Tất cả danh sách'), el('h1', {}, list.name),
    el('div', { className: 'actions' },
      el('button', { disabled: !list.tracks.length, onclick: () => player.playAll(list.tracks) }, 'Phát tất cả'),
      el('button', { className: 'quiet', onclick: () => {
        if (!confirm(`Xóa danh sách “${list.name}”?`)) return;
        playlists = playlists.filter((p) => p !== list);
        savePlaylists();
        location.replace('#/lists');
      } }, 'Xóa danh sách')),
    list.tracks.length ? el('ul', {}, ...list.tracks.map((t, i) => trackRow(t, i, list.tracks,
      iconButton('remove', `Bỏ ${t.title} khỏi danh sách`, () => { list.tracks.splice(i, 1); savePlaylists(); showList(id); }))))
      : note('Danh sách này chưa có bài nào.'));
  renderPlayer();
}

function showMine() {
  const tracks = localTracks();
  const input = el('input', { type: 'file', multiple: true, accept: 'audio/*,.mp3,.m4a,.aac,.wav,.flac', hidden: true });
  const addButton = el('button', { onclick: () => input.click() }, 'Thêm file nhạc');
  const progress = (button) => { button.disabled = true; return (n, all) => { button.textContent = `Đang đọc ${n}/${all}…`; }; };
  input.onchange = async () => {
    const files = [...input.files];
    if (!files.length) return;
    let message;
    try {
      const { added, duplicate, unsupported, error } = await addFiles(files, progress(addButton));
      message = [`Đã thêm ${added} bài`, duplicate && `${duplicate} bài đã có sẵn`, unsupported && `${unsupported} file không phải nhạc`,
        error && (error.name === 'QuotaExceededError' ? 'máy hết chỗ lưu' : 'có file không lưu được')].filter(Boolean).join(', ');
    } catch { message = 'Không lưu được file trên trình duyệt này'; }
    toast(message);
    if (view.contains(addButton)) showMine();
  };
  const old = unscanned();
  const scan = el('button', { className: 'pill', onclick: async () => {
    try {
      const done = await scanOld(progress(scan));
      done.forEach(updateTrack);
      toast(`Đã đọc thông tin ${done.length} bài`);
    } catch { toast('Không lưu được, thử lại sau'); }
    if (view.contains(scan)) showMine();
  } }, 'Đọc');
  show(mineTabs('Trên máy'),
    el('div', { className: 'actions' }, addButton, input,
      tracks.length ? el('button', { className: 'quiet', onclick: () => player.playAll(tracks) }, 'Phát tất cả') : null),
    old ? el('div', { className: 'panel' }, text('Lấy ảnh bìa và ca sĩ từ file', `${old} bài thêm trước đây, phần bạn đã sửa được giữ nguyên`), scan) : null,
    tracks.length ? trackList(tracks) : note('Chọn file MP3, M4A, AAC, WAV hoặc FLAC có trong ứng dụng Tệp. Tên bài, ca sĩ và ảnh bìa được đọc từ file. Nhạc chỉ lưu trên máy này và nghe được khi mất mạng. Hãy giữ lại file gốc vì hệ điều hành có thể xóa dữ liệu của app.'));
  renderPlayer();
}

// ---------- Điều hướng ----------
let pending;
let tab = 0;
function route() {
  pending?.abort();
  pending = new AbortController();
  const [, name = '', rest = ''] = location.hash.match(/^#\/([^/]*)\/?(.*)$/) ?? [];
  let arg = rest;
  try { arg = decodeURIComponent(rest); } catch { /* địa chỉ hỏng: dùng nguyên văn */ }
  // Trang nghệ sĩ mở từ đâu thì giữ sáng tab đó.
  if (name !== 'artist') tab = /^(mine|liked|lists?)$/.test(name) ? 2 : name === 'search' ? 1 : 0;
  document.querySelectorAll('.dock nav a').forEach((a, i) => {
    if (i === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const { signal } = pending;
  if (name === 'mine') showMine();
  else if (name === 'lists') showLists();
  else if (name === 'list') showList(arg);
  else if (name === 'liked') showLiked();
  else if (name === 'songs') showSongs();
  else if (name === 'artists') showArtists();
  else if (name === 'artist') showArtist(arg);
  else if (name === 'daily') showDaily();
  else if (name === 'popular') showPopular(signal);
  else if (name === 'search') showSearch(arg, signal);
  else showHome(signal);
}
history.scrollRestoration = 'manual'; // app tự nhớ chỗ cuộn, trình duyệt không chen vào
// Các màn hình dựng lại được ngay từ dữ liệu đã tải, nên nhớ luôn chỗ cuộn.
const scrolls = new Map();
const scrollKey = (hash) => (/^(#\/?)?$/.test(hash) ? '#/' : /^#\/(songs|artists|artist\/.*|search.*|popular|daily)$/.test(hash) ? hash : null);
addEventListener('hashchange', (e) => {
  const left = scrollKey(new URL(e.oldURL).hash);
  if (left) scrolls.set(left, scrollY);
  scrollTo(0, 0);
  route();
  const entered = scrollKey(location.hash);
  if (entered) scrollTo(0, scrolls.get(entered) ?? 0);
});
route();
loadLocal().then(refreshLocal)
  .catch((e) => console.warn('Không đọc được nhạc đã lưu', e))
  .then(restoreSession);
refreshYoutube();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Không bật được chế độ mở offline', e));
