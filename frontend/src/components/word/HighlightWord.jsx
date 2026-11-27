// Tô đậm từ đang học trong câu ví dụ (không phân biệt hoa/thường, bắt cả dạng -s/-es/-ed/-d/-ing đơn giản).
import { highlightParts } from './highlightParts';

export default function HighlightWord({ text, word, color = '#5eead4' }) {
  return (
    <>
      {highlightParts(text, word).map((p, i) => (p.hit
        ? <mark key={i} style={{ background: 'none', color, fontWeight: 700 }}>{p.text}</mark>
        : <span key={i}>{p.text}</span>))}
    </>
  );
}
