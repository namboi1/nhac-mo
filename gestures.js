// Nhận chạm, chạm đúp và vuốt trên một phần tử. Không biết gì về trình phát.
const SLOP = 10; // ngón tay lệch ít hơn mức này vẫn tính là chạm
const DOUBLE_TAP = 280;

/** Quyết định kết quả khi nhấc tay. speed tính bằng px mỗi mili giây. */
export function swipeResult(axis, dx, dy, speed) {
  if (axis === 'x' && (Math.abs(dx) > 70 || (Math.abs(dx) > 25 && speed > 0.5))) return dx < 0 ? 'left' : 'right';
  if (axis === 'y' && (dy > 120 || (dy > 40 && speed > 0.6))) return 'down';
  return null;
}

export function listenGestures(element, { accepts, onTap, onDoubleTap, onDrag, onSwipe, onRelease }) {
  let touch = null;
  let tapTimer;

  element.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !accepts(e.target)) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, axis: null };
  });
  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch?.id) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    if (!touch.axis) {
      if (Math.hypot(dx, dy) < SLOP) return;
      touch.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      try { element.setPointerCapture(e.pointerId); } catch { /* ngón tay đã nhấc lên */ }
    }
    onDrag(touch.axis, dx, dy);
  });
  element.addEventListener('pointerup', (e) => {
    if (e.pointerId !== touch?.id) return;
    const { x, y, at, axis } = touch;
    touch = null;
    if (axis) {
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      const speed = Math.abs(axis === 'x' ? dx : dy) / Math.max(e.timeStamp - at, 1);
      const result = swipeResult(axis, dx, dy, speed);
      if (result) onSwipe(result, dx, dy); else onRelease(axis, dx, dy);
      return;
    }
    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
      const box = element.getBoundingClientRect();
      onDoubleTap(e.clientX < box.left + box.width / 2 ? 'left' : 'right');
    } else tapTimer = setTimeout(() => { tapTimer = null; onTap(); }, DOUBLE_TAP);
  });
  element.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== touch?.id) return;
    const { axis } = touch;
    touch = null;
    if (axis) onRelease(axis, 0, 0);
  });
  return { cancelTap() { clearTimeout(tapTimer); tapTimer = null; } };
}
