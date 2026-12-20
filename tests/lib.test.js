import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../lib.js';
import { swipeResult } from '../gestures.js';

test('làm sạch từ khóa nhưng giữ tiếng Việt', () => {
  assert.equal(lib.cleanQuery('  nhạc "chill") OR (x:* '), 'nhạc chill or x');
  assert.equal(lib.cleanQuery('!!!'), '');
});

test('địa chỉ tìm kiếm luôn giới hạn nhạc có giấy phép', () => {
  const q = new URL(lib.buildSearchUrl('jazz', 2)).searchParams;
  assert.match(q.get('q'), /licenseurl:\*creativecommons\*.*title:\(jazz\)/);
  assert.equal(q.get('page'), '2');
  assert.doesNotMatch(new URL(lib.buildSearchUrl('')).searchParams.get('q'), /title:/);
});

test('đọc tên giấy phép', () => {
  assert.deepEqual(lib.parseLicense('http://creativecommons.org/licenses/by-nc-nd/3.0/de/'),
    { name: 'CC BY-NC-ND 3.0', url: 'https://creativecommons.org/licenses/by-nc-nd/3.0/de/' });
  assert.equal(lib.parseLicense('https://creativecommons.org/publicdomain/zero/1.0/').name, 'CC0');
  assert.equal(lib.parseLicense('https://example.com/creativecommons.org/licenses/by/4.0'), null);
  assert.equal(lib.parseLicense('javascript:alert(1)'), null);
  assert.equal(lib.parseLicense(undefined), null);
});

test('thời lượng', () => {
  assert.equal(lib.parseLength('233.43'), 233.43);
  assert.equal(lib.parseLength('3:53'), 233);
  assert.equal(lib.parseLength(undefined), 0);
  assert.equal(lib.formatTime(233.4), '3:53');
  assert.equal(lib.formatTime(3661), '1:01:01');
  assert.equal(lib.formatTime(NaN), '0:00');
});

test('album: gộp bản trùng, bỏ file khóa, xếp đúng thứ tự', () => {
  const album = lib.parseAlbum({
    metadata: { identifier: 'al', title: 'Album', creator: ['A', 'B'], licenseurl: 'https://creativecommons.org/licenses/by/4.0/' },
    files: [
      { name: '10 z#.mp3', format: 'VBR MP3', title: 'Mười' },
      { name: '2_bai_64kb.mp3', format: '64Kbps MP3' },
      { name: '2_bai.mp3', format: 'VBR MP3', length: '61' },
      { name: '3.mp3', format: 'VBR MP3', private: 'true' },
      { name: '2_bai.flac', format: 'Flac' },
    ],
  });
  assert.deepEqual(album.tracks.map((t) => t.title), ['2 bai', 'Mười']);
  assert.equal(album.tracks[0].length, 61);
  assert.equal(album.tracks[0].artist, 'A');
  assert.equal(album.tracks[1].url, 'https://archive.org/download/al/10%20z%23.mp3');
});

test('từ chối album không có giấy phép', () => {
  assert.throws(() => lib.parseAlbum({ metadata: { identifier: 'x' }, files: [] }), /giấy phép/);
  assert.throws(() => lib.parseAlbum({}), /Không tìm thấy/);
});

test('danh sách phát hỏng không làm sập app', () => {
  assert.deepEqual(lib.parsePlaylists('{oops'), []);
  assert.deepEqual(lib.parsePlaylists(null), []);
  const ok = { key: 'a', title: 'A', url: 'https://archive.org/download/a/a.mp3' };
  const saved = [{ id: '1', name: 'Tối', tracks: [ok, null, { ...ok, url: 'https://evil.test/a' }] }, 5];
  assert.deepEqual(lib.parsePlaylists(JSON.stringify(saved))[0].tracks, [ok]);
});

