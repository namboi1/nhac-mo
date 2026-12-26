// Đọc tên bài, ca sĩ, album, ảnh bìa và độ dài có sẵn trong file nhạc.
// Thư viện đọc thẻ khá nặng nên chỉ tải khi người dùng thêm file.
import { squareImage } from './image.js';

const clean = (text) => (typeof text === 'string' ? text.normalize('NFC').replace(/\0/g, '').trim().slice(0, 200) : '');

/** Hỏi trình duyệt độ dài, dùng khi trong thẻ không ghi. */
function measure(blob) {
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  return new Promise((resolve) => {
    const finish = () => { clearTimeout(timer); resolve(Number.isFinite(audio.duration) ? audio.duration : 0); audio.removeAttribute('src'); URL.revokeObjectURL(url); };
    const timer = setTimeout(finish, 4000);
    audio.onloadedmetadata = audio.onerror = finish;
    audio.preload = 'metadata';
    audio.src = url;
  });
}

/** Không bao giờ lỗi: file không có thẻ hoặc thẻ hỏng thì trả về phần đọc được. */
export async function readTags(blob) {
  const out = { title: '', artist: '', album: '', length: 0, cover: null };
  try {
    const { parseBlob } = await import('./vendor/music-metadata.js');
    const { common, format } = await parseBlob(blob, { skipPostHeaders: true });
    Object.assign(out, { title: clean(common.title), artist: clean(common.artist), album: clean(common.album) });
    if (format.duration > 0) out.length = format.duration;
    const picture = common.picture?.[0];
    if (picture) out.cover = await squareImage(new Blob([picture.data], { type: picture.format })).catch(() => null);
  } catch (e) { console.warn('Không đọc được thông tin trong file', e); }
  if (!out.length) out.length = await measure(blob);
  return out;
}
