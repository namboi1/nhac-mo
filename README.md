# Nhạc Mở

Web app nghe nhạc giấy phép Creative Commons từ Internet Archive. Viết bằng HTML, CSS và JavaScript thuần, không cần cài thư viện.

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
| `lib.js` | Tạo địa chỉ tìm kiếm, đọc dữ liệu, giấy phép |
| `player.js` | Hàng đợi, chuyển bài, trộn, lặp, nghe tiếp, nút trên màn hình khóa |
| `local.js` | Nhạc của tôi: lưu file trên máy bằng IndexedDB |
| `image.js` | Thu nhỏ ảnh đại diện thành ảnh vuông |
| `equalizer.js` | Chỉnh âm trầm, trung, cao bằng Web Audio |
| `gestures.js` | Nhận chạm, chạm đúp và vuốt trên trình phát |
| `artists.js` | Nghệ sĩ theo dõi và lịch sử nghe |
| `discover.js` | Chọn 30 bài mỗi ngày cho màn hình Khám phá |
| `sky.svg`, `dial.svg`, `frame.svg` | Nền trời đêm và khung ảnh bìa, vẽ bằng `python tools/make_sky.py .` |
| `app.js` | Các màn hình và danh sách phát |
| `sw.js` | Lưu giao diện để mở khi mất mạng |
| `tools/make_icons.py` | Vẽ biểu tượng: `python tools/make_icons.py .` |

Danh sách phát lưu trong trình duyệt của từng máy (`localStorage`, khóa `nhac-mo.playlists`).

Bài yêu thích lưu ở khóa `nhac-mo.liked`, nghệ sĩ theo dõi ở `nhac-mo.artists`, lịch sử nghe ở `nhac-mo.plays`. Lịch sử chỉ nằm trên máy, không gửi đi đâu. Bộ 30 bài trong ngày lưu ở `nhac-mo.daily`: cùng một ngày thì mọi máy ra cùng một bộ, miễn là kết quả của Internet Archive không đổi.

Mốc trong bài lưu ở `localStorage`, khóa `nhac-mo.marks`. Có thể dán danh sách, mỗi dòng một mốc như `12:30 Tên bài`.

File trong mục Nhạc của tôi cũng chỉ nằm trên máy (IndexedDB, tên `nhac-mo`). Hệ điều hành có thể xóa dữ liệu này, nên hãy giữ file gốc.

## Kiểm thử

`npm test` kiểm tra phần xử lý dữ liệu, trình phát và chế độ mất mạng, không cần cài gì.

`npm run test:browser` mở app trong Chromium với dữ liệu giả. Cần cài trước: `npm i --no-save playwright && npx playwright install chromium`

## Giấy phép nhạc

Mỗi bài có giấy phép riêng, hiện trong trình phát. Nhiều bài có ký hiệu NC, tức là không được dùng cho mục đích thương mại.
