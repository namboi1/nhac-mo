import { buildSearchUrl, parseSearch, parseAlbum, parsePlaylists, formatTime, coverUrl, pageUrl, isLocal, parseMarks, parseMarkList, parseClock, mergeMarks, parseMode, parseSession, REPEATS, parseEq, EQ_BANDS, EQ_PRESETS, PAGE_SIZE } from './lib.js';
import { createPlayer } from './player.js';
import { loadLocal, localTracks, addFiles, removeLocal, updateLocal, localUrl, localCover, localCoverUrl } from './local.js';
import { listenGestures } from './gestures.js';
import { createEqualizer } from './equalizer.js';
import { squareImage } from './image.js';

const $ = (id) => document.getElementById(id);
const view = $('view');
const audio = $('audio');
const DEFAULT_COVER = 'icon-192.png';
const EQ_STORE = 'nhac-mo.eq';
const HINT_STORE = 'nhac-mo.hint';
const MARK_STORE = 'nhac-mo.marks';
const MODE_STORE = 'nhac-mo.mode';
const QUEUE_STORE = 'nhac-mo.queue';
const POSITION_STORE = 'nhac-mo.position';
const STORE = 'nhac-mo.playlists';
const GENRES = [['', 'Nghe nhiều'], ['ambient', 'Ambient'], ['jazz', 'Jazz'], ['piano', 'Piano'],
  ['lofi', 'Lo-fi'], ['rock', 'Rock'], ['folk', 'Folk'], ['techno', 'Techno']];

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
  const host = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
  if ($('toast').parentNode !== host) host.append($('toast'));
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

// ---------- Danh sách phát ----------
function readSaved(key) { try { return localStorage.getItem(key); } catch { return null; } }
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

