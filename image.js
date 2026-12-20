// Thu nhỏ ảnh người dùng chọn thành ảnh vuông, để không tốn chỗ lưu ảnh gốc nhiều MB.
const SIZE = 512;

export async function squareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('Ảnh rỗng');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG không có nền trong suốt
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Không tạo được ảnh');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
