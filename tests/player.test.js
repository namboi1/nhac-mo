import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../player.js';

const network = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { value: network, configurable: true });

/** Thẻ <audio> giả: chỉ ghi lại trạng thái, sự kiện do bài test phát ra. */
class FakeAudio extends EventTarget {
  src = ''; paused = true; currentTime = 0; duration = NaN; error = null;
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() { this.currentTime = 0; this.duration = NaN; this.error = null; }
  removeAttribute() { this.src = ''; }
  emit(name) { this.dispatchEvent(new Event(name)); }
  start(duration = 600) { this.duration = duration; this.emit('loadedmetadata'); this.emit('playing'); }
  crash(code) { this.error = { code }; this.emit('error'); }
}
const online = [1, 2, 3, 4].map((n) => ({ key: `a/${n}`, url: `https://archive.org/${n}`, title: `Bài ${n}` }));
const local = ['A', 'B', 'C'].map((n) => ({ key: `local:${n}`, title: n }));

function setup(options = {}) {
  network.onLine = true;
  const audio = new FakeAudio();
  const errors = [];
  const player = createPlayer(audio, { onChange() {}, onError: (m) => errors.push(m), ...options });
  return { audio, player, errors };
}

test('rớt mạng giữa bài: giữ nguyên bài và vị trí, bấm phát thì nghe tiếp', () => {
  const { audio, player, errors } = setup();
  player.play(online, 1);
  audio.start();
  audio.currentTime = 400;
  audio.crash(2);
  assert.equal(player.current().key, 'a/2');
  assert.equal(player.time(), 400);
  assert.equal(player.playing(), false);
  assert.match(errors[0], /Mất kết nối/);

  player.toggle();
  audio.crash(4); // thử lại khi vẫn chưa có mạng
  assert.equal(player.time(), 400);

  player.toggle();
  audio.error = null;
  audio.currentTime = 0;
  audio.start();
  assert.equal(audio.currentTime, 400);
  assert.equal(player.playing(), true);
});

test('mất mạng ở đầu bài thì không nhảy bài', () => {
  const { audio, player } = setup();
  player.play(online, 1);
  network.onLine = false;
  audio.crash(4);
  assert.equal(player.current().key, 'a/2');
});

test('bài hỏng thì sang bài kế, kể cả hỏng giữa chừng', () => {
  const { audio, player } = setup();
  player.play(online, 0);
  audio.crash(4);
  assert.equal(player.current().key, 'a/2');
  audio.start();
  audio.currentTime = 100;
  audio.crash(3);
  assert.equal(player.current().key, 'a/3');
});

test('ba lỗi liên tiếp thì dừng và về bài lỗi đầu tiên', () => {
  const { audio, player } = setup();
  player.play(online, 0);
  for (let i = 0; i < 3; i += 1) { audio.currentTime = 0; audio.crash(4); }
  assert.equal(player.current().key, 'a/1');
  assert.equal(player.playing(), false);
  player.toggle();
  assert.equal(audio.src, online[0].url);
});

test('bài không còn file: không phát tiếng bài cũ dưới tên bài mới', () => {
  const { audio, player } = setup({ getUrl: (t) => (t.key === 'local:B' ? null : `blob:${t.key}`) });
  player.play(local.slice(0, 2), 0);
  audio.start(30);
  player.next();
  assert.equal(player.current().key, 'local:B');
  assert.equal(audio.src, '');
  player.toggle();
  assert.equal(audio.src, '');
  assert.equal(player.playing(), false);
});

test('xóa bài khỏi hàng đợi', () => {
  const { audio, player } = setup({ getUrl: (t) => `blob:${t.key}` });
  player.play(local, 1);
  audio.start(30);
  player.remove('local:A'); // bài đứng trước: không ngắt nhạc
  assert.equal(player.current().key, 'local:B');
  assert.equal(audio.src, 'blob:local:B');
  player.remove('local:B'); // bài đang phát: sang bài kế
  assert.equal(player.current().key, 'local:C');
  assert.equal(audio.src, 'blob:local:C');
  assert.equal(player.playing(), true);
  player.remove('local:C');
  assert.equal(player.current(), undefined);
  assert.equal(player.playing(), false);
  assert.deepEqual(player.snapshot().tracks, []);
});

test('xóa bài đang tạm dừng thì không tự phát bài kế', () => {
  const { audio, player } = setup({ getUrl: (t) => `blob:${t.key}` });
  player.play(local, 0);
  audio.start(30);
  player.toggle();
  player.remove('local:A');
  assert.equal(player.current().key, 'local:B');
  assert.equal(player.playing(), false);
  player.toggle();
  assert.equal(audio.src, 'blob:local:B');
});

test('đổi qua lại giữa thẻ audio và trình phát YouTube', () => {
  const video = new FakeAudio();
  const { audio, player } = setup({ getUrl: (t) => t.key, getElement: (t) => (t.key.startsWith('yt:') ? video : null) });
  player.play([local[0], { key: 'yt:abcdefghij1', title: 'V' }, local[1]], 0);
  audio.start(30);
  player.next();
  assert.equal(audio.src, '');
  assert.equal(audio.paused, true);
  assert.equal(video.src, 'yt:abcdefghij1');
  assert.equal(player.playing(), true);
  audio.emit('ended'); // sự kiện muộn của thẻ cũ
  assert.equal(player.current().title, 'V');
  const eqAudio = new FakeAudio();
  player.switchTo(eqAudio); // bật chỉnh âm khi đang xem video: không ngắt video
  assert.equal(video.paused, false);
  video.start(30);
  video.emit('ended');
  assert.equal(video.src, '');
  assert.equal(eqAudio.src, 'local:B');
});
