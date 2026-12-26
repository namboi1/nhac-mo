// Mở app thật trong Chromium, giả lập YouTube. Cách cài Playwright: xem README.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
let hang = false;
let browser;
let base;

const server = createServer(async (req, res) => {
  if (hang) return;
  const path = req.url.split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  try {
    const body = await readFile(new URL(`..${file}`, import.meta.url));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body);
  } catch { res.writeHead(404).end(); }
});

function wav(seconds) {
  const size = 8000 * seconds;
  const b = Buffer.alloc(44 + size, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + size, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(size, 40);
  return b;
}

/** Trình phát YouTube giả: đúng các hàm và sự kiện mà app dùng. */
const FAKE_YT = `window.YT = { Player: class {
  constructor(place, { events }) { this.e = events; this.s = -1; this.t = 0; const f = document.createElement('iframe'); place.replaceWith(f); window.fakeYt = this; setTimeout(() => events.onReady(), 20); }
  set(s) { this.s = s; this.e.onStateChange({ data: s }); }
  loadVideoById(id) { this.id = id; this.t = 0; setTimeout(() => window.blockYt ? this.e.onAutoplayBlocked() : this.set(1), 20); }
  playVideo() { this.set(1); } pauseVideo() { if (this.s === 1) this.set(2); } stopVideo() { this.s = 5; }
  seekTo(t) { this.t = t; } getCurrentTime() { return this.t; } getDuration() { return 200; } getPlayerState() { return this.s; }
  getVideoData() { return { title: 'Tên lấy từ video', author: 'Kênh' }; }
} }; window.onYouTubeIframeAPIReady();`;
const videoItem = (id) => ({ id, snippet: { title: `Video ${id.slice(-2)}`, channelTitle: 'Ca sĩ mạng' }, contentDetails: { duration: 'PT3M20S' }, status: { embeddable: true } });
const IDS = Array.from({ length: 12 }, (_, i) => `video00000${i % 10}`.slice(0, 10) + String.fromCharCode(97 + i));
let searches = 0;
async function google(route) {
  const url = new URL(route.request().url());
  const headers = { 'access-control-allow-origin': '*' };
  if (url.searchParams.get('key') !== 'khoa-dung') return route.fulfill({ status: 400, headers, json: { error: { errors: [{ reason: 'keyInvalid' }] } } });
  if (url.pathname.endsWith('/search')) { searches += 1; return route.fulfill({ headers, json: { items: IDS.map((videoId) => ({ id: { videoId } })) } }); }
  const ids = url.searchParams.get('id')?.split(',') ?? IDS;
  return route.fulfill({ headers, json: { items: ids.map(videoItem) } });
}

async function open(t, hash = '', { key, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', serviceWorkers: 'block', ...options });
  t.after(() => context.close());
  await context.route('https://www.googleapis.com/**', google);
  await context.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
  await context.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 404 }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  page.on('dialog', (d) => d.accept());
  if (key) await context.addInitScript((k) => localStorage.setItem('nhac-mo.youtube-key', k), key);
  await page.goto(`${base}/${hash}`);
  return page;
}
const title = (page) => page.textContent('#mini-title');
/** Thêm vài bài 60 giây, tên "Bài 1", "Bài 2"… của hai ca sĩ. */
async function addSongs(page, count = 3) {
  await page.goto(`${base}/#/mine`);
  await page.setInputFiles('input[multiple]', Array.from({ length: count }, (_, i) => ({
    name: `Ca sĩ ${i % 2} - Bài ${i + 1}${i === 2 ? ' có cái tên rất dài để xuống dòng' : ''}.wav`, mimeType: 'audio/wav', buffer: wav(60 + i),
  })));
  await page.waitForFunction((n) => document.querySelectorAll('.row').length === n, count);
}

before(async () => {
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
});
after(async () => { await browser?.close(); server.closeAllConnections(); server.close(); });

test('thông báo trong trình phát đọc được', async (t) => {
  const page = await open(t);
  await addSongs(page);
  await page.click('.row .open');
  await page.click('#mini-open');
  await page.waitForSelector('body.player-open > #toast.show');
  const contrast = await page.evaluate(() => {
    const luminance = (color) => {
      const [r, g, b] = color.match(/\d+/g).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(document.getElementById('toast'));
    const [low, high] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  });
  assert.ok(contrast >= 4.5, `độ tương phản chỉ ${contrast.toFixed(2)}`);
});

test('nhạc tự sang bài khi hộp mốc đang mở: không lấy giờ của bài mới', async (t) => {
  const page = await open(t);
  await addSongs(page);
  await page.click('.row .open');
  await page.waitForFunction(() => document.getElementById('audio').currentTime > 0);
  await page.click('#mini-open');
  await page.click('#player-marks');
  await page.fill('#mark-time', '0:40');
  await page.evaluate(() => { document.getElementById('audio').currentTime = 59.5; });
  await page.waitForFunction(() => document.getElementById('mini-title').textContent === 'Bài 2');
  await page.click('#mark-now');
  assert.equal(await page.inputValue('#mark-time'), '0:40');
  assert.match(await page.textContent('#toast'), /sang bài khác/);
  await page.fill('#mark-title', 'Đoạn hay');
  await page.click('#mark-save');
  assert.deepEqual(await page.evaluate(() => Object.values(JSON.parse(localStorage['nhac-mo.marks']))), [[{ time: 40, title: 'Đoạn hay' }]]);
});

test('xóa bài trong hàng đợi, rồi xóa nốt bài đang phát', async (t) => {
  const page = await open(t, '#/mine');
  await page.setInputFiles('input[multiple]', ['A', 'B'].map((n, i) => ({ name: `${n}.wav`, mimeType: 'audio/wav', buffer: wav(30 + i) })));
  await page.locator('.row .open').first().click();
  await page.click('[aria-label="Sửa B"]');
  await page.click('#edit-delete');
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 1);
  assert.equal(await title(page), 'A');
  assert.equal(await page.isDisabled('#mini-next'), true);
  await page.click('#mini-open');
  await page.click('#player-edit');
  await page.click('#edit-delete');
  await page.waitForSelector('#mini', { state: 'hidden' });
  assert.equal(await page.evaluate(() => document.querySelectorAll('dialog[open]').length), 0);
});

test('trình phát vừa một màn hình, kể cả máy nhỏ', async (t) => {
  const page = await open(t);
  await addSongs(page);
  await page.click('.row .open');
  await page.click('#mini-open');
  for (const [width, height] of [[320, 568], [375, 667], [393, 852], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const { over, wide, ratio, off } = await page.evaluate(() => {
      const box = document.getElementById('player');
      document.getElementById('player-bg').style.display = 'none'; // ảnh nền cố ý to hơn màn hình
      const frame = document.querySelector('.frame').getBoundingClientRect();
      const cover = document.getElementById('player-cover').getBoundingClientRect();
      return { over: box.scrollHeight - box.clientHeight, wide: box.scrollWidth - box.clientWidth, ratio: cover.width / cover.height, off: frame.left + frame.width / 2 - box.clientWidth / 2 };
    });
    assert.ok(wide <= 0, `tràn ngang ${wide}px ở ${width}x${height}`);
    if (height >= 568) assert.ok(over <= 0, `tràn dọc ${over}px ở ${width}x${height}`);
    assert.ok(Math.abs(ratio - 1) < 0.01);
    assert.ok(Math.abs(off) < 1, `khung lệch ${off}px ở ${width}x${height}`);
  }
});

test('nút lặp đổi tên theo chế độ', async (t) => {
  const page = await open(t);
  await addSongs(page);
  await page.click('.row .open');
  await page.click('#mini-open');
  for (const name of ['Lặp tất cả', 'Lặp một bài', 'Lặp lại: tắt']) {
    await page.click('#repeat');
    assert.equal(await page.getAttribute('#repeat', 'aria-label'), name);
  }
});

test('mạng treo: vẫn mở được app bằng bản đã lưu', async (t) => {
  const page = await open(t, '', { serviceWorkers: 'allow' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  hang = true;
  t.after(() => { hang = false; });
  await page.goto(`${base}/`, { timeout: 10000 });
  await page.waitForSelector('nav a[aria-current]', { timeout: 5000 });
});

test('đọc tên, ca sĩ, ảnh bìa, độ dài có trong file', async (t) => {
  const page = await open(t, '#/mine');
  await page.setInputFiles('input[multiple]', ['co-the.mp3', 'co-the.m4a'].map((f) => new URL(`fixtures/${f}`, import.meta.url).pathname));
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 2);
  const rows = await page.locator('.row').allTextContents();
  assert.match(rows[0], /Đêm Mẫu.*Ca Sĩ Mẫu.*0:04/);
  assert.match(rows[1], /Mưa Tháng Sáu.*Ca Sĩ Mẫu.*0:04/);
  for (const src of await page.locator('.row .cover').evaluateAll((all) => all.map((i) => i.src))) assert.match(src, /^blob:/);
});

test('bài thêm từ bản cũ: đọc lại thông tin, giữ phần đã sửa', async (t) => {
  const page = await open(t, '#/mine');
  await page.setInputFiles('input[multiple]', new URL('fixtures/co-the.mp3', import.meta.url).pathname);
  await page.waitForSelector('.row');
  await page.evaluate(() => new Promise((resolve) => {
    indexedDB.open('nhac-mo').onsuccess = ({ target: { result: db } }) => {
      const files = db.transaction('files', 'readwrite').objectStore('files');
      files.getAll().onsuccess = ({ target: { result: [i] } }) => {
        files.put({ key: i.key, title: 'Tên tôi đặt', artist: 'Nhạc của tôi', fileName: i.fileName, size: i.size, blob: i.blob }).onsuccess = resolve;
      };
    };
  }));
  await page.reload();
  await page.click('.panel button');
  await page.waitForSelector('.row >> text=Ca Sĩ Mẫu');
  assert.match(await page.textContent('.row'), /Tên tôi đặt/);
  assert.equal(await page.locator('.panel').count(), 0);
});

test('Khám phá, Bài hát, Nghệ sĩ dựng từ nhạc của người dùng', async (t) => {
  const page = await open(t);
  assert.match(await page.textContent('.hero'), /Thêm nhạc để bắt đầu/);
  await addSongs(page);
  await page.click('nav a >> text=Thư viện');
  const covers = page.locator('.shelf').first().locator('.cover');
  await covers.first().waitFor();
  assert.equal(new Set(await covers.evaluateAll((all) => all.map((c) => c.getBoundingClientRect().top))).size, 1);
  await page.click('.hero button');
  await page.waitForSelector('.card.playing');
  await page.click('#mini-open');
  await page.click('#player-like');
  await page.waitForFunction(() => document.getElementById('audio').currentTime > 0);
  await page.evaluate(() => { document.getElementById('audio').currentTime = 35; });
  await page.waitForFunction(() => localStorage['nhac-mo.history']);
  await page.click('#player-close');
  assert.match(await page.textContent('.panel'), /1 bài/);
  await page.click('.tabs >> text=Bài hát');
  await page.waitForSelector('text=Bạn nghe nhiều nhất');
  await page.click('text=Làm mới');
  await page.click('.tabs >> text=Nghệ sĩ');
  await page.waitForSelector('text=Đã nghe 1 lượt');
  assert.match(await page.textContent('#view'), /khám phá 1 nghệ sĩ mới/);
  await page.locator('.artists .artist').first().click();
  await page.waitForSelector('.profile');
  assert.equal(await page.locator('.row').count(), 2);
  await page.goto(`${base}/#/search`);
  await page.fill('input[type=search]', 'bai 2');
  assert.equal(await page.locator('.row').count(), 1);
});

test('kết nối YouTube: khóa sai báo lỗi, khóa đúng thì tìm và phát được', async (t) => {
  const page = await open(t, '#/search');
  await page.click('text=Kết nối');
  await page.fill('#youtube-key', 'sai');
  await page.click('#youtube-save');
  await page.waitForSelector('#youtube #toast.show >> text=không đúng');
  await page.fill('#youtube-key', 'khoa-dung');
  await page.click('#youtube-save');
  await page.waitForSelector('.chip');
  searches = 0;
  await page.fill('input[type=search]', 'sơn tùng');
  await page.press('input[type=search]', 'Enter');
  await page.waitForSelector('.row');
  await page.reload();
  await page.waitForSelector('.row');
  assert.equal(searches, 1); // lần sau dùng bản lưu
  await page.locator('.row .open').first().click();
  await page.waitForSelector('#video iframe');
  await page.waitForFunction(() => document.getElementById('mini-play').ariaLabel === 'Tạm dừng');

  // Video không bao giờ nhỏ hơn 200 x 200 và không bị nút nào che, cả khi thu nhỏ lẫn khi mở trình phát.
  const check = async (where) => {
    const { box, covered } = await page.evaluate(() => {
      const r = document.getElementById('video').getBoundingClientRect();
      const points = [[0.5, 0.5], [0.05, 0.1], [0.95, 0.1], [0.05, 0.9], [0.95, 0.9]];
      return { box: { w: r.width, h: r.height, x: r.left, right: innerWidth - r.right }, covered: points.filter(([x, y]) => !document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.closest('#video')).length };
    });
    assert.ok(box.w >= 200 && box.h >= 199.5 && box.x >= 0 && box.right >= 0, `${where}: ${JSON.stringify(box)}`);
    assert.equal(covered, 0, where);
  };
  await check('thu nhỏ');
  await page.click('#mini-open');
  await page.waitForFunction(() => !document.getElementById('player').getAnimations().length);
  await page.waitForSelector('#toast:not(.show)', { state: 'attached', timeout: 6000 });
  await check('vừa mở');
  assert.ok(await page.evaluate(() => document.getElementById('video').getBoundingClientRect().bottom < document.getElementById('player-title').getBoundingClientRect().top + 1));
  for (const [width, height] of [[320, 568], [375, 667], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(50);
    await check(`${width}x${height}`);
  }
  assert.equal(await page.isVisible('#player-eq'), false);
  await page.click('#skip15');
  assert.equal(await page.evaluate(() => window.fakeYt.t), 15);
  await page.evaluate(() => window.fakeYt.set(0)); // hết video: sang bài kế
  await page.waitForFunction(() => window.fakeYt.id.endsWith('b') && window.fakeYt.s === 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.getElementById('player').open), false);
});

test('dán liên kết khi chưa có khóa; iPhone chặn tự phát thì nhắc chạm vào video', async (t) => {
  const page = await open(t, '#/search');
  await page.evaluate(() => { window.blockYt = true; });
  await page.fill('input[type=search]', 'https://youtu.be/abcdefghij1');
  await page.press('input[type=search]', 'Enter');
  await page.locator('.row .open').click();
  await page.waitForSelector('#toast.show >> text=Chạm vào video');
  await page.evaluate(() => window.fakeYt.set(1)); // người dùng chạm vào video
  await page.waitForFunction(() => document.getElementById('mini-title').textContent === 'Tên lấy từ video');
  assert.equal(await page.getAttribute('#mini-play', 'aria-label'), 'Tạm dừng');
});

test('danh sách cũ có nhạc Internet Archive: bỏ bài cũ, giữ bản sao lưu', async (t) => {
  const page = await open(t);
  await page.evaluate(() => { localStorage['nhac-mo.liked'] = '[{"key":"a/1.mp3","title":"Cũ","url":"https://archive.org/download/a/1.mp3"}]'; });
  await page.reload();
  assert.match(await page.textContent('.panel'), /Bấm tim/);
  assert.match(await page.evaluate(() => localStorage['nhac-mo.backup-archive']), /Cũ/);
});
