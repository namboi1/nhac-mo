import test from 'node:test';
import assert from 'node:assert/strict';
import { createYoutubeApi, isYoutube, parseIsoDuration, parseVideoId, youtubeTrack } from '../youtube.js';

const ID = 'abcdefghij1';
const video = (id, more = {}) => ({ id, snippet: { title: `Bài ${id}`, channelTitle: 'Ca sĩ - Topic' }, contentDetails: { duration: 'PT3M5S' }, status: { embeddable: true }, ...more });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('đọc liên kết YouTube', () => {
  for (const link of [`https://youtu.be/${ID}?t=3`, `https://www.youtube.com/watch?v=${ID}&list=x`, `https://music.youtube.com/watch?v=${ID}`, ` https://m.youtube.com/shorts/${ID} `]) {
    assert.equal(parseVideoId(link), ID);
  }
  for (const bad of ['', 'son tung', 'https://youtube.com.xau.test/watch?v=abcdefghij1', 'https://youtu.be/ngan', 'https://www.youtube.com/']) assert.equal(parseVideoId(bad), null);
});

test('độ dài và tên kênh', () => {
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
  assert.equal(parseIsoDuration('P0D'), 0);
  assert.equal(parseIsoDuration(undefined), 0);
  const track = youtubeTrack(ID, { title: 'A', artist: 'B - Topic' });
  assert.equal(track.artist, 'B');
  assert.equal(isYoutube(track), true);
  assert.equal(isYoutube({ key: 'yt:"><script>' }), false);
});

test('tìm: giữ thứ tự, bỏ video không cho nhúng, lần sau dùng bản lưu', async () => {
  const calls = [];
  let saved = [];
  let time = 1000;
  const other = 'abcdefghij2';
  const api = createYoutubeApi({
    getKey: () => 'khoa', now: () => time, storage: { read: () => saved, write: (v) => { saved = v; } },
    fetch: async (url) => {
      calls.push(new URL(url));
      return json(url.includes('/search?') ? { items: [ID, other, 'abcdefghij3'].map((videoId) => ({ id: { videoId } })) }
        : { items: [video(other), video(ID), video('abcdefghij3', { status: { embeddable: false } })] });
    },
  });
  const found = await api.search('Sơn Tùng');
  assert.deepEqual(found.map((t) => t.key), [`yt:${ID}`, `yt:${other}`]);
  assert.equal(found[0].length, 185);
  assert.equal(calls[0].searchParams.get('key'), 'khoa');
  await api.search(' sơn tùng ');
  assert.equal(calls.length, 2);
  time += 13 * 3600 * 1000;
  await api.search('Sơn Tùng');
  assert.equal(calls.length, 4);
});

test('báo lỗi dễ hiểu', async () => {
  const fail = (reason) => createYoutubeApi({ getKey: () => 'x', fetch: async () => json({ error: { errors: [{ reason }] } }, 403) }).popular();
  await assert.rejects(fail('quotaExceeded'), /hết lượt/);
  await assert.rejects(fail('accessNotConfigured'), /chưa bật/);
  await assert.rejects(fail('API_KEY_HTTP_REFERRER_BLOCKED'), /chưa cho phép địa chỉ/);
  await assert.rejects(fail('keyInvalid'), /không đúng/);
});
