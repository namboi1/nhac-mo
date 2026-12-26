# Nhạc Mở

Web app nghe nhạc của bạn: file trên máy và nhạc trên YouTube. Viết bằng HTML, CSS và JavaScript thuần, không cần cài thư viện hay build.

## Mở trên iPhone

1. Mở Safari và vào https://namboi1.github.io/nhac-mo/
2. Bấm Chia sẻ, chọn **Thêm vào MH chính**.

## Chạy thử trên máy tính

Trong thư mục này chạy `python -m http.server 8321 --bind 127.0.0.1`, rồi mở http://localhost:8321

## Các file

| File | Việc |
|---|---|
| `index.html` | Khung trang, trình phát, hộp chọn danh sách |
| `style.css` | Màu sắc, bố cục, phong cách trời đêm viền vàng |
| `lib.js` | Đọc dữ liệu đã lưu, tìm trong kho nhạc, giờ phút |
| `player.js` | Hàng đợi, chuyển bài, trộn, lặp, nghe tiếp, nút trên màn hình khóa |
| `local.js` | Nhạc của tôi: lưu file trên máy bằng IndexedDB |
| `image.js` | Thu nhỏ ảnh đại diện thành ảnh vuông |
| `equalizer.js` | Chỉnh âm trầm, trung, cao bằng Web Audio |
| `gestures.js` | Nhận chạm, chạm đúp và vuốt trên trình phát |
| `history.js` | Lịch sử nghe, ca sĩ trong kho nhạc |
| `tags.js` | Đọc tên, ca sĩ, ảnh bìa, độ dài có trong file nhạc |
| `youtube.js` | Tìm nhạc bằng YouTube Data API, lưu tạm kết quả 12 giờ |
| `youtube-player.js` | Bọc trình phát nhúng của YouTube để dùng như thẻ audio |
| `vendor/` | Thư viện music-metadata 13.6.0 (MIT), đã đóng gói bằng esbuild |
| `discover.js` | Chọn 30 bài mỗi ngày cho màn hình Khám phá |
| `sky.svg`, `dial.svg`, `frame.svg` | Nền trời đêm và khung ảnh bìa, vẽ bằng `python tools/make_sky.py .` |
| `app.js` | Các màn hình và danh sách phát |
| `sw.js` | Lưu giao diện để mở khi mất mạng |
| `tools/make_icons.py` | Vẽ biểu tượng: `python tools/make_icons.py .` |

Danh sách phát lưu trong trình duyệt của từng máy (`localStorage`, khóa `nhac-mo.playlists`).

Bài yêu thích lưu ở khóa `nhac-mo.liked`, lịch sử nghe ở `nhac-mo.history`. Tất cả chỉ nằm trên máy.

Mốc trong bài lưu ở `localStorage`, khóa `nhac-mo.marks`. Có thể dán danh sách, mỗi dòng một mốc như `12:30 Tên bài`.

File trong mục Nhạc của tôi cũng chỉ nằm trên máy (IndexedDB, tên `nhac-mo`). Hệ điều hành có thể xóa dữ liệu này, nên hãy giữ file gốc.

## Kiểm thử

`npm test` kiểm tra phần xử lý dữ liệu, trình phát và chế độ mất mạng, không cần cài gì.

`npm run test:browser` mở app trong Chromium với dữ liệu giả. Cần cài trước: `npm i --no-save playwright && npx playwright install chromium`

## YouTube

Tìm nhạc cần khóa YouTube Data API v3 của chính bạn, nhập trong app (Tìm kiếm, Kết nối). Khóa lưu ở `localStorage` của máy, không nằm trong mã nguồn. Nên giới hạn khóa theo trang web của app và chỉ cho YouTube Data API v3. Dán liên kết YouTube thì không cần khóa.

Theo quy định của YouTube, video phải hiện trên màn hình khi phát, ít nhất 200 x 200 và không bị che. Vì vậy nhạc YouTube dừng khi khóa máy; nhạc trên máy thì không.

## Nâng cấp thư viện đọc file nhạc

```
npm i --no-save music-metadata@13.6.0 esbuild
echo "export { parseBlob } from 'music-metadata'" > mm.js
npx esbuild mm.js --bundle --minify --format=esm --outfile=vendor/music-metadata.js
```
