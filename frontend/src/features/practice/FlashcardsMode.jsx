import { useState } from 'react';
import { Kbd, KeyHint, ModeShell, RoundSummary, SpeakButton } from './ModeShell.jsx';
import { PRIMARY_BTN, SECONDARY_BTN } from './modeStyles.js';
import { pickWords } from './practiceLogic';
import { posLabelVi } from '../../api/adapters';
import { speak } from '../../utils/tts';
import WordPicture from '../../components/word/WordPicture.jsx';
import HighlightWord from '../../components/word/HighlightWord.jsx';
import useHotkeys from './useHotkeys';

const DECK = 20;

export default function FlashcardsMode({ words, onExit }) {
  const [deck, setDeck] = useState(() => pickWords(words, DECK));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [unknown, setUnknown] = useState([]);       // thẻ bấm "Chưa nhớ" -> hiện ở màn kết quả, ôn lại được
  const [retrying, setRetrying] = useState(false);

  const reset = (next, isRetry) => { setDeck(next); setI(0); setFlipped(false); setUnknown([]); setRetrying(isRetry); };
  const restart = () => reset(pickWords(words, DECK), false);
  const w = deck[i];
  const next = (isKnown) => { if (!isKnown) setUnknown((u) => [...u, w]); setFlipped(false); setI((x) => x + 1); };

  // Space/Enter lật thẻ; khi đã lật: ← hoặc 1 = chưa nhớ, → hoặc 2 = đã nhớ; S = nghe
  useHotkeys((e) => {
    if (e.key === ' ' || e.key === 'Enter') { setFlipped((f) => !f); return true; }
    if (e.key === 's' || e.key === 'S') { speak(w.word); return true; }
    if (!flipped) return false;
    if (e.key === 'ArrowLeft' || e.key === '1') { next(false); return true; }
    if (e.key === 'ArrowRight' || e.key === '2') { next(true); return true; }
    return false;
  }, { enabled: !!w });

  if (!w) {
    return <ModeShell title="Thẻ nhanh" icon="🃏" onExit={onExit}>
      <RoundSummary correct={deck.length - unknown.length} total={deck.length}
        extra={retrying ? 'Lượt ôn lại thẻ chưa nhớ' : 'Số thẻ bạn tự đánh giá là đã nhớ'}
        missed={unknown} onRetryMissed={(m) => reset(m, true)} onAgain={restart} onExit={onExit} />
    </ModeShell>;
  }

  return (
    <ModeShell title="Thẻ nhanh" icon="🃏" progress={`${i + 1}/${deck.length}`} onExit={onExit}>
      <button type="button" onClick={() => setFlipped((f) => !f)} aria-label="Lật thẻ"
        style={{ width: '100%', minHeight: 200, borderRadius: 16, cursor: 'pointer', padding: 20, border: '1px solid rgba(45,212,191,0.25)',
                 background: 'rgba(45,212,191,0.05)', color: '#f1f5f9', fontFamily: 'Outfit, sans-serif' }}>
        {!flipped ? (
          <>
            <div style={{ display: 'grid', placeItems: 'center', marginBottom: 10 }}><WordPicture word={w} size={84} radius={20} /></div>
            <div style={{ fontSize: 34, fontWeight: 800 }}>{w.word}</div>
            <div style={{ color: '#5eead4', marginTop: 6, fontStyle: 'italic', fontSize: 14 }}>{posLabelVi(w.word_type)}</div>
            {w.phonetic && <div style={{ color: '#a2acb3', marginTop: 4 }}>{w.phonetic}</div>}
            <div style={{ color: '#6b7780', fontSize: 12, marginTop: 14 }}>Chạm để xem nghĩa<span className="lt-keyhint"> · hoặc nhấn Space</span></div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 26, fontWeight: 700, color: '#99f6e4' }}>{w.meaning}</div>
            {w.example && <div style={{ color: '#a2acb3', fontSize: 14, marginTop: 12, fontFamily: 'Inter, sans-serif' }}><HighlightWord text={w.example} word={w.word} /></div>}
          </>
        )}
      </button>
      <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
        <SpeakButton text={w.word} />
        {flipped && (<>
          <button style={SECONDARY_BTN} onClick={() => next(false)}>😕 Chưa nhớ</button>
          <button style={PRIMARY_BTN} onClick={() => next(true)}>✅ Đã nhớ</button>
        </>)}
      </div>
      <p style={{ textAlign: 'center', margin: '12px 0 0' }}>
        <KeyHint>{flipped ? <><Kbd>←</Kbd> chưa nhớ · <Kbd>→</Kbd> đã nhớ · <Kbd>S</Kbd> nghe</> : <><Kbd>Space</Kbd> lật thẻ · <Kbd>S</Kbd> nghe</>}</KeyHint>
      </p>
    </ModeShell>
  );
}
