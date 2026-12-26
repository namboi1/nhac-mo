// Mở app thật trong Chromium, giả lập archive.org. Cách cài Playwright: xem README.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const LICENSE = 'http://creativecommons.org/licenses/by/4.0/';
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

async function archive(route) {
  const url = new URL(route.request().url());
  const headers = { 'access-control-allow-origin': '*' };
  if (url.pathname.includes('advancedsearch')) {
    const page = url.searchParams.get('page');
    const docs = Array.from({ length: 24 }, (_, i) => ({ identifier: `a${page}_${i}`, title: `Album ${page}-${i}`, creator: `Nghệ sĩ ${i % 6}`, licenseurl: LICENSE }));
    return route.fulfill({ headers, json: { response: { numFound: 100, docs } } });
  }
  if (url.pathname.startsWith('/metadata')) {
    const files = [1, 2, 3].map((n) => ({ name: `0${n}.mp3`, format: 'VBR MP3', title: n === 3 ? 'Bài 3 có cái tên rất dài để xuống dòng' : `Bài ${n}`, length: '60' }));
    return route.fulfill({ headers, json: { metadata: { identifier: url.pathname.split('/').pop(), title: 'Album', creator: 'Nghệ sĩ 0', licenseurl: LICENSE }, files } });
  }
  if (url.pathname.startsWith('/download')) {
    const body = wav(60);
    const start = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? '')?.[1] ?? 0);
    return route.fulfill({
      status: 206, body: body.subarray(start),
      headers: { ...headers, 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${body.length - 1}/${body.length}` },
    });
  }
  return route.fulfill({ status: 404 });
}

async function open(t, hash = '', options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', serviceWorkers: 'block', ...options });
  t.after(() => context.close());
  await context.route('https://archive.org/**', archive);
  const page = await context.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(`${base}/${hash}`);
  return page;
}
const title = (page) => page.textContent('#mini-title');

before(async () => {
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
});
after(async () => { await browser?.close(); server.closeAllConnections(); server.close(); });

test('quay lại từ album: còn đủ kết quả và đúng chỗ cuộn', async (t) => {
  const page = await open(t, '#/search');
  await page.click('.more');
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 48);
  await page.locator('.row').nth(40).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  assert.ok(before > 0);
  await page.locator('.row a').nth(40).click();
  await page.waitForSelector('.head');
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.click('.back');
  await page.waitForSelector('.more');
  assert.equal(await page.locator('.row').count(), 48);
  assert.equal(await page.evaluate(() => scrollY), before);
  await page.click('.more');
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 72);
  assert.match(await page.locator('.row').nth(48).textContent(), /Album 3-0/);
  await page.click('text=Jazz');
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 24);
});

test('thông báo trong trình phát đọc được', async (t) => {
  const page = await open(t, '#/album/a');
  await page.click('.row .open');
  await page.click('#mini-open');
  await page.waitForSelector('#player #toast.show');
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
  const page = await open(t, '#/album/a');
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
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage['nhac-mo.marks'])), { 'a/01.mp3': [{ time: 40, title: 'Đoạn hay' }] });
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

test('Khám phá: phát 30 bài, thả tim, nghe lại bài thích', async (t) => {
  const page = await open(t);
  const daily = page.locator('.shelf').first().locator('button.card');
  await daily.first().waitFor();
  assert.equal(await daily.count(), 30);
  // Tên dài hay ngắn thì ảnh vẫn thẳng hàng.
  const tops = await page.locator('.shelf').first().locator('.cover').evaluateAll((all) => all.map((c) => c.getBoundingClientRect().top));
  assert.equal(new Set(tops).size, 1);
  await page.click('.hero button');
  await page.waitForFunction(() => document.querySelector('.card.playing'));
  await page.click('#mini-open');
  await page.click('#player-like');
  assert.equal(await page.getAttribute('#player-like', 'aria-pressed'), 'true');
  await page.click('#player-close');
  assert.match(await page.textContent('.panel'), /1 bài/);
  await page.click('nav a >> text=Của tôi');
  await page.click('.tabs a >> text=Yêu thích');
  await page.waitForSelector('.row');
  assert.equal(await page.locator('.row').count(), 1);
  await page.reload();
  await page.waitForSelector('.row');
  assert.equal(await page.locator('.row').count(), 1);
  await page.click('[aria-label$="khỏi Yêu thích"]');
  assert.match(await page.textContent('.note'), /Chưa có bài nào/);
});

test('Khám phá: mở album rồi quay lại đúng chỗ, giữ sáng đúng tab', async (t) => {
  const page = await open(t);
  await page.locator('a.card').nth(3).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  assert.ok(before > 0);
  await page.locator('a.card').nth(3).click();
  await page.waitForSelector('.head');
  assert.equal(await page.textContent('nav a[aria-current]'), 'Thư viện');
  await page.click('.back');
  await page.waitForSelector('.hero');
  assert.equal(await page.evaluate(() => scrollY), before);
});

test('mất mạng: Khám phá vẫn mở và cho thử lại', async (t) => {
  const page = await open(t, '#/mine');
  await page.context().unroute('https://archive.org/**');
  await page.context().route('https://archive.org/**', (r) => r.abort());
  await page.click('nav a >> text=Thư viện');
  await page.waitForSelector('.shelf .note button');
  await page.context().unroute('https://archive.org/**');
  await page.context().route('https://archive.org/**', archive);
  await page.locator('.shelf .note button').first().click();
  await page.waitForSelector('.shelf button.card');
});

test('trình phát vừa một màn hình, kể cả máy nhỏ', async (t) => {
  const page = await open(t, '#/album/a');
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
  const page = await open(t, '#/album/a');
  await page.click('.row .open');
  await page.click('#mini-open');
  for (const name of ['Lặp tất cả', 'Lặp một bài', 'Lặp lại: tắt']) {
    await page.click('#repeat');
    assert.equal(await page.getAttribute('#repeat', 'aria-label'), name);
  }
});

test('Bài hát: lọc kho album, phát thẳng từ lưới, làm mới gợi ý, quay lại đúng chỗ', async (t) => {
  const page = await open(t, '#/songs');
  await page.waitForSelector('.tile');
  await page.waitForSelector('button.card');
  await page.click('.pills button >> text=Jazz');
  await page.waitForFunction(() => document.querySelectorAll('.tile').length === 24);
  await page.click('.more');
  await page.waitForFunction(() => document.querySelectorAll('.tile').length === 48);
  await page.locator('.tile a').nth(30).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await page.locator('.tile a').nth(30).click();
  await page.waitForSelector('.head');
  await page.click('.back');
  await page.waitForSelector('.tile');
  assert.equal(await page.evaluate(() => scrollY), before);
  assert.equal(await page.getAttribute('.pills button >> text=Jazz', 'aria-pressed'), 'true');
  await page.locator('.tile > button').first().click();
  await page.waitForFunction(() => document.getElementById('mini-title').textContent.startsWith('Bài'));
  await page.click('text=Làm mới');
  await page.waitForSelector('button.card');
});

test('Nghệ sĩ: xếp hạng, theo dõi, ghi lịch sử nghe', async (t) => {
  const page = await open(t, '#/artists');
  await page.waitForSelector('.artists .artist');
  assert.equal(await page.locator('.artists .artist').count(), 6); // bỏ trùng
  await page.locator('.artists .artist').first().click();
  await page.waitForSelector('.tile');
  await page.click('.profile button');
  assert.equal(await page.textContent('.profile button'), 'Đang theo dõi');
  await page.locator('.tile > button').first().click();
  await page.waitForFunction(() => document.getElementById('audio').currentTime > 0);
  await page.evaluate(() => { document.getElementById('audio').currentTime = 35; });
  await page.waitForFunction(() => localStorage['nhac-mo.plays']);
  await page.click('.back');
  await page.waitForSelector('.artists .artist');
  const text = await page.textContent('#view');
  assert.match(text, /Đang theo dõi/);
  assert.match(text, /khám phá 1 nghệ sĩ mới/);
  assert.match(text, /Đã nghe 1 lượt/);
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
