import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlay, artistStats, artistsOf, isArtist, mostPlayed, newThisMonth, parseHistory, tracksOf } from '../history.js';

const song = (n, artist) => ({ key: `local:${n}`, title: `Bài ${n}`, artist });

test('bỏ tên ca sĩ chung chung', () => {
  for (const name of ['', ' ', 'Various Artists', 'VA', 'Nhạc của tôi', undefined]) assert.equal(isArtist(name), false);
  assert.equal(isArtist('Vada'), true);
});

test('lịch sử: đếm lượt, gộp theo ca sĩ, ca sĩ mới trong tháng', () => {
  const old = new Date(2026, 10, 30).getTime();
  const now = new Date(2026, 11, 26);
  let plays = addPlay([], song(1, 'Ánh'), old);
  plays = addPlay(plays, song(2, 'ÁNH'), now.getTime());
  plays = addPlay(plays, song(2, 'ÁNH'), now.getTime());
  plays = addPlay(plays, song(3, 'Bình'), now.getTime());
  plays = addPlay(plays, song(4, 'Nhạc của tôi'), now.getTime());
  assert.equal(mostPlayed(plays)[0].key, 'local:2');
  const stats = artistStats(plays);
  assert.deepEqual(stats.map((s) => [s.name.toLowerCase(), s.count]), [['ánh', 3], ['bình', 1]]);
  assert.deepEqual(newThisMonth(stats, now).map((s) => s.name), ['Bình']);
  assert.deepEqual(parseHistory(JSON.stringify(plays)), plays);
  for (const bad of ['{', 'null', '[{"count":1}]', '[{"track":{"key":"x","title":"a"},"count":1,"first":1,"last":1}]']) assert.deepEqual(parseHistory(bad), []);
  for (let i = 10; i < 700; i += 1) plays = addPlay(plays, song(i, 'C'), now.getTime());
  assert.equal(plays.length, 500);
});

test('ca sĩ trong kho: nhiều bài đứng trước, bài trùng tính một lần', () => {
  const all = [song(1, 'Ánh'), song(2, 'Bình'), song(3, 'bình'), song(3, 'bình')];
  assert.deepEqual(artistsOf(all).map((a) => [a.name, a.tracks.length]), [['Bình', 2], ['Ánh', 1]]);
  assert.equal(tracksOf(all, 'BÌNH').length, 2);
  assert.deepEqual(tracksOf(all, 'Không có'), []);
});
