// Logic thuần (test được bằng node) cho HighlightWord.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Tách `text` thành các đoạn { text, hit } - hit=true là chỗ chứa `word` (hoặc dạng -s/-es/-ed/-d/-ing của nó). */
export function highlightParts(text, word) {
  const t = String(text || '');
  const w = String(word || '').trim();
  if (!t || !w) return [{ text: t, hit: false }];
  // "study" -> cũng bắt "studies/studied"; "make" -> "making"
  const stems = [escape(w)];
  if (/[^aeiou]y$/i.test(w)) stems.push(`${escape(w.slice(0, -1))}i`);
  if (/e$/i.test(w) && w.length > 2) stems.push(escape(w.slice(0, -1)));
  const re = new RegExp(`(?<![A-Za-z])(?:${stems.join('|')})(?:s|es|ed|d|ing)?(?![A-Za-z])`, 'gi');
  const out = [];
  let last = 0;
  for (const m of t.matchAll(re)) {
    if (m.index > last) out.push({ text: t.slice(last, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    last = m.index + m[0].length;
  }
  if (last < t.length) out.push({ text: t.slice(last), hit: false });
  return out.length ? out : [{ text: t, hit: false }];
}
