import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlay, artistsOf, isArtist, isFollowed, mostPlayed, newThisMonth, parseArtists, parsePlays, toggleArtist } from '../artists.js';
import { buildSearchUrl } from '../lib.js';

const song = (artist, albumId = 'al') => ({ artist, albumId });

test('bỏ tên chung chung và tên trùng', () => {
  for (const name of ['', ' ', 'Various Artists', 'VA', 'Không rõ tác giả', undefined]) assert.equal(isArtist(name), false);
  assert.equal(isArtist('Vada'), true);
  const list = artistsOf([{ artist: 'Ánh', id: '1' }, { artist: 'Various Artists', id: '2' }, { artist: 'ÁNH', id: '3' }, { artist: 'Bình', id: '4' }]);
  assert.deepEqual(list, [{ name: 'Ánh', albumId: '1' }, { name: 'Bình', albumId: '4' }]);
});

test('theo dõi và bỏ theo dõi', () => {
  const on = toggleArtist([], { name: 'Ánh', albumId: '1' });
  assert.equal(isFollowed(on, 'ánh'), true);
  assert.deepEqual(toggleArtist(on, { name: 'Ánh', albumId: '9' }), []);
  assert.deepEqual(parseArtists(JSON.stringify(on)), on);
  assert.deepEqual(parseArtists('[{"name":"A"},null]'), []);
  assert.deepEqual(parseArtists('{'), []);
});

test('lịch sử nghe: đếm lượt, nghệ sĩ mới trong tháng, giới hạn độ dài', () => {
  const old = new Date(2026, 10, 30).getTime();
  const now = new Date(2026, 11, 26);
  let plays = addPlay([], song('A'), old);
  plays = addPlay(plays, song('B'), now.getTime());
  plays = addPlay(plays, song('A'), now.getTime());
  plays = addPlay(plays, song('Various Artists'), now.getTime());
  assert.deepEqual(mostPlayed(plays).map((p) => [p.name, p.count]), [['A', 2], ['B', 1]]);
  assert.deepEqual(newThisMonth(plays, now).map((p) => p.name), ['B']);
  assert.deepEqual(parsePlays(JSON.stringify(plays)), plays);
  assert.deepEqual(parsePlays('[{"name":"A","albumId":"x","count":"1"}]'), []);
  for (let i = 0; i < 400; i += 1) plays = addPlay(plays, song(`N${i}`), now.getTime());
  assert.equal(plays.length, 300);
  assert.equal(plays[0].name, 'N399');
});

test('tìm theo nghệ sĩ chỉ tìm đúng tên', () => {
  const q = new URL(buildSearchUrl('Trần "X" (Y)', 2, { byArtist: true })).searchParams.get('q');
  assert.match(q, /AND creator:"Trần X Y"$/);
});