test('album thiếu tác giả thì lấy tên nghệ sĩ chung của các bài', () => {
  const make = (...artists) => lib.parseAlbum({
    metadata: { identifier: 'x', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' },
    files: artists.map((artist, i) => ({ name: `${i}.mp3`, format: 'VBR MP3', artist })),
  }).artist;
  assert.equal(make('A', 'A'), 'A');
  assert.equal(make('A', 'B'), 'Không rõ tác giả');
});

test('đọc nghệ sĩ và tên bài từ tên file', () => {
  assert.deepEqual(lib.parseFileName('01. Ca Sĩ - Tên Bài.mp3'), { artist: 'Ca Sĩ', title: 'Tên Bài' });
  assert.deepEqual(lib.parseFileName('测试_歌.m4a'), { artist: 'Nhạc của tôi', title: '测试 歌' });
  assert.equal(lib.parseFileName('1975.mp3').title, '1975');
  assert.equal(lib.parseFileName('Tiếng Việt'.normalize('NFD') + '.mp3').title, 'Tiếng Việt'.normalize('NFC'));
});

test('nhận đúng loại file nhạc', () => {
  assert.equal(lib.isAudioFile({ name: 'a.M4A', type: '' }), true);
  assert.equal(lib.isAudioFile({ name: 'a.pdf', type: 'application/pdf' }), false);
  assert.equal(lib.audioType({ name: 'a.m4a', type: '' }), 'audio/mp4');
});

test('danh sách phát giữ được bài trên máy', () => {
  const t = { key: 'local:1', title: 'A' };
  assert.deepEqual(lib.parsePlaylists(JSON.stringify([{ id: '1', name: 'x', tracks: [t] }]))[0].tracks, [t]);
});

test('thiết lập chỉnh âm: mặc định tắt, giới hạn giá trị, bù âm lượng', () => {
  const flat = { on: false, bass: 0, mid: 0, treble: 0 };
  assert.deepEqual(lib.parseEq(null), flat);
  assert.deepEqual(lib.parseEq('{hỏng'), flat);
  assert.deepEqual(lib.parseEq('{"on":true,"bass":99,"mid":"x","treble":-5}'), { on: true, bass: 12, mid: 0, treble: -5 });
  assert.equal(lib.eqPreamp({ bass: 6, mid: 2, treble: 0 }), -6);
  assert.equal(lib.eqPreamp({ bass: -6, mid: 0, treble: -3 }), 0);
});

test('trộn bài giữ đủ bài và không đổi danh sách gốc', () => {
  const list = [1, 2, 3, 4, 5];
  const out = lib.shuffled(list, () => 0);
  assert.notDeepEqual(out, list);
  assert.deepEqual([...out].sort(), list);
  assert.deepEqual(list, [1, 2, 3, 4, 5]);
  assert.deepEqual(lib.parseMode('{"shuffle":1,"repeat":"x"}'), { shuffle: false, repeat: 'off' });
});

test('nghe tiếp: đúng bài, đúng vị trí, bỏ bài đã xóa', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((k) => ({ key: `local:${k}`, title: k }));
  const queue = JSON.stringify({ tracks: [a, b, c], order: [2, 0, 1], index: 2 });
  const at = (time) => JSON.stringify({ key: b.key, time, duration: 100 });
  assert.deepEqual(lib.parseSession(queue, at(40)), { tracks: [a, b, c], order: [2, 0, 1], index: 2, time: 40, duration: 100 });
  const withoutA = lib.parseSession(queue, at(40), (t) => t.key !== a.key);
  assert.deepEqual(withoutA.order.map((n) => withoutA.tracks[n].title), ['c', 'b']);
  assert.equal(withoutA.index, 1);
  assert.equal(lib.parseSession(queue, at(98)).time, 0);
  assert.equal(lib.parseSession(queue, JSON.stringify({ key: 'local:khac', time: 40 })).time, 0);
  assert.equal(lib.parseSession(queue, at(1), (t) => t.key !== b.key), null);
  assert.equal(lib.parseSession('{hỏng', null), null);
  assert.equal(lib.parseSession(null, null), null);
});

test('đọc danh sách mốc được dán vào', () => {
  const text = ['Danh sách bài', '0:00 Mở đầu', '2. 03:45 - Bài Hai (Remix)', '[1:02:10] 第三首', '4) Bài Bốn 1:05:00', '10:00 - 12:30 | Bài Năm', '59:59'].join('\n');
  assert.deepEqual(lib.parseMarkList(text), [
    { time: 0, title: 'Mở đầu' }, { time: 225, title: 'Bài Hai (Remix)' }, { time: 600, title: 'Bài Năm' },
    { time: 3599, title: 'Mốc 6' }, { time: 3730, title: '第三首' }, { time: 3900, title: 'Bài Bốn' },
  ]);
  assert.deepEqual(lib.parseMarkList('không có thời gian'), []);
});

test('mốc: đọc giờ, tìm mốc đang phát, bỏ dữ liệu hỏng', () => {
  assert.equal(lib.parseClock('1:02:30'), 3750);
  assert.equal(lib.parseClock('66:16'), 3976);
  assert.equal(lib.parseClock('12:75'), null);
  assert.equal(lib.parseClock('abc'), null);
  const marks = [{ time: 10, title: 'a' }, { time: 20, title: 'b' }];
  assert.deepEqual([5, 10, 19, 25].map((t) => lib.markIndexAt(marks, t)), [-1, 0, 0, 1]);
  assert.deepEqual(lib.mergeMarks(marks, { time: 20, title: 'c' }).map((m) => m.title), ['a', 'c']);
  assert.deepEqual(lib.parseMarks('{"k":[{"time":5,"title":"x"},{"time":"y"}],"z":3}'), { k: [{ time: 5, title: 'x' }] });
  assert.deepEqual(lib.parseMarks('{hỏng'), {});
});

test('vuốt: đủ xa hoặc đủ nhanh mới tính', () => {
  assert.equal(swipeResult('x', -80, 5, 0.1), 'left');
  assert.equal(swipeResult('x', 30, 0, 0.8), 'right');
  assert.equal(swipeResult('x', 30, 0, 0.1), null);
  assert.equal(swipeResult('y', 0, 130, 0.1), 'down');
  assert.equal(swipeResult('y', 0, -200, 2), null);
});
