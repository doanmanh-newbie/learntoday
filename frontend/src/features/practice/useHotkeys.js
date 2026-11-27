import { useEffect, useRef } from 'react';

const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

/**
 * Phím tắt cho các trò luyện tập. `handler(e)` trả true nếu đã xử lý phím (-> chặn hành vi mặc định, vd Enter
 * trên nút đang focus không bấm nút đó thêm lần nữa). Bỏ qua phím giữ lặp, phím kèm Ctrl/Alt/Cmd và khi đang gõ chữ
 * (trừ khi `allowWhileTyping`). Handler luôn là bản mới nhất (lưu trong ref, cập nhật sau render).
 */
export default function useHotkeys(handler, { enabled = true, allowWhileTyping = false } = {}) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (!allowWhileTyping && isTyping(e.target)) return;
      if (!ref.current?.(e)) return;
      e.preventDefault();
      // Space trên nút đang focus "bấm" nút đó lúc NHẢ phím -> chặn keyup để không làm 2 việc (vd lật thẻ 2 lần)
      if (e.key === ' ') {
        const stop = (u) => { if (u.key === ' ') { u.preventDefault(); window.removeEventListener('keyup', stop, true); } };
        window.addEventListener('keyup', stop, true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, allowWhileTyping]);
}
