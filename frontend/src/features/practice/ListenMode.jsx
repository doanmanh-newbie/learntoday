import { useEffect, useRef, useState } from 'react';
import { Kbd, KeyHint, ModeShell, RoundSummary, SpeakButton } from './ModeShell.jsx';
import { PRIMARY_BTN } from './modeStyles.js';
import { pickWords, maskedWord, sameText, scoreQuiz, saveBestIfBetter } from './practiceLogic';
import { speak } from '../../utils/tts';
import { playCorrect, playWrong } from '../../utils/sfx';
import useHotkeys from './useHotkeys';

const ROUND = 8;

export default function ListenMode({ words, onExit }) {
  const [deck, setDeck] = useState(() => pickWords(words, ROUND));
  const [i, setI] = useState(0);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);   // null | true | false
  const [answers, setAnswers] = useState([]);
  const [record, setRecord] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const w = deck[i];
  const inputRef = useRef(null);

  useEffect(() => { if (w) speak(w.word); }, [w]);
  useEffect(() => { if (result === null) inputRef.current?.focus(); }, [i, result]);   // từ mới: con trỏ về ô nhập

  const reset = (next, isRetry) => { setDeck(next); setI(0); setText(''); setResult(null); setAnswers([]); setRecord(false); setRetrying(isRetry); };
  const restart = () => reset(pickWords(words, ROUND), false);

  const next = () => {
    if (i + 1 >= deck.length && !retrying) setRecord(saveBestIfBetter('listen', scoreQuiz(answers)));
    setText(''); setResult(null); setI((x) => x + 1);
  };

  // Sau khi đã chấm (ô nhập bị khóa): Enter = tiếp, R = nghe lại
  useHotkeys((e) => {
    if (result === null) return false;
    if (e.key === 'Enter') { next(); return true; }
    if (e.key === 'r' || e.key === 'R') { speak(w.word); return true; }
    return false;
  }, { enabled: !!w });

  if (!w) {
    return <ModeShell title="Nghe & chép" icon="🎧" onExit={onExit}>
      <RoundSummary correct={scoreQuiz(answers)} total={deck.length} record={record} onAgain={restart} onExit={onExit}
        missed={deck.filter((_, k) => !answers[k])} onRetryMissed={(m) => reset(m, true)} extra={retrying ? 'Lượt ôn lại từ sai' : undefined} />
    </ModeShell>;
  }
  const submit = (e) => {
    e.preventDefault();
    if (result !== null || !text.trim()) return;
    const ok = sameText(text, w.word);
    setResult(ok); setAnswers((a) => [...a, ok]);
    if (ok) playCorrect(); else playWrong();
  };

  return (
    <ModeShell title="Nghe & chép" icon="🎧" progress={`${i + 1}/${deck.length}`} onExit={onExit}>
      <p style={{ color: '#a2acb3', fontSize: 13, margin: 0 }}>Nghe rồi gõ lại từ bạn nghe được.</p>
      <div style={{ margin: '12px 0', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <SpeakButton text={w.word} label="Nghe lại" />
        <KeyHint>{result === null ? <>Đang gõ: nhấn <Kbd>↑</Kbd> để nghe lại</> : <>Nhấn <Kbd>R</Kbd> để nghe lại</>}</KeyHint>
      </div>
      <div style={{ color: '#a2acb3', marginBottom: 12 }}>Nghĩa: <b style={{ color: '#f1f5f9' }}>{w.meaning}</b> · gợi ý: <code>{maskedWord(w.word)}</code></div>
      <form onSubmit={submit}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} disabled={result !== null} autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false}
          onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); speak(w.word); } }}
          placeholder="Gõ từ tiếng Anh…" aria-label="Từ nghe được"
          style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, fontSize: 16, color: '#e9edef', background: 'rgba(255,255,255,0.04)',
            border: `1px solid ${result === null ? 'rgba(255,255,255,0.12)' : result ? 'rgba(134,162,77,0.6)' : 'rgba(248,113,113,0.5)'}` }} />
        {result === null
          ? <div style={{ marginTop: 14, textAlign: 'right' }}><button type="submit" style={PRIMARY_BTN} disabled={!text.trim()}>Kiểm tra</button></div>
          : (<div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span role="status" style={{ color: result ? '#a3d977' : '#fca5a5', fontWeight: 700 }}>{result ? '✅ Chính xác!' : `❌ Đáp án: ${w.word}`}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <KeyHint>Nhấn <Kbd>Enter</Kbd></KeyHint>
                <button type="button" style={PRIMARY_BTN} onClick={next}>{i + 1 >= deck.length ? 'Xem kết quả' : 'Tiếp →'}</button>
              </span>
            </div>)}
      </form>
    </ModeShell>
  );
}
