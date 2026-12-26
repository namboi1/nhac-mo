import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dayKey, makeDaily, parseDaily, pickTracks, seededRandom } from '../discover.js';
import { parseTracks } from '../lib.js';

const licenseurl = 'http://creativecommons.org/licenses/by/4.0/';
/** archive.org giả: album có số chẵn thì lỗi khi broken = true. */
const archive = (broken = () => false) => async (url) => {
  if (url.includes('advancedsearch')) {
    return { response: { numFound: 24, docs: Array.from({ length: 24 }, (_, i) => ({ identifier: `al${i}`, title: `Al ${i}`, licenseurl })) } };
  }
  const id = url.split('/').pop();
  if (broken(Number(id.slice(2)))) throw new Error('lỗi');
  const files = [1, 2, 3, 4, 5].map((n) => ({ name: `${n}.mp3`, format: 'VBR MP3', length: '200' }));
  return { metadata: { identifier: id, title: id, licenseurl }, files };
};

test('bộ mỗi ngày: đủ 30 bài, không trùng, cùng ngày ra cùng bộ', async () => {
  const first = await makeDaily('2026-12-26', archive());
  const again = await makeDaily('2026-12-26', archive());
  const other = await makeDaily('2026-12-27', archive());
  const keys = (set) => set.tracks.map((t) => t.key);
  assert.equal(new Set(keys(first)).size, 30);
  assert.equal(first.complete, true);
  assert.deepEqual(keys(first), keys(again));
  assert.notDeepEqual(keys(first), keys(other));
  assert.deepEqual(keys(parseDaily(JSON.stringify(first))), keys(first));
});

test('bộ mỗi ngày: bỏ qua album lỗi, chỉ báo lỗi khi không còn bài nào', async () => {
  const some = await makeDaily('2026-12-26', archive((n) => n % 2 === 0));
  assert.ok(some.tracks.length > 0);
  await assert.rejects(makeDaily('2026-12-26', archive(() => true)), /lỗi/);
});

test('ưu tiên bài dài vừa phải, không có thì vẫn lấy', () => {
  const song = (key, length) => ({ key, length });
  const random = seededRandom('x');
  assert.deepEqual(pickTracks([{ tracks: [song('ngắn', 5), song('vừa', 200), song('mix', 4000)] }], random).map((t) => t.key), ['vừa']);
  assert.deepEqual(pickTracks([{ tracks: [song('mix', 4000)] }], random).map((t) => t.key), ['mix']);
});

test('dữ liệu lưu bị hỏng', () => {
  for (const bad of [null, '', '{', '[]', '{"day":"x"}', '{"day":"x","tracks":[{}]}']) assert.equal(parseDaily(bad), null);
  assert.deepEqual(parseTracks('{"a":1}'), []);
  assert.equal(parseTracks('[{"key":"local:1","title":"A"},{"key":"x","title":"B","url":"https://xau.test/"}]').length, 1);
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('mọi file của app đều được lưu để mở khi mất mạng', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const shell = [...read('sw.js').match(/SHELL = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const file of shell) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} không tồn tại`);
  const used = [...read('app.js').matchAll(/from '\.\/([^']+)'/g), ...read('style.css').matchAll(/url\(([\w-]+\.svg)\)/g)].map((m) => m[1]);
  for (const file of used) assert.ok(shell.includes(file), `sw.js thiếu ${file}`);
});
