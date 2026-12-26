import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dayKey, pickSome } from '../discover.js';
import { parseTracks } from '../lib.js';

test('bộ mỗi ngày: không trùng, cùng ngày ra cùng bộ dù kho xếp khác', () => {
  const all = Array.from({ length: 50 }, (_, i) => ({ key: `local:${i}` }));
  const keys = (list) => list.map((t) => t.key);
  const first = keys(pickSome(all, '2026-12-26'));
  assert.equal(new Set(first).size, 30);
  assert.deepEqual(keys(pickSome([...all].reverse(), '2026-12-26')), first);
  assert.notDeepEqual(keys(pickSome(all, '2026-12-27')), first);
  assert.equal(pickSome(all.slice(0, 4), 'x').length, 4);
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('chỉ nhận bài trên máy và video YouTube', () => {
  assert.deepEqual(parseTracks('{"a":1}'), []);
  const list = [{ key: 'local:1', title: 'A' }, { key: 'yt:abcdefghij1', title: 'B' }, { key: 'x/1.mp3', title: 'C', url: 'https://archive.org/x' }];
  assert.deepEqual(parseTracks(JSON.stringify(list)).map((t) => t.title), ['A', 'B']);
});

test('mọi file của app đều được lưu để mở khi mất mạng', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const shell = [...read('sw.js').match(/SHELL = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const file of shell) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} không tồn tại`);
  const code = readdirSync(new URL('..', import.meta.url)).filter((name) => name.endsWith('.js')).map(read).join('\n');
  const used = [...code.matchAll(/(?:from |import\()'\.\/([^']+)'/g), ...read('style.css').matchAll(/url\(([\w-]+\.svg)\)/g)].map((m) => m[1]);
  for (const file of used) assert.ok(shell.includes(file), `sw.js thiếu ${file}`);
});