// ---------- Trình phát ----------
let allMarks = parseMarks(readSaved(MARK_STORE));
const marksOf = (track) => allMarks[track?.key] ?? [];
let eq = parseEq(readSaved(EQ_STORE));
const player = createPlayer(audio, {
  onChange: () => { renderPlayer(); savePosition(); }, onError: toast,
  onTime: () => { renderTime(); if (Math.abs(player.time() - savedTime) >= 5) savePosition(); },
  onQueue: saveQueue, mode: parseMode(readSaved(MODE_STORE)),
  onStart: () => { if (eq.on) resumeEq(); },
  getUrl: (t) => (isLocal(t) ? localUrl(t.key) : t.url),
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

function trackCover(track) { return isLocal(track) ? localCoverUrl(track.key) ?? DEFAULT_COVER : coverUrl(track.albumId); }

function renderPlayer() {
  const track = player.current();
  $('mini').hidden = !track;
  if (!track) return;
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
  $('repeat-label').textContent = { off: 'Lặp lại', all: 'Lặp tất cả', one: 'Lặp một bài' }[repeat];
  $('player-edit').hidden = !isLocal(track);
  $('player-credit').hidden = isLocal(track);
  if (!isLocal(track)) {
    $('player-license').textContent = track.license?.name ?? 'Xem trang gốc';
    $('player-license').href = track.license?.url ?? pageUrl(track.albumId);
    $('player-source').href = pageUrl(track.albumId);
  }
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
function paintSeek() { $('seek').style.setProperty('--done', `${(100 * $('seek').value) / $('seek').max}%`); }
$('seek').oninput = () => { seeking = true; paintSeek(); $('time-now').textContent = formatTime(+$('seek').value); };
$('seek').onchange = () => { seeking = false; player.seek(+$('seek').value); renderTime(); };
setIcon($('prev'), 'prev'); setIcon($('next'), 'next'); setIcon($('mini-next'), 'next');
setIcon($('player-close'), 'down'); setIcon($('player-add'), 'add'); setIcon($('player-eq-icon'), 'eq'); setIcon($('player-edit-icon'), 'edit');
$('play').onclick = $('mini-play').onclick = player.toggle;
$('next').onclick = $('mini-next').onclick = player.next;
$('prev').onclick = player.prev;
setIcon($('back15'), 'back15'); setIcon($('skip15'), 'skip15');
setIcon($('shuffle-icon'), 'shuffle'); setIcon($('repeat-icon'), 'repeat');
$('back15').onclick = () => player.skip(-15);
$('skip15').onclick = () => player.skip(15);
$('shuffle').onclick = () => { player.setShuffle(!player.mode().shuffle); store(MODE_STORE, player.mode()); };
$('repeat').onclick = () => {
  player.setRepeat(REPEATS[(REPEATS.indexOf(player.mode().repeat) + 1) % REPEATS.length]);
  store(MODE_STORE, player.mode());
};
$('player-close').onclick = () => $('player').close();
$('mini-open').onclick = () => {
  $('player').showModal();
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
  if (on === immersive()) return;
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
  $('art').style.transform = $('player').style.transform = '';
  if (axis === 'x') animate($('art'), [{ transform: `translateX(${dx}px)` }, { transform: 'none' }]);
  else if (!immersive() && dy > 0) animate($('player'), [{ transform: `translateY(${dy}px)` }, { transform: 'none' }]);
}
const gestures = listenGestures($('player'), {
  accepts: (target) => immersive() || Boolean(target.closest('#art, .player header p')),
  onTap: () => { if ($('player').open) setImmersive(!immersive()); },
  onDoubleTap: (side) => skipBy(side === 'right' ? 15 : -15),
  onDrag(axis, dx, dy) {
    if (axis === 'x') $('art').style.transform = `translateX(${dx}px)`;
    else if (!immersive()) $('player').style.transform = `translateY(${Math.max(dy, 0)}px)`;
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
// Phím Esc thoát màn hình đắm chìm trước, rồi mới đóng trình phát.
$('player').addEventListener('cancel', (e) => {
  if (e.target === $('player') && immersive()) { e.preventDefault(); setImmersive(false); }
});
$('player').addEventListener('close', () => { gestures.cancelTap(); $('player').classList.remove('immersive'); });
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
setIcon($('player-marks'), 'flag');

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
eqAudio.crossOrigin = 'anonymous'; // bắt buộc để được xử lý âm thanh từ Internet Archive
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
  changePlaylists((tracks) => tracks.map((t) => (t.key === track.key ? track : t)), track.key);
  player.update(track);
  $('editor').close();
  refreshLocal();
  toast('Đã lưu');
};
$('edit-delete').onclick = async () => {
  const { key } = editing;
  if (!confirm('Xóa bài này khỏi app? File gốc của bạn không bị ảnh hưởng.')) return;
  try { await removeLocal(key); } catch { toast('Không xóa được, thử lại sau'); return; }
  changePlaylists((tracks) => tracks.filter((t) => t.key !== key), key);
  player.remove(key);
  if (!player.current()) $('player').close();
  saveMarks({ key }, []);
  $('editor').close();
  refreshLocal();
};
$('edit-close').onclick = () => $('editor').close();

/** Áp dụng thay đổi cho mọi danh sách phát có chứa bài này. */
function changePlaylists(change, key) {
  if (!playlists.some((p) => p.tracks.some((t) => t.key === key))) return;
  for (const p of playlists) p.tracks = change(p.tracks);
  savePlaylists();
}
function refreshLocal() {
  if (/^#\/(mine|list)/.test(location.hash)) route();
  renderPlayer();
}

// ---------- Các màn hình ----------
const cover = (id) => el('img', { className: 'cover', alt: '', loading: 'lazy', src: coverUrl(id) });
const text = (title, sub) => el('span', { className: 'text' }, el('b', {}, title), el('small', {}, sub));
const note = (message, retry) => el('div', { className: 'note' }, el('p', {}, message),
  retry ? el('button', { onclick: retry }, 'Thử lại') : null);

function trackRow(track, i, tracks, action) {
  const row = el('li', { className: 'row' },
    el('button', { className: 'open', onclick: () => player.play(tracks, i) },
      isLocal(track) ? el('img', { className: 'cover', alt: '', src: trackCover(track) }) : null,
      text(track.title, track.artist), el('time', {}, track.length ? formatTime(track.length) : '')),
    action);
  row.dataset.key = track.key;
  return row;
}

async function getJson(url, signal) {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) });
  if (!res.ok) throw new Error(`Máy chủ báo lỗi ${res.status}`);
  return res.json();
}
const explain = (e) => (e.name === 'TimeoutError' ? 'Internet Archive phản hồi quá lâu.'
  : e instanceof TypeError ? 'Không kết nối được. Kiểm tra mạng của bạn.' : `${e.message}.`);

// Kết quả tìm gần nhất, để quay lại từ album vẫn thấy đúng chỗ đang xem.
let lastSearch = null;
let onLeave = null; // việc cần làm trước khi rời màn hình hiện tại

function showSearch(query, signal) {
  const input = el('input', { type: 'search', value: query, placeholder: 'Tên bài, nghệ sĩ, thể loại', 'aria-label': 'Tìm nhạc', enterKeyHint: 'search' });
  const form = el('form', {}, input, el('button', {}, 'Tìm'));
  form.onsubmit = (e) => { e.preventDefault(); input.blur(); location.hash = `#/search/${encodeURIComponent(input.value.trim())}`; };
  const genres = el('div', { className: 'genres' }, ...GENRES.map(([q, name]) =>
    el('a', { href: `#/search/${q}`, 'aria-current': q === query ? 'true' : null }, name)));
  const list = el('ul');
  const status = el('div');
  view.replaceChildren(el('h1', {}, 'Nhạc Mở'), form, genres, list, status);

  const resumed = lastSearch?.query === query && lastSearch.page > 1;
  if (!resumed) lastSearch = { query, albums: [], page: 1, more: false, scroll: 0 };
  const state = lastSearch;
  onLeave = () => { state.scroll = scrollY; };

  const show = (albums) => {
    list.append(...albums.map((a) => el('li', { className: 'row' },
      el('a', { href: `#/album/${encodeURIComponent(a.id)}` }, cover(a.id), text(a.title, `${a.artist}, ${a.license.name}`)))));
    status.replaceChildren(...(state.more ? [el('button', { className: 'more', onclick: load }, 'Xem thêm')]
      : list.children.length ? [] : [note('Không tìm thấy. Thử từ khóa tiếng Anh hoặc tên thể loại.')]));
  };
  async function load() {
    status.replaceChildren(note('Đang tìm…'));
    try {
      const { albums, total } = parseSearch(await getJson(buildSearchUrl(query, state.page), signal));
      if (signal.aborted) return;
      state.more = state.page * PAGE_SIZE < total;
      state.page += 1;
      state.albums.push(...albums);
      show(albums);
    } catch (e) {
      if (!signal.aborted) status.replaceChildren(note(explain(e), load));
    }
  }
  if (!resumed) { load(); return; }
  show(state.albums);
  scrollTo(0, state.scroll);
}

async function showAlbum(id, signal) {
  const back = el('a', { className: 'back', href: '#/', onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, 'Quay lại');
  view.replaceChildren(back, note('Đang mở album…'));
  try {
    const album = parseAlbum(await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`, signal));
    if (signal.aborted) return;
    const { tracks } = album;
    view.replaceChildren(back,
      el('div', { className: 'head' }, cover(album.id), el('div', {}, el('h1', {}, album.title), el('p', { className: 'muted' }, album.artist),
        el('a', { href: album.license.url, target: '_blank', rel: 'noopener' }, album.license.name))),
      tracks.length ? el('div', { className: 'actions' }, el('button', { onclick: () => player.playAll(tracks) }, 'Phát tất cả')) : note('Album này không có bài MP3 nào nghe được.'),
      el('ul', {}, ...tracks.map((t, i) => trackRow(t, i, tracks, iconButton('add', `Thêm ${t.title} vào danh sách phát`, () => openPicker(t))))));
    renderPlayer();
  } catch (e) {
    if (!signal.aborted) view.replaceChildren(back, note(explain(e), route));
  }
}

function showLists() {
  view.replaceChildren(el('h1', {}, 'Danh sách phát'),
    playlists.length ? el('ul', {}, ...playlists.map((p) => el('li', { className: 'row' },
      el('a', { href: `#/list/${p.id}` }, text(p.name, `${p.tracks.length} bài`)))))
      : note('Chưa có danh sách nào. Mở một album rồi bấm dấu cộng cạnh bài hát để tạo.'));
}

function showList(id) {
  const list = playlists.find((p) => p.id === id);
  if (!list) { location.replace('#/lists'); return; }
  view.replaceChildren(el('a', { className: 'back', href: '#/lists' }, 'Tất cả danh sách'), el('h1', {}, list.name),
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
  input.onchange = async () => {
    const files = [...input.files];
    if (!files.length) return;
    addButton.disabled = true;
    addButton.textContent = 'Đang lưu…';
    let message;
    try {
      const { added, duplicate, unsupported, error } = await addFiles(files);
      message = [`Đã thêm ${added} bài`, duplicate && `${duplicate} bài đã có sẵn`, unsupported && `${unsupported} file không phải nhạc`,
        error && (error.name === 'QuotaExceededError' ? 'máy hết chỗ lưu' : 'có file không lưu được')].filter(Boolean).join(', ');
    } catch { message = 'Không lưu được file trên trình duyệt này'; }
    toast(message);
    if (view.contains(addButton)) showMine();
  };
  view.replaceChildren(el('h1', {}, 'Nhạc của tôi'),
    el('div', { className: 'actions' }, addButton, input,
      tracks.length ? el('button', { className: 'quiet', onclick: () => player.playAll(tracks) }, 'Phát tất cả') : null),
    tracks.length ? el('ul', {}, ...tracks.map((t, i) => {
      const row = trackRow(t, i, tracks, iconButton('add', `Thêm ${t.title} vào danh sách phát`, () => openPicker(t)));
      row.append(iconButton('edit', `Sửa ${t.title}`, () => openEditor(t)));
      return row;
    })) : note('Chọn file MP3, M4A, AAC, WAV hoặc FLAC có trong ứng dụng Tệp. Nhạc chỉ lưu trên máy này và nghe được khi mất mạng. Hãy giữ lại file gốc vì hệ điều hành có thể xóa dữ liệu của app.'));
  renderPlayer();
}

// ---------- Điều hướng ----------
let pending;
function route() {
  pending?.abort();
  pending = new AbortController();
  const [, name = '', rest = ''] = location.hash.match(/^#\/([^/]*)\/?(.*)$/) ?? [];
  let arg = rest;
  try { arg = decodeURIComponent(rest); } catch { /* địa chỉ hỏng: dùng nguyên văn */ }
  const tab = name === 'mine' ? 1 : name.startsWith('list') ? 2 : 0;
  document.querySelectorAll('.dock nav a').forEach((a, i) => {
    if (i === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (name === 'album') showAlbum(arg, pending.signal);
  else if (name === 'mine') showMine();
  else if (name === 'lists') showLists();
  else if (name === 'list') showList(arg);
  else showSearch(name === 'search' ? arg : '', pending.signal);
}
history.scrollRestoration = 'manual'; // app tự nhớ chỗ cuộn, trình duyệt không chen vào
addEventListener('hashchange', () => {
  onLeave?.();
  onLeave = null;
  scrollTo(0, 0);
  route();
});
route();
loadLocal().then(refreshLocal)
  .catch((e) => console.warn('Không đọc được nhạc đã lưu', e))
  .then(restoreSession);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Không bật được chế độ mở offline', e));
